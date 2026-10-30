# Güvenlik

## 1. Tehdit ve risk listesi

Son tam doğrulama: 2026-10-25 (Faz 10). "Doğrulama" sütunu, önlemin nasıl kanıtlandığını gösterir. ✓ = otomatik test veya yapılmış inceleme var.

| # | Risk | Önlem | Doğrulama |
|---|---|---|---|
| S1 | Müşterinin başkasının sipariş/adres verisini görmesi (IDOR) | Tüm kullanıcıya ait sorgular `where: { id, userId: actor.userId }` biçiminde. Bulunamazsa 404 döner (403 yerine, varlık bilgisi sızmasın) | ✓ Entegrasyon (`address.test.ts`, `checkout.test.ts`) + E2E `order-access.spec.ts` |
| S2 | Yetki yükseltme (kayıtta `role: ADMIN` göndermek) | `role` alanı `input: false`. Rol yalnızca admin servisiyle değişir. Rol değişince kullanıcının oturumları iptal edilir. `/update-user` kapalı | ✓ Entegrasyon (`auth.test.ts`, `user-role.test.ts`) |
| S3 | Admin işlemine yetkisiz erişim | Servis katmanında `requireAdmin` / `requireRole`. `proxy.ts` yalnızca yönlendirme yapar. Admin sayfaları içerikte `getAdminViewer` ile kontrol eder (ADR-019) | ✓ Her admin servisi için ret testi + E2E `admin-access.spec.ts` (müşteri, satıcı, oturumsuz) |
| S4 | Satıcının başka satıcının teklifini değiştirmesi | `assertSellerOwnsListing` | ✓ Entegrasyon (`seller-listing.test.ts`) |
| S5 | İstemciden gelen fiyat/toplam manipülasyonu | Checkout girdisinde fiyat alanı yok (bilinmeyen alanlar atılır). Toplamlar sunucuda Decimal ile hesaplanır | ✓ Birim + entegrasyon + E2E (`unitPrice`/`total` eklenmiş istek, toplam sunucu fiyatı) |
| S6 | Stok yarışı (eş zamanlı sipariş) | Koşullu UPDATE + CHECK kısıtı + transaction | ✓ Paralel checkout ve paralel stok düşümü testleri + E2E `stock.spec.ts` |
| S7 | Mükerrer sipariş (çift tıklama, yeniden gönderme) | `UNIQUE(userId, idempotencyKey)` | ✓ Entegrasyon (ardışık ve eş zamanlı aynı anahtar → tek sipariş) |
| S8 | SQL injection | Prisma, raw sorgularda yalnızca `$queryRaw` / `$executeRaw` tagged template. `…Unsafe` yasak | ✓ Kod taraması: `src/` içinde `Unsafe` kullanımı yok (yalnızca üretilmiş Prisma istemcisinde tanım). Test araçlarındaki ham SQL parametreli; E2E sıfırlamadaki `TRUNCATE` tablo adlarını sistem kataloğundan alır |
| S9 | XSS | React otomatik escape yapar. `dangerouslySetInnerHTML` yok. Asistan metni düz metin (`whitespace-pre-wrap`). CSP: `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'` (S22) | ✓ Kod taraması |
| S10 | CSRF | Server Actions'ın yerleşik Origin kontrolü + Better Auth origin kontrolü (test ortamında da açıkça etkin, ADR-003). Yabancı origin'den gelen giriş isteği 403 alıyor | ✓ Entegrasyon (`auth.test.ts`) + canlı istek |
| S10b | Açık yönlendirme (`?next=`) | `safeRedirectPath()` yalnızca aynı origin'deki göreli yolları kabul ediyor | ✓ Birim testi |
| S11 | Parola güvenliği | Better Auth scrypt hash. En az 8, en fazla 128 karakter. Giriş hatasında genel mesaj ("E-posta veya parola hatalı"). Engelli hesap için ayrı kod (`ACCOUNT_BANNED`), diğer 403'ler "hesap kapatılmış" olarak gösterilmez | ✓ Birim + entegrasyon |
| S12 | Kaba kuvvet / kötüye kullanım | İki katman: (1) Better Auth IP başına oran sınırı (giriş 5/dk, kayıt 3/dk, sıfırlama 3/dk); (2) **hesap başına** sınır (giriş 10/dk, sıfırlama isteği 3/dk, `auth.ts` → `hooks.before`). İstemci adresi `X-Forwarded-For` başlığından okunur ve önünde güvenilir bir proxy yoksa istemci bu başlığı kendisi belirleyebilir; Faz 10'da başlığı her istekte değiştirerek IP sınırının atlatılabildiği doğrulandı, hesap başına sınır bu yüzden eklendi. Ödünleşim: bir adrese art arda deneme yapan biri, o hesabın sahibinin girişini yaklaşık bir dakika geciktirebilir. AI uç noktasında bellek içi token bucket (10/dk). Tek süreçli yerel MVP için yeterli; üretimde proxy `X-Forwarded-For` değerini kendisi yazmalı | ✓ Entegrasyon (IP: 5 × 401 sonra 429; hesap: başlık değiştirilerek 10 × 401 sonra 429 `ACCOUNT_RATE_LIMITED`) + canlı istek (`next start`, aynı sonuçlar) + AI token bucket için birim testi (`ai.test.ts`) |
| S13 | API anahtarı sızıntısı | AI anahtarı yalnızca `src/server/env.ts` (`server-only`) üzerinden okunur. `NEXT_PUBLIC_` önekiyle gizli bilgi tutulmaz. İstemci bileşenleri `@/server/*` modülü içe aktarmaz (yalnızca Server Action referansları) | ✓ `npm run check:secrets` (build çıktısı, 1624 dosya, sızıntı yok) + kod taraması |
| S14 | Prompt injection (ürün açıklaması veya kullanıcı mesajı yoluyla) | Araçlar salt okunur ve yalnızca yayındaki katalog verisine erişir. Kullanıcı verisine veya yazma işlemine erişim yoktur. Araç girdileri Zod ile doğrulanır | ✓ Entegrasyon (sahte sağlayıcı: geçersiz araç, bilinmeyen araç). Gerçek modelle kırmızı takım testi yapılmadı (sağlayıcı yok) |
| S15 | LLM çıktısının doğrudan veriye yazılması | Zod + sözlük kontrolü. AI önerisi asla otomatik kabul edilmez (güven ≤ 0,89 → inceleme kuyruğu) | ✓ Birim + entegrasyon |
| S16 | Hassas veri loglama | Parola, oturum token'ı, tam adres ve telefon loglanmaz. Beklenmeyen hatalarda yalnızca hata adı loglanır. AuditLog metadata türü yalnızca kimlik/enum/sayı değerlerine izin verir. **Bilinçli istisna:** parola sıfırlama bağlantısı yalnızca geliştirme ortamında sunucu konsoluna yazılıyor (§4) | ✓ Kod taraması (`console.*` çağrıları tek tek incelendi) |
| S17 | Hata mesajında iç bilgi sızması | `AppError` → kullanıcı mesajı anahtarı. Beklenmeyen hata → genel mesaj | ✓ Birim testi + kod incelemesi |
| S18 | Demo admin parolasının üretimde kullanılması | Seed, `NODE_ENV=production` iken çalışmaz. Parola `.env`'den gelir, koda gömülmez | ✓ Seed kodu incelemesi |
| S19 | Kart verisi toplanması | Checkout formunda kart alanı yok. "Demo / simüle edilmiş ödeme" etiketi ve açıklaması var | ✓ E2E `shopping.spec.ts` (etiket var, kart alanı yok) |
| S20 | Girdi boyutu saldırıları | Zod üst sınırları: arama sorgusu 100 karakter, sayfa numarası en fazla 1000, AI mesajı 2000 karakter ve en fazla 12 mesaj, sepet adedi 1–99, sepet en fazla 50 satır. Görsel URL'leri yalnızca `https://` veya `/placeholders/` (alan adı listesi yok, görsel istemci tarafından `<img>` ile yüklenir) | ✓ Birim + E2E (geçersiz miktarlar) |
| S21 | CSV dışa aktarmada veri sızıntısı | Yalnızca toplulaştırılmış veri, kişisel veri yok. Formül enjeksiyonu kaçışlaması. Her dışa aktarma denetim kaydına yazılır | ✓ Birim + entegrasyon (Faz 9) |
| S22 | Clickjacking, MIME sniffing, sızdırılan referrer | `next.config.ts`: CSP (nonce'suz, `frame-ancestors 'none'`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`. `X-Powered-By` kapalı (ADR-025) | ✓ Canlı istek (başlıklar) + E2E erişilebilirlik testi 17 sayfada CSP ihlali dahil konsol hatası olmadığını doğruluyor |

## 2. Rol yetki matrisi

| İşlem | Ziyaretçi | Misafir** | CUSTOMER | SELLER | ADMIN |
|---|---|---|---|---|---|
| Katalog görüntüleme/arama/karşılaştırma | ✓ | ✓ | ✓ | ✓ | ✓ |
| Sepet, sipariş verme, kendi siparişleri | – | ✓ | ✓ | ✓* | ✓* |
| Favori, adres defteri, profil (kendi) | – | – | ✓ | ✓* | ✓* |
| Başkasının siparişini görme | – | – | – | – | ✓ (admin paneli) |
| Kendi tekliflerinin fiyat/stok güncellemesi | – | – | – | ✓ | ✓ |
| Başka satıcının teklifi | – | – | – | – | ✓ |
| Ürün/kategori/marka yönetimi | – | – | – | – | ✓ |
| Satıcı oluşturma, SELLER rolü atama | – | – | – | – | ✓ |
| ADMIN rolü atama | – | – | – | – | ✓ (son admin kendi rolünü düşüremez) |
| Raporlar, audit log, normalizasyon inceleme | – | – | – | – | ✓ |

\* MVP'de satıcı ve admin hesapları alışveriş yapabilir. Bu bir iş kuralı kararıdır ve gerekirse kapatılabilir.

** Misafir: ilk "Sepete ekle" ile açılan anonim oturum (ADR-036). Rolü her zaman CUSTOMER'dır, `getCurrentUser` anonim ama CUSTOMER olmayan oturumu reddeder. Misafir/üye ayrımı oturumdan okunur, istemci gönderemez. Kayıt/girişte siparişleri hesaba taşınır.

## 3. Gizli bilgiler
- `.env` Git'e eklenmez. `.env.example` yalnızca placeholder içerir.
- `AUTH_SECRET` yerelde rastgele üretilir (README'de PowerShell ve bash komutları olacak).
- LLM anahtarı kullanıcı tarafından sağlanır ve hiçbir belgeye, loga veya terminal çıktısına yazılmaz.
- Anahtar yoksa uygulama açılır, AI özellikleri "yapılandırılmadı" durumunu gösterir.

## 4. Parola sıfırlama (yerel demo)
Gerçek e-posta altyapısı yok. Geliştirme ortamında sıfırlama bağlantısı sunucu konsoluna yazılır ve arayüzde "Demo modunda e-posta gönderilmez" uyarısı gösterilir. Üretimde e-posta sağlayıcısı yapılandırılmadan bu akış devre dışı kalır.
