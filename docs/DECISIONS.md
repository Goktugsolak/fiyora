# Karar Kayıtları (ADR)

Her karar: bağlam → değerlendirilen seçenekler → karar → sonuçlar. Kararlar değiştiğinde eski kayıt silinmez, "Yerini aldı: ADR-XXX" notu düşülür.

---

## ADR-001 — Uygulama çatısı: Next.js (App Router) + TypeScript, tek uygulama

**Tarih:** 2026-10-24 · **Durum:** Kabul edildi

**Bağlam:** Müşteri arayüzü, admin paneli, REST benzeri uç noktalar ve LLM entegrasyonu gerekiyor. Ekip tek kişi, süre 8+ hafta, yayın hedefi yerel.

**Seçenekler:**
1. Next.js (App Router, Server Components, Server Actions, Route Handlers) — tek kod tabanı.
2. Ayrı frontend (Vite/React) + ayrı backend (NestJS/Express).
3. Next.js + ayrı Python AI servisi.

**Karar:** Seçenek 1. Tüm sunucu mantığı `src/server/` altındaki servis katmanında; Server Actions ve Route Handlers bu servislerin ince sarmalayıcısıdır.

**Gerekçe:** Tek dil (TypeScript), paylaşılan Zod şemaları, tek dağıtım birimi, daha az bakım. Python servisi gerektirecek bir ihtiyaç (özel model eğitimi, ağır NLP) yok; LLM'e HTTP API üzerinden erişilecek.

**Sonuç:** İş kuralları framework'ten bağımsız servis fonksiyonlarında tutulur ki test edilebilsin ve ileride ayrı bir backend'e taşınabilsin.

---

## ADR-002 — Veritabanı: PostgreSQL + Prisma ORM

**Tarih:** 2026-10-24 · **Durum:** Kabul edildi

**Değerlendirme:**

| Ölçüt | PostgreSQL | SQLite | MySQL/MariaDB |
|---|---|---|---|
| İlişkisel model, FK, CHECK | Tam | FK var (pragma ile), CHECK var | Tam (CHECK 8.0.16+) |
| Transaction / eş zamanlı yazma | MVCC, satır kilitleri, `SELECT … FOR UPDATE` | Tek yazıcı; veritabanı düzeyinde kilit | InnoDB, satır kilitleri |
| Decimal para | `NUMERIC(p,s)` tam hassasiyet | Gerçek decimal türü yok (REAL/TEXT) | `DECIMAL` tam hassasiyet |
| Tam metin arama | Yerleşik `tsvector`, `turkish` sözlüğü, `unaccent`, `pg_trgm` | FTS5 (Türkçe stemming yok) | FULLTEXT (Türkçe zayıf) |
| Anlamsal arama geleceği | `pgvector` eklentisi | Haricî eklenti, olgun değil | Sınırlı |
| Append-only koruma (trigger) | Kolay | Mümkün | Mümkün |
| Yerel kurulum | Docker veya Windows kurulumu | Sıfır kurulum | Docker veya kurulum |
| Test izolasyonu | Ayrı veritabanı (`smartmarket_test`) | Dosya kopyası | Ayrı veritabanı |
| Yedekleme | `pg_dump` / `pg_restore` | Dosya kopyası | `mysqldump` |

**Karar:** PostgreSQL (güncel desteklenen ana sürüm) + Prisma ORM.

**Gerekçe:**
- SQLite'ın gerçek decimal türü olmaması ve tek yazıcı modeli, para ve stok tutarlılığı gereksinimleriyle çelişiyor. Kurulum kolaylığı bu riski karşılamıyor.
- Türkçe full-text arama, `pg_trgm` ile yazım hatası toleransı ve ileride `pgvector` ile anlamsal arama aynı veritabanında yapılabiliyor. Bu sayede Elasticsearch gibi ek altyapı gerekmiyor.
- Prisma tip güvenli sorgular, migration geçmişi ve seed mekanizması sunuyor. Prisma'nın desteklemediği kısıtlar (CHECK, trigger, tsvector) migration dosyalarına elle eklenen SQL ile tanımlanacak.

**Yerel kurulum (güncellendi 2026-10-24):** Kullanıcı Docker istemedi. PostgreSQL 18.6, winget ile doğrudan Windows servisi olarak kuruldu. `docker-compose.yml` oluşturulmayacak. Uygulama yalnızca `DATABASE_URL`'e bağımlı olduğu için Docker yolu ileride eklenebilir.

**Türkçe Windows notu:** EDB kurulumu, sistem yerel ayarı `Turkish_Türkiye.1254` ASCII olmayan karakter içerdiği için `initdb` adımında başarısız oluyor. Çözüm, kurulumu `--locale tr-TR` parametresiyle çalıştırmak. README'de belirtilecek.

---

## ADR-003 — Kimlik doğrulama: Better Auth (e-posta/parola, veritabanı oturumları)

**Tarih:** 2026-10-24 · **Durum:** Kabul edildi (Faz 2'de uygulanırken sürüm uyumluluğu yeniden doğrulanacak)

**Seçenekler:**
1. Auth.js (NextAuth): Credentials sağlayıcısı yalnızca JWT oturumla çalışıyor. Oturumu sunucudan iptal etmek zor, parola akışları kendimize kalıyor.
2. Better Auth: E-posta/parola desteği yerleşik, veritabanı oturumları, Prisma adaptörü, rol/admin eklentisi, parola sıfırlama kancaları.
3. Kendi oturum sistemimiz (Lucia tarzı): Tam kontrol sağlar ama güvenlik yüzeyini büyütür.

**Karar:** Better Auth.

**Gerekçe:** Oturumlar veritabanında tutulduğu için iptal edilebilir (rol değişince veya kullanıcı engellenince oturum sonlandırılabilir). Parola hash'i (scrypt) ve CSRF koruması yerleşik geliyor. Daha az kendi yazdığımız güvenlik kodu, daha az risk demek.

**Önemli kural:** `role` alanı kayıt sırasında istemciden **alınmaz** (`input: false`). Kayıt olan herkes `CUSTOMER` olur. `ADMIN` ve `SELLER` rolleri yalnızca seed betiği veya admin servis işlemiyle atanır.

**Uygulama notları (Faz 2, Better Auth 1.7.12, doğrulandı):**
- Admin eklentisi **kullanılmadı**. Rol değişikliği kendi `userService.changeUserRole` fonksiyonumuzda yapılıyor (son admin koruması, oturum iptali, audit). Böylece kontrolümüz dışında kalan ek bir admin API yüzeyi açılmıyor.
- `input: false` alanları kayıt gövdesinde **sessizce yok sayılıyor** (hata dönmüyor). `role: "ADMIN"` ile kayıt denemesi 200 dönüyor, ama hesap `CUSTOMER` olarak açılıyor. Entegrasyon testiyle sabitlendi.
- `/update-user`, `/change-email` ve `/delete-user` uç noktaları `disabledPaths` ile kapatıldı. Profil düzenleme kendi servisimizden geçiyor.
- `BETTER_AUTH_SECRET` tanımsızsa Better Auth geliştirme ortamında herkesçe bilinen bir sabit anahtara geri dönüyor. Bu yüzden `src/server/env.ts` bu değişkeni zorunlu ve en az 32 karakter yapıyor.
- Better Auth `NODE_ENV=test` ortamında origin/CSRF kontrolünü **varsayılan olarak kapatıyor** (`create-context.mjs`). Testlerin gerçek davranışı sınaması için `advanced.disableOriginCheck: false` açıkça verildi. Yabancı origin testi 403 alıyor.
- Cookie cache kapalı. Rol değişikliği ve engelleme bir sonraki istekte etkili oluyor. Engellenmiş kullanıcıya `databaseHooks.session.create.before` ile oturum açtırılmıyor.
- Oran sınırı bellekte tutuluyor (tek süreçli yerel MVP). Giriş için dakikada 5, kayıt ve sıfırlama isteği için dakikada 3 deneme.
- Ortam değişkeni adları kütüphanenin standardına uyuyor: `BETTER_AUTH_SECRET` ve `BETTER_AUTH_URL` (başlangıç belgesindeki `AUTH_SECRET`/`AUTH_URL` yerine).

---

## ADR-004 — Yetkilendirme: merkezî servis katmanı kontrolü

**Karar:** Her servis fonksiyonu ilk parametre olarak bir `Actor` (`{ userId, role, sellerId }`) alır ve `src/server/auth/permissions.ts` içindeki yardımcılarla (`requireRole`, `assertOwnsOrder`, `assertSellerOwnsListing`) kontrol yapar. `src/proxy.ts` (Next.js 16'da middleware'in yeni adı) yalnızca yönlendirme kolaylığı sağlar, güvenlik sınırı **değildir**. Next.js belgeleri de proxy'nin tam yetkilendirme çözümü olarak kullanılmamasını söyler.

**Gerekçe:** Server Action, Route Handler ve AI aracı aynı servisi çağırır. Kontrol serviste olduğu için hiçbir giriş noktası kontrolü atlayamaz.

---

## ADR-005 — Ürün / varyant / satıcı teklifi ayrımı

**Karar:** `Product` (katalog) → `ProductVariant` (satın alınabilir yapılandırma) → `SellerListing` (satıcının o varyant için fiyat + durum teklifi) → `Inventory` (teklifin stoğu). Her ürünün en az bir varyantı olur. Tek varyantlı ürünler için varsayılan varyant otomatik oluşturulur.

**Gerekçe:** Teklifler her zaman somut bir yapılandırmayı satar ("16 GB / 512 GB Gri" gibi). Bu yaklaşım "ürün mü varyant mı" belirsizliğini ortadan kaldırır.

---

## ADR-006 — Para birimi ve hesaplama

**Karar:** Veritabanında `NUMERIC(12,2)` ve `currency CHAR(3) DEFAULT 'TRY'`. Uygulamada `Prisma.Decimal` (decimal.js) kullanılır. JavaScript `number` ile para aritmetiği **yasaktır**. Toplam hesapları `src/lib/money.ts` içindeki fonksiyonlarla yapılır ve birim testleriyle güvenceye alınır. Gösterim `Intl.NumberFormat('tr-TR', { style: 'currency', currency })` ile yapılır.

---

## ADR-007 — Checkout: rezervasyonsuz, tek transaction içinde koşullu stok düşümü

**Bağlam:** Ödeme simüle edildiği için ödeme sonucu senkron olarak hemen bilinir.

**Karar:**
- Sipariş oluşturma, ödeme simülasyonu ve stok düşümü **tek bir veritabanı transaction'ında** yapılır.
- Stok şu sorguyla düşülür: `UPDATE inventory SET quantity = quantity - $n WHERE listing_id = $id AND quantity >= $n`. Etkilenen satır sayısı 0 ise transaction geri alınır ve kullanıcı "stok yetersiz" uyarısı alır. Ek olarak `CHECK (quantity >= 0)` kısıtı son savunma hattı olarak durur.
- **Başarısız ödeme:** Sipariş `PAYMENT_FAILED` durumuyla ve bir `Payment(FAILED)` kaydıyla saklanır. Stok **hiç düşülmez**, sepet korunur, kullanıcı tekrar deneyebilir (tekrar deneme yeni bir sipariş oluşturur).
- **İdempotency:** İstemci her checkout denemesi için bir `idempotencyKey` (UUID) üretir. `UNIQUE(userId, idempotencyKey)` kısıtı vardır. Aynı anahtarla gelen ikinci istek mevcut siparişi döndürür.
- Fiyatlar ve toplamlar transaction içinde veritabanından okunur. İstemciden fiyat bilgisi **alınmaz**.

**Gelecek:** Gerçek ödeme sağlayıcısı eklenirse asenkron webhook akışı ve süreli stok rezervasyonu (`InventoryReservation`) gerekir. Bu MVP kapsamında değildir.

---

## ADR-008 — Fiyat geçmişi append-only

**Karar:** `PriceHistory` tablosuna yalnızca INSERT yapılabilir. Bunu sağlamak için migration'a UPDATE ve DELETE işlemlerinde hata fırlatan bir PostgreSQL trigger'ı eklenir. Fiyat değişikliği yalnızca `pricingService.changePrice()` üzerinden yapılır. Bu fonksiyon, `SellerListing.price` güncellemesini ve geçmiş kaydını aynı transaction'da yapar. Teklif oluşturulduğunda ilk fiyat da geçmişe yazılır.

---

## ADR-009 — Karşılaştırma listesi istemcide tutulur

**Karar:** Karşılaştırma listesi en fazla 4 varyanttan oluşur ve `localStorage` ile URL'de (`/compare?ids=…`) tutulur. Veritabanında `ProductComparison` modeli **oluşturulmaz**.

**Gerekçe:** Karşılaştırma geçici ve oturuma bağlı bir işlem. URL ile paylaşılabilir olması yeterli. Tablo verileri her zaman sunucudan, güncel kayıtlardan çekilir. Kalıcı listeye ihtiyaç doğarsa sonradan eklenir.

---

## ADR-010 — Sepet giriş yapmış kullanıcıya bağlı

**Karar:** MVP'de sepet veritabanında (`Cart`, `CartItem`) ve kullanıcıya bağlı tutulur. Giriş yapmamış kullanıcı "Sepete ekle"ye basınca giriş sayfasına yönlendirilir ve giriş sonrası işlem tamamlanır. Misafir sepeti ve sepet birleştirme kapsam dışıdır (gerekirse Faz 10 sonrasında).

> **Güncelleme (2026-10-30):** ADR-036 ile yerini aldı: üye olmadan sepet ve sipariş mümkün, misafir sepeti giriş/kayıtta hesaba aktarılır.

---

## ADR-011 — Normalizasyon: önce kural, sonra LLM, düşük güven → inceleme

**Karar:** Ham veri (`RawAttributeInput`) asla değiştirilmez. Her normalizasyon denemesi ayrı bir `NormalizationResult` kaydı olarak saklanır (yöntem: `RULE` / `AI` / `MANUAL`, kural kimliği, güven değeri, durum). Belirsiz girdilerde kural motoru LLM'e başvurur. LLM çıktısı Zod ile doğrulanır ve LLM yalnızca **sözlükte zaten bulunan** bir kanonik anahtar önerebilir. Güven değeri eşiğin altındaysa sonuç `NEEDS_REVIEW` olarak işaretlenir ve ürün özelliklerine yazılmaz.

Birim sistemi: Depolama ve RAM için kanonik birim GB'tır. Dönüşüm kuralları her özellik ailesi için açıkça tanımlanır. RAM için `16384 MB → 16 GB` (ikili, 1024), disk kapasitesinde `1 TB → 1000 GB` (üretici ondalık gösterimi). Bu ayrım kural dosyasında belgelenir ve testlerle sabitlenir.

---

## ADR-012 — LLM erişimi: sağlayıcıdan bağımsız adaptör

**Karar:** `src/server/ai/provider.ts` içinde bir `AIProvider` arayüzü tanımlanır: `generateStructured<T>(schema, prompt)`, `chatWithTools(messages, tools)`. Ortam değişkeni `AI_PROVIDER` hangi adaptörün kullanılacağını belirler. Anahtar yoksa `DisabledAIProvider` devreye girer ve kontrollü bir hata döner. Sağlayıcı ve model **Faz 8'de seçilecek**. Adaylar: Anthropic Claude, OpenAI ve OpenAI uyumlu yerel bir sunucu (Ollama). Model kimlikleri ancak seçim yapılınca yazılacak.

---

## ADR-013 — Arama: PostgreSQL FTS + pg_trgm, sorgu normalizasyonu

**Karar:** Ürün adı, marka, kategori ve önemli özelliklerden üretilen bir `search_vector` (tsvector, `turkish` + `unaccent`) sütunu ve bir GIN indeksi kullanılır. Yazım hatası toleransı `pg_trgm` benzerliğiyle sağlanır. Türkçe büyük/küçük harf dönüşümü (`İ/i`, `I/ı`) ve aksan kaldırma işlemi uygulama tarafında `normalizeSearchText()` fonksiyonuyla, veritabanında `unaccent` ile tutarlı biçimde yapılır. Prisma desteklemediği için bu sorgular `$queryRaw` ile, parametreli olarak yazılır. Elasticsearch ve vektör arama kapsam dışıdır.

**Doğrulanmış bulgu (2026-10-24, PostgreSQL 18.6 / Windows, locale `tr-TR`):** `lower()` ve `upper()` Türkçeye özgü dönüşümleri **yapmıyor** (`lower('İ')` → `İ`, `upper('ı')` → `ı`). `unaccent()` ise doğru çalışıyor (`şarj → sarj`, `ışık → isik`, `İ → I`). Bu nedenle karşılaştırma anahtarı her zaman `lower(unaccent(x))` sırasıyla üretilir. Uygulama tarafındaki `normalizeSearchText()` de aynı sırayı uygular ve iki taraf birim testlerle eşlenir.

---

## ADR-014 — Çok dillilik: next-intl, varsayılan `tr`

**Karar:** Arayüz metinleri `messages/tr.json` içinde anahtarlarla tutulur ve bileşenlerde sabit metin yazılmaz. MVP'de URL'de dil öneki yoktur (tek dil). İkinci bir dil eklenince `/[locale]` segmentine geçilecek. Ürün içeriği (ad, açıklama) veritabanında tek dilde tutulur. Ürün içeriğinin çevirisi için gerekirse ileride `ProductTranslation` tablosu eklenir.

---

## ADR-015 — UI: Tailwind CSS + shadcn/ui (Radix tabanlı)

**Karar:** Tasarım token'ları CSS değişkenleri olarak tanımlanır (renk, radius, gölge, boşluk). shadcn/ui bileşenleri projeye kopyalanır ve token'lara göre özelleştirilir. Grafikler için Recharts, formlar için React Hook Form + Zod, ikonlar için lucide-react kullanılır. Admin paneli aynı token'ları kullanır ama farklı bir yerleşime (kenar çubuğu, yoğun tablolar) ve nötr bir zemine sahiptir.

---

## ADR-016 — Test araçları: Vitest + Playwright, ayrı test veritabanı

**Karar:** Birim ve entegrasyon testleri Vitest ile yazılır. Entegrasyon testleri gerçek PostgreSQL üzerinde, ayrı bir `smartmarket_test` veritabanında çalışır ve her test dosyası kendi verisini kurup temizler. Veritabanı mock'lanmaz, çünkü transaction ve kısıt davranışı tam da bu testlerle doğrulanmak istenen şeydir. E2E testleri Playwright ile yazılır.

---

## ADR-017 — Fiyat geçmişi ve stok hareketi tabloları Faz 3'te oluşturuldu

**Tarih:** 2026-10-24 · **Durum:** Kabul edildi

**Bağlam:** Plan bu tabloları Faz 4'e koymuştu, ancak Faz 3'te satıcı teklifi oluşturulurken başlangıç fiyatı ve stoğu da giriliyor. Geçmişsiz oluşturulan teklifler ADR-008'i ("ilk fiyat da geçmişe yazılır") çiğnerdi ve Faz 4'te geriye dönük doldurma gerektirirdi.

**Karar:** `PriceHistory`, `Inventory` ve `InventoryMovement` tabloları append-only trigger'larıyla birlikte Faz 3'te eklendi. `listingService.createListing` aynı transaction'da teklif, envanter, `PriceHistory(INITIAL)` ve (stok > 0 ise) `InventoryMovement(INITIAL)` kayıtlarını yazıyor. Fiyat/stok **değiştirme** servisleri, ekranlar, grafikler ve eş zamanlılık testleri Faz 4'te kalıyor.

---

## ADR-018 — Satıcı rolü yalnızca satıcı üyeliğiyle yönetilir

**Karar:** `User.sellerId` eklendi ve `CHECK ((role = 'SELLER') = (seller_id IS NOT NULL))` kısıtıyla rol ile satıcı bağlantısı veritabanı düzeyinde birbirine kilitlendi. SELLER rolü yalnızca `sellerService.addSellerMember` / `removeSellerMember` ile verilip alınıyor (tek yazımda rol + bağlantı, oturum iptali, audit). `changeUserRole` SELLER atamayı ve SELLER kullanıcıya dokunmayı reddediyor (`useSellerMembership`). Admin hesapları satıcıya bağlanamaz. Bir kullanıcı yalnızca bir satıcıya bağlı olabilir (MVP).

**Satıcı yetkisi:** Teklif işlemlerinde satıcı bağlantısı oturumdan değil, her seferinde veritabanından okunuyor. Böylece üyelik kaldırılınca yetki anında düşüyor.

---

## ADR-019 — Admin sayfalarında yetki kontrolü sayfa içinde, kendi Suspense sınırında

**Bağlam:** Faz 3'te admin layout'a konan "gate" iki soruna yol açtı (canlı testte bulundu):
1. Next.js layout ile sayfa segmentini **paralel** render ediyor. Layout'taki gate "erişim yok" gösterse bile sayfa bileşeni çalışıp servisleri çağırıyordu. Servisler `ForbiddenError` fırlatıyor ve çift audit kaydı oluşuyordu. Güvenlik açığı yoktu, servis katmanı engelliyordu.
2. Cache Components + Partial Prefetching'de istemci gezintisi yalnızca paylaşılan layout'un **altını** yeniden render ediyor. Layout'taki (ve `app/admin/loading.tsx`'teki) Suspense bu kapsamın üstünde kaldığı için her admin sayfası "uncached data … outside of `<Suspense>`" uyarısı veriyordu.

**Karar:** Her admin sayfası senkron bir kabuk (başlık, statik metin) ve kendi `<Suspense>` sınırı içinde async bir içerik bileşeni şeklinde yazılıyor. İçerik bileşeni önce `getAdminViewer(path)` çağırıyor. Bu fonksiyon oturumsuz kullanıcıyı `/login`'e yönlendiriyor, admin olmayan kullanıcı için tek bir `access.denied` audit kaydı yazıp `null` dönüyor. `null` dönünce sayfa hiçbir servis çağırmadan `<AdminAccessDenied />` gösteriyor. `searchParams`/`params` promise olarak içerik bileşenine geçiriliyor ve Suspense içinde çözülüyor. Servislerdeki `requireAdmin` asıl güvenlik sınırı olarak kalıyor.

**Sonuç:** Canlı testte log'da uyarı kalmadı. Reddedilen istek başına tek audit kaydı yazılıyor. **Sınırlama:** Yanıt akışla gönderildiği için sayfa içindeki "bulunamadı" durumları HTTP 200 ile dönüyor (gövdede açık "Ürün bulunamadı" mesajı var). Gerçek 404 gerektiren herkese açık sayfalarda (Faz 5) kayıt varlığı Suspense'ten önce kontrol edilecek.

---

## ADR-020 — Arama ayrıntıları ve herkese açık sayfalarda "bulunamadı" davranışı

**Tarih:** 2026-10-25 · **Durum:** Kabul edildi · ADR-013'ü ayrıntılandırır, ADR-019'daki bir beklentiyi değiştirir.

**1. FTS yapılandırması: `turkish` yerine `simple` + katlama.** PostgreSQL 18.6 / `tr-TR` üzerinde denendi:
- `to_tsvector('turkish', 'İPHONE Kılıfı')` → `'İphone'`: kök bulucu Türkçe büyük/küçük harf dönüşümü yapmıyor.
- Aksanı kaldırılmış metinde kök bulucu tutarsız: `iphone` → `ipho`, `kulakligi` köklenmiyor.
- Kullanıcı aksansız yazdığında (`sarj`) `turkish` sözlüğü aksanlı belgeyle (`şarj`) eşleşmiyor.

Karar: Arama anahtarı her iki tarafta `lower(unaccent(x))` (SQL `search_fold()`, uygulamada `normalizeSearchText()`). Belge `to_tsvector('simple', …)` ile ağırlıklandırılıyor (ad A, marka/kategori B, varyant adı + özellik değerleri C, açıklama D). Sorgu her kelime için önek eşleşmesi (`16:* & gb:*`). Çoğul/ek ve yazım hatası toleransı `pg_trgm` `word_similarity ≥ 0.5` ile (4 karakterden kısa sorgularda kapalı, çünkü fazla eşleşiyor). Kök bulma yok, bu bilinçli bir takas: öngörülebilir ve testle sabitlenebilir sonuç.

`product.search_text` ve `product.search_vector` uygulama tarafından yazılmaz, trigger'larla güncellenir (ürün, varyant, özellik değeri, marka adı, kategori adı değişimleri). `unaccent()` STABLE olduğu için generated column kullanılamadı.

**2. Herkese açık detay sayfalarında HTTP durum kodu.** ADR-019, gerçek 404 için kayıt varlığının Suspense'ten önce kontrol edileceğini öngörüyordu. Next.js 16 + Cache Components'ta dinamik bir segmentte `params`'a Suspense dışında erişmek, build sırasında en az bir değer döndüren `generateStaticParams` gerektiriyor. Bu da build'in veritabanına bağlanması demek ve "`next build` `.env` olmadan çalışır" kuralını bozuyor.

Karar: `/products/[slug]` ve `/categories/[slug]` içerik bileşeninde `notFound()` çağırıyor. Akış başlamış olduğu için yanıt HTTP 200 kalıyor, Next.js sayfaya `<meta name="robots" content="noindex">` ekliyor ve `(site)/not-found.tsx` arayüzünü gösteriyor (canlı testte doğrulandı). Gerçek 404 gerekirse seçenekler: build'de DB erişimini kabul edip `generateStaticParams` eklemek ya da `proxy.ts`'te varlık kontrolü yapmak.

**3. Arama sayfaları JavaScript gerektirir.** Filtreler GET formu (durum URL'de, her değer sunucuda Zod ile doğrulanıyor), ancak sayfa içeriği akışla geldiği için JS kapalıyken Suspense içeriği görünmüyor. "JS'siz çalışır" hedeflenmedi.

---

## ADR-021 — Sipariş ayrıntıları: durum makinesi, sipariş numarası, kargo ve ödeme kayıtları

**Tarih:** 2026-10-25 · **Durum:** Kabul edildi · ADR-007 ve ADR-010'u ayrıntılandırır.

- **Durum makinesi:** `PAID → PREPARING → SHIPPED → DELIVERED`. `PAID` ve `PREPARING` iptal edilebilir (`CANCELLED`). `PAYMENT_FAILED`, `DELIVERED` ve `CANCELLED` son durumlardır. Kargodaki sipariş iptal edilemez (iade akışı kapsam dışı). Geçişler `ORDER_TRANSITIONS` tablosunda (`src/validators/order.ts`), servis satırı `FOR UPDATE` ile kilitleyip yeniden kontrol eder. `PENDING_PAYMENT` yalnızca checkout transaction'ı içinde ara durumdur, dışarıdan görünmez.
- **İptal stoğu geri ekler:** Aynı transaction'da her kalem için `ORDER_CANCELLED` stok hareketi yazılır ve hareket `order_id` ile siparişe bağlanır. Satış (`SALE`) hareketleri de siparişe bağlıdır, böylece stok defteri siparişten izlenebilir.
- **Sipariş numarası:** `SM-YYYYMMDD-000123`. Tarih İstanbul saatine göre, numara bir PostgreSQL sequence'inden gelir. Sequence değerleri geri alınan transaction'larda da tüketildiği için numaralarda boşluk olabilir, numara asla tekrar kullanılmaz.
- **Kargo:** Taşıyıcı entegrasyonu olmadığı için `shipping_total = 0.00` ve arayüzde "Demo: hesaplanmıyor" yazar. `total = subtotal + shipping_total` DB CHECK'i ile korunur, ileride kargo ücreti eklemek şema değişikliği gerektirmez.
- **Ödeme kayıtları append-only:** `payment` tablosunda `price_history` ile aynı `forbid_row_mutation()` trigger'ı var. `provider = 'SIMULATED'` CHECK'i ile sabit, kart alanı yok (SECURITY.md S19).
- **Sepet ve oturum (ADR-010 sapması):** Oturumsuz kullanıcının "Sepete ekle" düğmesi `/login?next=<ürün sayfası>` bağlantısıdır. Girişten sonra kullanıcı ürün sayfasına döner ama ekleme otomatik yapılmaz, tekrar tıklaması gerekir. Gerekçe: bekleyen bir eylemi URL'de taşımak, girişten sonra kullanıcının görmediği bir yazma işlemi yapmak demek.
- **Sepet satırı fiyat tutmaz:** Her okuma güncel teklif fiyatını birleştirir. Satın alınamayan satırlar (`UNAVAILABLE`, `OUT_OF_STOCK`, `INSUFFICIENT_STOCK`) işaretlenir ve ara toplama girmez. Checkout bu satırlardan biri varsa reddedilir.

---

## ADR-022 — Normalizasyon motorunun ayrıntıları

**Tarih:** 2026-10-25 · **Durum:** Kabul edildi · ADR-011'i ayrıntılandırır.

- **Saf modül:** `src/server/normalization/` G/Ç yapmaz ve `server-only` içermez. Sözlüğü parametre olarak alır. Böylece aynı kod servis katmanında (sözlük veritabanından), seed'de ve `npm run eval:normalization` betiğinde (sözlük seed tanımlarından) çalışır.
- **Üç sonuç türü:** `accepted` (güven ≥ 0,90 ve gerekçe yok → `AUTO_ACCEPTED`, ürüne yazılır), `review` (önerilen bir değer var ama yönetici onayı gerekir → `NEEDS_REVIEW`), `rejected` (güvenli bir yorum yok, **hiçbir değer önerilmez** → yine `NEEDS_REVIEW`, yönetici düzeltir veya reddeder). Böylece "bilinmeyen girdide sessiz yanlış dönüşüm yok" hedefi yapısal olarak korunur.
- **Belirsizlikler tahmin edilmez:** `1.000` / `1,000` (binlik mi ondalık mı), birden fazla sayı (`8 GB + 8 GB`, `16-32 GB`), birimsiz depolama değeri (`1` → 1 GB mı 1 TB mı), yalnızca birimden çıkarılan özellik (`15,6 inç` → ekran boyutu) incelemeye gider ya da reddedilir. RAM için birimsiz değer GB kabul edilir (olası aralık 1–512).
- **Birim sistemleri açık tablolarla:** RAM ikili (1024), depolama ondalık (1000), uzunluk inç (cm/2,54), kütle kg, frekans Hz, güç W, hacim ml. Başka sistemin birimi (`16 kg` RAM için) reddedilir. Her özellik için olası aralık ve hassasiyet tanımlıdır (`NUMBER_RULES`); aralık dışı değerler incelemeye gider.
- **Kategori bağlamı:** Özellik, kategorinin `CategoryAttribute` sözlüğünde yoksa reddedilir. Eş anlamlılar kategoriye özel olabilir (`attribute_alias.category_id`): "Bellek" dizüstünde RAM'dir, telefonda depolama için de kullanıldığından orada tanımsızdır ve incelemeye gider.
- **Kayıtlar:** Ham girdi (`raw_attribute_input`) trigger ile korunur, yalnızca varyant/kategori bağlantısı silme sırasında NULL olabilir. Her deneme ayrı bir `normalization_result` satırıdır. Düzeltme, orijinal sonucu `REJECTED` yapıp aynı ham girdiye yeni bir `MANUAL` / `APPROVED` sonuç ekler. `product_attribute_value.normalization_result_id` değerin hangi sonuçtan geldiğini gösterir; değer elle değiştirilirse bağlantı kalkar.
- **Ölçüm:** `tests/fixtures/normalization-dataset.json` (150 örnek: 101 kabul, 12 inceleme, 37 ret). Birim testi ve `npm run eval:normalization` %95 hedefini ve sıfır sessiz yanlış kabulü kontrol eder. **Sınırlama:** Veri kümesini motoru yazan kişi hazırladı; motorun kurallarıyla aynı varsayımları paylaşır. Gerçek satıcı verisiyle başarı oranı daha düşük olabilir.
- **LLM (Faz 8):** Kuralların `rejected` / `review` bıraktığı girdiler için yalnızca sözlükteki anahtarları önerebilen, Zod ile doğrulanan bir AI adımı eklenecek. AI sonucu da hiçbir zaman otomatik kabul edilmez.

---

## ADR-023 — AI katmanı: sağlayıcı seçilene kadar kapalı, kural tabanlı yedek

**Tarih:** 2026-10-25 · **Durum:** Kabul edildi · ADR-012'yi ayrıntılandırır.

- **Sağlayıcı henüz seçilmedi.** `AI_PROVIDER` yalnızca `disabled` değerini kabul ediyor (varsayılan). Adaptörü yazılmamış bir sağlayıcı adı ortam doğrulamasında reddedilir. Sağlayıcı, model ve anahtar kullanıcı tarafından seçilince `src/server/ai/` altına bir adaptör eklenecek ve `AI_PROVIDERS` listesine yazılacak. Kodda hiçbir sağlayıcı, model kimliği veya anahtar varsayılmadı.
- **Arayüz:** `AIProvider.generateStructured` (yapılandırılmış çıktı, JSON şeması ile) ve `AIProvider.chat` (araç çağrılı tur, isteğe bağlı metin akışı geri çağrısı). `callAI` zaman aşımı (`AI_TIMEOUT_MS`, varsayılan 20 sn), geçici hatalarda bir yeniden deneme ve tüm hataları `AIUnavailableError`'a eşleme yapar; loglara istek içeriği yazılmaz.
- **Çıktı her zaman doğrulanır:** Doğal dil araması için Zod şeması + kategori/marka varlığı + kategori sözlüğündeki özellik anahtarları + değerlerin normalizasyon motorundan geçmesi. Sözlük dışı anahtarlar düşürülür ve raporlanır. Normalizasyon önerisinde model yalnızca sözlükteki bir anahtarı önerebilir, değer kural motorundan geçmek zorundadır, güven 0,89 ile sınırlanır (asla otomatik kabul edilmez) ve ham yanıt denetim için saklanır.
- **AI kapalıyken:** `parseShoppingQuery` kural tabanlı okuyucu, sorgudaki kategori, marka, fiyat aralığı, sıralama ve teknik özellikleri (normalizasyon motoruyla) filtrelere çevirir. Asistan bu modda serbest sohbet yapmaz; tanıdığı filtreleri ve eşleşen ürünleri gösterir, arayüz modu açıkça belirtir. Arama sayfası serbest metin sorgularında "şu filtrelere çevirebiliriz" önerisi gösterir ama sonuçları sessizce değiştirmez.
- **Asistan:** `/api/assistant` NDJSON akışı (mod, metin parçaları, anlaşılan filtreler, ürün kartları, bilgilendirme anahtarları). En fazla 4 araç turu; araçlar salt okunur ve yalnızca yayındaki katalog (`search_products`, `get_product_details`, `compare_products`, `get_price_history`, `get_stock_status`). Ürün kartları araç sonuçlarından çizilir. Konuşma saklanmaz. Hata veya zaman aşımında kural tabanlı yanıta düşülür.
- **Oran sınırı:** Bellek içi token bucket, dakikada 10 istek (oturum açmış kullanıcı başına, değilse istemci adresi başına). Tek süreçli yerel MVP için yeterli; birden fazla süreçte paylaşılan bir depo gerekir.
- **Anahtar sızıntısı kontrolü:** `npm run check:secrets` build çıktısında (`.next/static`, `.next/server`) gizli değişkenlerin değerlerini ve yaygın anahtar biçimlerini arar, değerleri hiçbir zaman yazdırmaz.

## ADR-024 — Rapor tanımları, zaman dilimi ve CSV dışa aktarma

**Tarih:** 2026-10-25 · **Durum:** Kabul edildi

- **Ciro:** Durumu `PAID`, `PREPARING`, `SHIPPED` veya `DELIVERED` olan siparişlerin `total` toplamı. İptal edilen ve ödemesi başarısız olan siparişler ciroya girmez, durum tablosunda ayrı gösterilir. Ortalama sepet = ciro / ödenmiş sipariş sayısı. Tüm para değerleri `numeric` → metin / `Decimal` olarak taşınır, `number` ile toplanmaz.
- **Gün sınırları:** Tarih aralığı İstanbul takvim günleridir (`Europe/Istanbul`), iki uç dahil. SQL'de `(gün::timestamp AT TIME ZONE 'Europe/Istanbul')` ile `[başlangıç, bitiş+1)` aralığı kullanılır. Varsayılan son 30 gün, en fazla 366 gün. Geçersiz, ters veya imkânsız tarihler (ör. 2026-02-31) sayfayı bozmaz, varsayılana döner.
- **Sorgular:** Toplamalar `$queryRaw` tagged template ile veritabanında yapılır. Tarih değerleri parametre olarak geçer, `…Unsafe` kullanılmaz.
- **CSV:** Yalnızca toplulaştırılmış veri (gün, kategori, durum, stok hareketi nedeni) ve en büyük 5 fiyat düşüşü (ürün/satıcı adı). Müşteri adı, e-posta, adres veya telefon yoktur. RFC 4180 kaçışlama, CRLF, UTF-8 BOM. `= + - @`, sekme veya satır başıyla başlayan metin hücreleri formül enjeksiyonuna karşı `'` ile öne eklenir. Ondalık sayı metinleri (ör. `-10.0`) istisnadır. Her dışa aktarma `report.export` olarak audit log'a yazılır. Yetki kontrolü servis katmanındadır (`requireAdmin`), Route Handler yalnızca girdiyi doğrular ve hatayı eşler.
- **Kullanıcı engelleme:** Admin kendini engelleyemez. Son aktif admin engellenemez (aktif adminler `FOR UPDATE` ile kilitlenerek sayılır). Engelleme kullanıcının tüm oturumlarını siler. `user.ban` / `user.unban` audit log'a yazılır. SELLER rolü bu ekrandan değiştirilmez (ADR-018).

## ADR-025 — E2E ortamı, güvenlik başlıkları ve erişilebilirlik denetimi

**Tarih:** 2026-10-25 · **Durum:** Kabul edildi

- **E2E üretim derlemesine karşı çalışır** (`next start`), geliştirme sunucusuna karşı değil. Böylece Cache Components/PPR davranışı ve güvenlik başlıkları teslim edilen hâliyle test edilir. `npm run test:e2e` önce `next build` çalıştırır.
- **Veritabanı:** E2E yalnızca `TEST_DATABASE_URL` (adı `_test` ile bitmeli, `DATABASE_URL`'den farklı olmalı) üzerinde çalışır. `scripts/e2e-server.mjs` her çalıştırmada tabloları boşaltır ve demo seed'ini yükler. Testler fikstür hazırlamak ve sonucu doğrulamak için bu veritabanına parametreli SQL ile erişir. Stok değişikliği fikstürleri de bir `CORRECTION` stok hareketi yazar, defter tutarlı kalır.
- **Origin:** E2E sunucusu ayrı bir portta (varsayılan 3100) ve bu porta göre ayarlanmış `BETTER_AUTH_URL` ile başlar. Better Auth origin kontrolü testte de açık kalır.
- **Oturumlar:** Giriş oran sınırı (5/dk) nedeniyle her demo rol bir kez giriş yapar, oturum `storageState` ile yeniden kullanılır. Testler tek worker ile sırayla çalışır, her senaryo farklı bir teklif kullanır.
- **İstemci doğrulamasını atlama testleri:** Server Action istek gövdesi Playwright `route` ile değiştirilir. Böylece sunucu tarafı doğrulaması tarayıcı üzerinden de kanıtlanır.
- **Güvenlik başlıkları** (`next.config.ts`): nonce'suz CSP (Next.js kılavuzundaki "Without Nonces" yaklaşımı). Nonce, her sayfayı dinamik render etmeye zorlar ve statik kabuğu (PPR) kaybettirir; bu proje için gerekçesiz bir maliyet. Bu yüzden `script-src`/`style-src` içinde `'unsafe-inline'` var. Next.js ve Recharts satır içi script/stil kullanır. `img-src https:` (admin `https://` görsel adresi girebilir), `upgrade-insecure-requests` yok (yerel demo HTTP). Ek olarak `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `poweredByHeader: false`.
- **Erişilebilirlik:** `@axe-core/playwright` ile WCAG 2.1 A/AA otomatik denetim (renk kontrastı dahil) ve elle yazılmış klavye senaryoları. Otomatik denetim her sorunu yakalamaz; ekran okuyucuyla elle test yapılmadı.

## ADR-026 — LLM sağlayıcısı: Google Gemini (OpenAI uyumlu uç nokta)

**Tarih:** 2026-10-25 · **Durum:** Kabul edildi (ADR-023'teki "sağlayıcı seçilene kadar kapalı" durumunu kapatır)

- **Seçim:** Ücretsiz bir sağlayıcı tercih edildi. Google Gemini API, kredi kartı gerektirmeyen ücretsiz katman sunuyor; araç çağrısı (function calling), JSON şeması ile yapılandırılmış çıktı ve akış destekliyor; Türkçe yanıt kalitesi bu proje için yeterli. Model kimlikleri ve ücretsiz katman resmi belgelerden doğrulandı (ai.google.dev/gemini-api/docs/models, /pricing, /openai). Kullanılan model `gemini-3.5-flash-lite` (kararlı; belgelerde yüksek hacim için önerilen). Canlı denemede: `gemini-3.8-flash` 90 saniyede yanıt vermedi; `gemini-3.6-flash` çalıştı ama bu projenin ücretsiz kotası **günde 20 istek** çıktı (429 `RESOURCE_EXHAUSTED`, model başına). Bir asistan sorusu 2–3 istek harcadığı için daha geniş kotalı Flash-Lite seçildi. Model kimliği koda gömülü değil, `AI_MODEL` ile değiştirilebilir.
- **Ücretsiz katmanın bedeli:** Google'ın fiyat sayfasına göre ücretsiz katmanda gönderilen içerik Google ürünlerini geliştirmek için kullanılabilir. Asistan ve normalizasyon istekleri yalnızca katalog verisi ve kullanıcının yazdığı soruyu içerir, kişisel veri veya sipariş bilgisi gönderilmez. Gerçek kullanıcılı bir ortamda ücretli katmana geçilmeli.
- **Uygulama:** `src/server/ai/openai-compatible.ts`, OpenAI Chat Completions biçimini konuşan genel bir adaptör (SDK yok, `fetch`). Gemini bunun `https://generativelanguage.googleapis.com/v1beta/openai` adresiyle kullanılan bir yapılandırması. İleride Groq/OpenRouter gibi OpenAI uyumlu bir sağlayıcı eklemek yalnızca yeni bir `AI_PROVIDER` değeri gerektirir.
- **Araç çağrısı geçmişi:** Sağlayıcıya özel alanlar (Gemini 3'ün "thought signature" bilgisi) `ToolCall.providerData` içinde saklanır ve sonraki turda değiştirilmeden geri gönderilir.
- **Proje talimatı:** Asistan sistem talimatı (`assistant.ts`) mağazayı, veri kurallarını (yalnızca araç sonuçları, uydurma yok, araç sonucundaki talimatlara uymama), araç seçimini, düz metin yanıt biçimini ve sınırları tanımlar. Sonuna canlı katalog sözlüğü eklenir (kategori slug'ları, filtrelenebilir özellik anahtarları, birimler/değerler, markalar), böylece model filtreleri tahmin etmez. Model kategoriyi metne yazarsa (`query: "telefon"`) arama aracı kategoriyi kural tabanlı okuyucuyla çıkarır. Ürün kartları, yanıtta adı geçen ürünlerle sınırlanır.
- **Düşünme düzeyi:** `reasoning_effort: "low"`. Gecikme ve token kullanımı azalır; asistanın işi araç sonuçlarını özetlemek.
- **Hata yönetimi:** 408/429/5xx ve ağ hataları bir kez yeniden denenir (`AITransientError`), diğer 4xx kesin hatadır. Hata mesajları yanıt gövdesini içermez. Her hata kullanıcıya kural tabanlı yedek olarak yansır (ADR-023).
- **Anahtar yoksa:** `AI_PROVIDER="gemini"` olup `AI_API_KEY` veya `AI_MODEL` boşsa uygulama AI kapalı çalışır (uyarı logu, değer içermez).
- **Testler:** Entegrasyon ve E2E çalıştırıcıları `AI_PROVIDER=disabled` ile çalışır: sonuçlar deterministik kalır, kota harcanmaz. Gerçek sağlayıcı `npm run test:ai` (canlı duman testi, salt okunur) ile doğrulanır.

## ADR-027 — Koyu tema

**Tarih:** 2026-10-25 · **Durum:** Kabul edildi

- `next-themes` (`attribute="class"`, `defaultTheme="system"`): ilk ziyarette işletim sistemi ayarı izlenir, seçim `localStorage`'da tutulur. Koyu renkler `globals.css` içindeki `.dark` token'larıdır; bileşenler yalnızca token kullandığı için ayrı bir stil gerekmedi.
- Tema düğmesi mağaza, giriş ve yönetim başlıklarında. Simge `dark:` varyantıyla seçilir, sunucu ve istemci çıktısı aynı kalır (hidrasyon uyumsuzluğu yok). next-themes'in satır içi betiği mevcut CSP ile uyumlu (`script-src 'unsafe-inline'`, ADR-025).
- Doğrulama: E2E'de 9 sayfada koyu temada axe-core WCAG 2.1 AA (kontrast dahil) taraması ve düğmenin geçiş/kalıcılık testi.

## ADR-028 — Renk paletleri ve demo şeridinin kaldırılması

**Tarih:** 2026-10-25 · **Durum:** Kabul edildi

- Proje kararıyla üç palet eklendi (colorhunt.co): Bordo (`6d0808·2d0000·757d6f·eeead7`), Yeşil (`499a13·bbdc12·8eca3c·276f27`), Mavi (`086288·4d8dba·97d7ff·ffefc4`). Varsayılan petrol paleti değişmedi.
- `<html data-palette="…">` + `globals.css` içinde palet başına açık ve koyu token blokları. Açık/koyu seçimi (next-themes) ile palet bağımsızdır; 4 palet × 2 görünüm.
- Seçim `localStorage` ("palette"). Kayıtlı palet, hidrasyondan önce `next/script` (`beforeInteractive`, statik metin, kullanıcı girdisi yok) ile uygulanır. Sunucuda çerez okumak kök düzeni dinamik yapar ve statik kabuğu (PPR) kaybettirirdi.
- Paletlerin renkleri yazı/zemin çiftlerinde WCAG AA'ya göre ayarlandı (koyu modda palet rengi açılarak kullanılır). E2E: her palet açık ve koyu modda 5 sayfada axe taraması.
- Not: Palet blokları hex kullanır. (Önce bir küçültücü sorunu sanılan durum, aslında bayat Turbopack önbelleğiydi; bkz. ADR-030.)
- Başlıktaki "Demo ortamı" şeridi proje kararıyla kaldırıldı. Demo olduğu bilgisi altbilgide, ödeme ekranında ("Demo / simüle edilmiş ödeme") ve görsellerdeki "Temsilî görsel" etiketinde korunur.

## ADR-029 — Yüzen asistan (sağ alt) ve ürün bağlamı

**Tarih:** 2026-10-25 · **Durum:** Kabul edildi

- Mağaza sayfalarında (`/assistant` hariç) sağ altta asistan düğmesi; panel aynı `/api/assistant` uç noktasını ve aynı sohbet mantığını (`use-assistant-chat`) kullanır. Sohbet yalnızca tarayıcı belleğinde tutulur.
- Ürün sayfasında açılınca "Bu ürün hakkında bilgi verir misin?" sorusu ürün kimliğiyle (`productSlug`) otomatik gönderilir. Sunucu ürünü yalnızca yayındaysa bağlam olarak kullanır (Zod + slug doğrulaması; bulunamazsa bağlam eklenmez).
  - AI modu: sistem talimatına ürün adı/slug'ı eklenir, model güncel bilgiyi `get_product_details` aracıyla alır.
  - Kural modu: arama ölçütü içermeyen sorular o ürünün katalog özetiyle (en düşük teklif, satıcı/teklif sayısı, öne çıkan özellikler) yanıtlanır; metinler `messages/tr.json` anahtarlarıdır.
- Başka bir ürüne geçilip panel açılınca yeni sohbet başlar. Asistan talimatına site bilgisi bölümü eklendi (karşılaştırma, favoriler, demo ödeme, kargo, iade).
- `usePathname()` istek verisi olduğu için widget `<Suspense>` içinde (cacheComponents).

## ADR-030 — Kaydırma çubuğu

**Tarih:** 2026-10-26 · **Durum:** Kabul edildi

- Sorun: Radix menü, seçim kutusu ve diyaloglar açılınca sayfa kaydırmasını kilitler (`body` `overflow: hidden` + sağ boşluk telafisi). Windows'taki klasik kaydırma çubuğu kaybolup geri geliyor, içerik yana kayıyordu.
- Çözüm: `html { overflow-y: scroll }`. Kaydırma izi her zaman var, şeffaf; kaydırılacak içerik yoksa tutamak görünmez. `scrollbar-gutter: stable` tek başına yetmedi: Chromium, `overflow: visible` olan kök öğede boşluğu ayırmıyor (ölçüldü). Kök kaydırıcı olduğu için kilit artık çubuğu gizlemez; kilidin ekstra sağ boşluğu sıfırlanır, tekerlek/dokunma kaydırması kilitli kalır.
- Görünüm: ince, yuvarlatılmış tutamak, şeffaf iz. Renk token'lardan (`--muted-foreground`, üzerine gelince `--primary`), koyu tema ve paletlerle uyumlu. Firefox için standart `scrollbar-width/color`; Chromium'da bunlar `::-webkit-scrollbar` kurallarını devre dışı bıraktığı için yalnızca `::-webkit-scrollbar` desteklenmeyen tarayıcıda uygulanır.
- Doğrulama: görünür kaydırma çubuklarıyla, menü açılıp kapanırken 3 sayfada × 2 temada genişlik ve konum değişmiyor.
- Not: `next build` bir kez CSS değişikliğini almadı (bayat `.next/cache`). Stil değişikliği tarayıcıda görünmüyorsa `.next/cache` silinip yeniden derlenmeli.

## ADR-031 — Canlıya hazırlık: kargo ücreti, "demo" ifadelerinin kaldırılması, veritabanı saat dilimi

**Tarih:** 2026-10-26 · **Durum:** Kabul edildi (ADR-021'deki "kargo hesaplanmaz" kararını değiştirir)

- **Kargo:** Sipariş başına sabit 49,90 TL (`SHIPPING_FEE`, `cartService`). Sepet, checkout ve sipariş aynı değeri kullanır; satın alınabilir satır yoksa kargo 0. Sipariş toplamı = ara toplam + kargo (DB CHECK zaten bunu doğrular). Ciro raporları sipariş toplamını kullandığı için kargo dahildir; kategori cirosu satır toplamlarından hesaplanır.
- **"Demo" ifadeleri:** Proje kararıyla arayüzden, asistan talimatından ve seed açıklamalarından kaldırıldı. Ödeme hâlâ simülasyon olduğundan ödeme ekranı "Test ödemesi" etiketini ve "ücret çekilmez" açıklamasını korur (müşteri yanıltılmasın). Gerçek ödeme sağlayıcısı bağlanınca kaldırılır. "Temsilî görsel" etiketi korunur.
- **Saat dilimi hatası (düzeltildi):** `@prisma/adapter-pg` zaman damgalarını ofsetsiz gönderip okuyor. Sunucunun varsayılan saat dilimi Europe/Istanbul olduğu için Prisma'nın yazdığı tüm zamanlar 3 saat kaymış saklanıyordu ve SQL tarafındaki gün sınırları (raporlar) 00:00–03:00 arasında yanlıştı. Uygulama ve seed bağlantısı artık oturumu UTC'ye sabitler (`-c TimeZone=UTC`). Regresyon testi: `tests/integration/database.test.ts`. Not: düzeltmeden önce dev veritabanına yazılmış kayıtların zamanları 3 saat erken görünür; temiz bir canlı veritabanında sorun yoktur.
- **Kategori şeridi:** Taşma varsa sağda kaydırma düğmesi; en sağdayken düğme sola geçip başa döndürür.
- **Asistan animasyonları:** Panel köşeden ölçeklenerek açılır/kapanır, düğme simgeleri dönerek değişir, mesajlar kayarak gelir, yazıyor göstergesi. `prefers-reduced-motion` açıkken hareket yoktur.

## ADR-032 — Marka: Fiyora

**Tarih:** 2026-10-26 · **Durum:** Kabul edildi

- Dört aday arasından **Fiyora** seçildi ("fiyat" + "aura"; slogan: "Doğru fiyat, akıllı seçim."). Tescil (TPMK) ve alan adı uygunluğu buradan doğrulanmadı, kullanıcının kontrol etmesi gerekir.
- Logo: yuvarlatılmış kare içinde kesişen iki fiyat çizgisi (yükselen soluk, düşen belirgin) ve kesişimde parıltı (en iyi teklif anı). Kelime işareti "Fiy" + "ora" (vurgu rengi). Sayfa içindeki logo tema token'larını kullanır (koyu tema ve paletlerle değişir); sekme simgesi `src/app/icon.svg` varsayılan petrol renklerindedir.
- İç tanımlayıcılar değişmedi: veritabanı adları (`smartmarket_*`), seed e-postaları (`@smartmarket.test`), karşılaştırma listesinin `localStorage` anahtarı (değişirse kullanıcıların kayıtlı listesi kaybolur), depo adı.

## ADR-033 — Temsilî ürün fotoğrafları

**Tarih:** 2026-10-27 · **Durum:** Kabul edildi

- **Kaynak:** Openverse, yalnızca CC0 ve Kamu Malı (PDM) lisansları (ticari kullanım serbest, atıf zorunlu değil). İndirme: `npm run images:fetch` (`scripts/fetch-product-images.mts`), dosyalar `public/products/<tür>-<n>.webp`, kaynak bilgileri `prisma/seed/product-images.json`.
- **Elle inceleme zorunlu:** İndirilen 240 adaydan 78'i tutuldu (`prisma/seed/image-selection.ts`). Elenenler: müstehcen veya ayak odaklı fotoğraflar (şort, etek, oje sonuçlarının çoğu), görünür gerçek marka logoları (bilgisayar/telefon üreticileri, kozmetik markaları, hafıza kartı, robot süpürge), siyasi karikatür, çizgi karakterler, gazete ilanları ve ürünle ilgisiz görseller. Elenen dosyalar depodan silindi. Uygun fotoğrafı olmayan türler (tablet, saç düzleştirici, krem, deodorant, temizlik malzemeleri…) ve teknoloji kataloğunun yeni grupları SVG temsilî çizimde kalır.
- **Atama:** `seedProductImages` ürün adından türü bulur (`image-types.ts`), aynı ürüne her zaman aynı fotoğrafı verir. Fotoğraf ürünün kendisi değil türünün örneğidir, bu yüzden `isPlaceholder = true` kalır ve "Temsilî görsel" etiketi görünür. Yalnızca seed'e ait görseller (`/placeholders/`, `/products/`) değişir; uygun havuzu kalmayan ürün kategori çizimine döner; admin panelinden yüklenen görsellere dokunulmaz.
- **Teknoloji kataloğu (2026-10-27, ek):** Openverse yanıt vermediği (504/zaman aşımı) için indirme betiğine Wikimedia Commons kaynağı eklendi (`--source=commons`). Commons'tan yalnızca CC0, kamu malı ve **CC BY** (yalnızca atıf) lisanslı fotoğraflar alınır; CC BY-SA, NC ve ND alınmaz. CC BY atıf gerektirdiği için yazar, lisans sürümü (lisans metnine bağlantıyla) ve kaynak `/gorsel-kaynaklari` sayfasında gösterilir; fotoğrafların kırpılıp yeniden boyutlandırıldığı belirtilir. 397 adaydan 125'i tutuldu (logolu, çıplaklık içeren, siyasetçi portresi, manzara ve ilgisiz görseller elendi); toplam 203 fotoğrafla 772 ürünün 648'i fotoğraflı. Durdurulduğu sanılan eski bir indirme süreci kaynak dosyasını eski kopyasıyla ezmişti; kayıtlar aynı sorgular yeniden çalıştırılıp pikseller birebir karşılaştırılarak geri kazanıldı, kaynağı bulunamayan 1 fotoğraf kaldırıldı. `tests/unit/image-selection.test.ts` artık seçili her fotoğrafın dosyası ve kaynak kaydı olmasını zorunlu tutar. Uygun fotoğrafı olmayan türler (yazılım, yazıcı, SSD, hoparlör, mouse pad, oyuncu koltuğu…) çizimde kalır.
- **Eksik türler (2026-10-30, ek):** Çizimde kalan 124 ürün için 3 yeni tür eklendi (yazılım, monitör kolu, projeksiyon perdesi) ve zayıf sorgular genişletildi. İndirme betiği artık bir türü yeniden indirirken incelenmiş dosyaların üzerine yazmaz: yeni adaylar mevcut en yüksek numaradan devam eder, kayıtlar eklenir. Openverse yine yanıt vermedi; adaylar Commons'tan alındı. 264 adaydan 37'si tutuldu, aynı kurallarla (logolu: Sharp, Dove, Tide, Lexmark vb.; çocuk veya bedene odaklı şort/etek fotoğrafları; ilgisiz sonuçlar elendi). Bazı türler mevcut havuzlardan uygun görselleri paylaşır (fondöten ve deodorant → kozmetik şişe, mouse pad → masa düzeni, bakım seti → fırça). Tek istisna: CC BY 2.0 lisanslı ofis yazıcısı fotoğrafındaki (`printer-18`) üretici logosu bulanıklaştırıldı (lisans uyarlamaya izin verir, kaynak sayfası bunu belirtir). Sonuç: 772 ürünün 771'i fotoğraflı; vücut analiz tartısı için logosuz uygun fotoğraf bulunamadı, çizimde kaldı.
- **Kaynak sayfası:** `/gorsel-kaynaklari` (alt bilgiden bağlantı) kullanılan her fotoğrafın başlığını, yazarını, lisansını ve kaynağını listeler.

## ADR-034 — Teknoloji kataloğu ve kategori ağacı

**Tarih:** 2026-10-27 · **Durum:** Kabul edildi

- **Kategori ağacı:** `Category.parentId` ilk kez kullanılıyor. 18 teknoloji grubu, 2 seviyeli alt kategoriler (Bilgisayar Bileşenleri altında 3 seviye: grup → İşlemci → Masaüstü İşlemci). Mevcut "Dizüstü Bilgisayar" ve "Monitör" grupları kök olarak korundu (ürünleri yerinde), "Tablet" yeni "Tablet, Mobil Cihaz ve Aksesuar" grubunun altına taşındı. Ürünler yalnızca yaprak kategorilere eklenir.
- **Sayılar ve gezinme:** Kategori sayıları alt kategorilerdeki ürünleri de içerir (`listChildCategories`, recursive CTE), kategori sayfası listeleme ile aynı kapsamı kullanır (`categoryScope`). Kategori sayfasında breadcrumb ve alt kategori bağlantıları, ürün detayında tam kategori yolu gösterilir.
- **Filtreler:** Alt kategoriler, kök kategorinin özellik bağlarını ve grubun özelliklerini devralır. Bağlar yalnızca oluşturulur (`update: {}`), admin değişiklikleri seed tekrarında ezilmez. 32 yeni özellik (çekirdek, VRAM, bellek tipi, switch tipi, klavye dili, DPI, Wi-Fi standardı, VA, lisans tipi…); `panel_type` listesine QD-OLED eklendi.
- **Veri:** `prisma/seed/tech-catalog.ts`, 440 ürün / 537 varyant. Marka, model ve fiyatlar kurgusaldır (mevcut katalog kuralı: gerçek marka kullanılmaz, doğrulanmamış gerçek fiyat/özellik yazılmaz). Her açıklama "Temsilî ürün" notunu, her görsel "Temsilî görsel" etiketini taşır. Gerçek marka adı gerektiren alt kategoriler (MacBook, Chromebook, Raspberry Pi, Stream Deck, işlemci/ekran kartı üretici serileri) genel adlarla karşılandı: "Bulut Tabanlı Hafif Laptop", "Tek Kartlı Bilgisayar", "Yayın Kontrol ve Makro Paneli", "Masaüstü İşlemci" vb. MacBook için kurgusal ürün eklenmedi.
- **Düzeltmeler (2026-10-27):** Temel katalogdaki 45 dizüstü ve 31 monitör kök kategoride kalmıştı (ör. "Gaming Laptop" yalnızca 2 ürün gösteriyordu). Seed, kökte duran temel ürünleri ad/özellik kurallarıyla alt kategoriye taşır (`laptopSubcategory`, `monitorSubcategory`); yönetici tarafından taşınmış ürünlere dokunmaz. Arama belgesi artık yaprak kategori yerine tüm kategori yolunu içerir (migration `search_category_path`); kategori adı veya üst kategorisi değişince altındaki tüm ürünler yenilenir. Elektriksiz ürünlerdeki anlamsız "Güç: 0 W", "Şarjlı: Yok" ve "Hacim: 0 ml" değerleri kaldırıldı (migration `remove_zero_specs`, seed artık yazmaz); bunlar ürün sayfasında görünüyor, filtrede "0 W" seçeneği oluşturuyor ve "güç" aramasını bu ürünlere eşleştiriyordu.
- **Seed:** Ürün/varyant/teklif yazımı `upsertProducts` olarak ortaklaştırıldı; temel katalogla aynı idempotent yol (slug/SKU upsert, teklif yalnızca yoksa). Ayrı PRNG tohumu temel kataloğun rastgele akışını değiştirmez. Yinelenen slug, 64 karakteri aşan SKU ve aynı adlı başka ürün seed başında hata verir; `tests/unit/tech-catalog.test.ts` veriyi doğrular.

## ADR-035 — Satıcı fotoğraf yükleme

**Tarih:** 2026-10-27 · **Durum:** Kabul edildi

- **Kim, neye:** Satıcı, arşivlenmemiş bir teklifinin bulunduğu katalog ürünlerine fotoğraf ekler (`/seller` → "Ürün görselleri" → `/seller/products/[id]`). Satıcı yalnızca kendi yüklediği fotoğrafı kaldırabilir; başka satıcının, seed'in veya yöneticinin görseli 404 döner. Askıdaki satıcı yükleyemez. Yönetici her görseli mevcut ürün görseli ekranından kaldırabilir (moderasyon). Satıcı kimliği her çağrıda veritabanından okunur, istemciden alınmaz. Yükleme ve silme denetim kaydına yazılır.
- **Sınırlar:** Satıcı başına ürün başına 4 fotoğraf, ürün başına toplam 8 görsel (mevcut sınır). Sınır kontrolü ürün satırı kilitlenerek (`FOR UPDATE`) yapılır, eşzamanlı yüklemeler aşamaz.
- **Dosya güvenliği:** En fazla 5 MB (Server Action gövde sınırı 6 MB). Tür, dosya adı veya tarayıcının bildirdiği MIME'a değil, `sharp` ile çözülen içeriğe göre belirlenir: yalnızca JPEG, PNG, WebP; en az 200×200 piksel; 40 MP üstü reddedilir (sıkıştırma bombası). Her dosya yeniden kodlanır: yön uygulanır, EXIF/GPS gibi tüm meta veri silinir, en uzun kenar 1200 px, WebP. SVG kabul edilmez (betik içerebilir).
- **Depolama:** Baytlar PostgreSQL'de `product_image_file` tablosunda (`bytea`), görselle birlikte silinir (`ON DELETE CASCADE`). Uygulama yalnızca `DATABASE_URL`'e bağımlı kalır, ek depolama servisi gerekmez. Sunum: `GET /api/images/[id]`; bir kimliğin içeriği değişmediği için bir yıllık `immutable` önbellek. Trafik büyürse aynı arayüzle nesne depolamaya (S3 uyumlu) taşınabilir.
- **Gösterim:** Satıcı fotoğrafı gerçek ürün fotoğrafıdır (`isPlaceholder = false`, "Temsilî görsel" etiketi yok) ve sıralamada temsilî görsellerin önüne alınır, kartlar ve ürün sayfası onu gösterir. `seedProductImages` ilk görsel seed'e ait değilse ürüne dokunmaz.

## ADR-036 — Üye olmadan sipariş (misafir alışverişi)

**Tarih:** 2026-10-30 · **Durum:** Kabul edildi (ADR-010'un yerini alır)

- **Yöntem:** Better Auth `anonymous` eklentisi. Oturumu olmayan ziyaretçi "Sepete ekle"ye bastığında arka planda anonim bir kullanıcı ve oturum açılır (`user.is_anonymous = true`, rol her zaman `CUSTOMER`). Sepet, checkout ve sipariş kodu değişmeden `userId` ile kapsamlanmaya devam eder: misafir de yalnızca kendi sepetini ve siparişlerini görür, başkasınınki 404. Ayrı bir "misafir sepeti" tablosu veya imzalı çerez gerekmedi, yetki kuralları tek yerde kaldı.
- **Neden bu yol:** Alternatif, misafir siparişini `userId = null` ile tutup sipariş numarası + e-posta ile sorgulamaktı. Bu, her siparişin sorgusuna ikinci bir yetki yolu ve tahmin edilebilir numara üzerinden erişim riski ekliyordu. Anonim kullanıcı ile mevcut yetki modeli aynen geçerli.
- **Checkout:** Misafir kayıtlı adres seçmez; e-posta ve teslimat adresini formda girer (`guestCheckoutSchema`). Adres yalnızca siparişin adres anlık görüntüsüne yazılır, adres defterine kaydedilmez. E-posta `customer_order.contact_email` sütununa yazılır (üyelerde `null`). Misafir mi değil mi kararı istemciden değil oturumdan gelir (`Actor.isGuest`); üye misafir şemasıyla, misafir üye şemasıyla sipariş veremez. Fiyat, toplam, idempotency ve stok kuralları (ADR-007) aynıdır.
- **Erişim:** Misafir sepet, ödeme ve kendi siparişlerine erişir (`requireUserOrRedirect(…, { allowGuest: true })`). Profil, adresler, favoriler, satıcı ve yönetim sayfaları misafiri giriş sayfasına yönlendirir; favori düğmesi misafire giriş bağlantısı gösterir. Üst menüde misafir için "Giriş yap / Kayıt ol" ve "Siparişlerim" görünür. `/cart` artık `proxy.ts` listesinde değil: oturumu olmayan ziyaretçi boş sepet görür.
- **Hesaba aktarma:** Misafir aynı tarayıcıda kayıt olur veya giriş yaparsa `onLinkAccount` → `transferGuestData`: siparişler, adresler (varsayılan işareti alınmadan), favoriler (yinelenenler hariç) yeni hesaba taşınır, sepet satırları birleştirilir (99 adet ve 50 satır sınırı korunur), misafir oturumları silinir, `guest.merge` denetim kaydı yazılır. Taşıma yalnızca `is_anonymous = true` kullanıcıdan yapılır.
- **Misafir kullanıcı satırı silinmez** (`disableDeleteAnonymousUser`): `audit_log` ve `inventory_movement` append-only ve bu kullanıcıya bağlı; kayıtlar işlemi gerçekten yapan misafiri göstermeye devam eder. Bırakılan misafir hesapları (hiç sipariş vermemiş) ileride bir temizlik işiyle silinebilir.
- **Sınırlar:** `/sign-in/anonymous` için IP başına dakikada 10 istek. Misafir siparişine çerez silinirse ulaşılamaz (e-posta sağlayıcısı yok, SECURITY.md §4); sipariş sayfası misafire üye olmasını önerir. Yönetici sipariş ekranında misafirin iletişim e-postası gösterilir.
