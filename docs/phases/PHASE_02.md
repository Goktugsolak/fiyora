# Faz 2 Raporu: Kimlik Doğrulama ve Yetkilendirme

**Tarih:** 2026-10-24 · **Durum:** Tamamlandı

## Tamamlanan işler
- **Better Auth 1.7.12** e-posta/parola girişiyle kuruldu. Oturumlar veritabanında tutuluyor ve iptal edilebiliyor, parola hash'i scrypt.
  - `src/server/auth/auth.ts`: auth örneği ilk kullanımda oluşturuluyor (build sırasında anahtar gerekmiyor). Telemetri kapalı.
  - Ek kullanıcı alanları (`role`, `banned`, `phone`) `input: false`, yani istemciden alınmıyor.
  - `/update-user`, `/change-email`, `/delete-user` uç noktaları kapatıldı.
  - Oran sınırı: giriş için dakikada 5, kayıt ve sıfırlama isteği için dakikada 3 deneme.
  - Engellenmiş kullanıcıya `databaseHooks.session.create.before` ile oturum açtırılmıyor.
  - Cookie cache kapalı: rol değişikliği ve engelleme bir sonraki istekte etkili oluyor.
  - Origin/CSRF kontrolü test ortamında da açıkça etkin.
- **Yetki katmanı:**
  - `permissions.ts`: G/Ç yapmayan saf yardımcılar (`assertAuthenticated`, `assertRole`, `hasRole`, `isRole`).
  - `session.ts`: `getCurrentUser`, `getActor`, `requireUserOrRedirect`. Oturum her istekte React `cache` ile bir kez okunuyor. `use cache: private` bilerek kullanılmadı, çünkü rol değişikliğinin hemen yansıması gerekiyor.
  - `errors.ts`: `AppError` hiyerarşisi. `actions/result.ts`: hataları istemciye ayrıntı sızdırmadan eşleyen ortak sonuç tipi.
- **Servisler:**
  - `address`: kullanıcının kendi adreslerini listeleme, ekleme, güncelleme, silme ve varsayılan yapma. `userId` her zaman `WHERE` koşulunda. Başkasının kaydına erişim 404 dönüyor. Adres sınırı 10. Tek varsayılan adres kuralı servis ve veritabanı düzeyinde.
  - `user`: profil görüntüleme ve güncelleme (yalnızca ad ve telefon).
  - `changeUserRole`: yalnızca ADMIN. Reddedilen denemeler audit'e yazılıyor. Son admin korunuyor (`FOR UPDATE` ile eş zamanlı düşürmelere karşı). Hedefin oturumları iptal ediliyor. Değişiklik audit'e yazılıyor.
  - `audit`: append-only kayıt.
- **Veritabanı:** `Role` enum'u. User, Session, Account, Verification, Address ve AuditLog modelleri. Varsayılan adres için kısmi unique indeks, küçük harf e-posta CHECK'i, audit_log için append-only trigger (`forbid_row_mutation`).
- **Sayfalar:**
  - `(auth)` grubu: `/login`, `/register`, `/forgot-password` (demo uyarılı), `/reset-password`.
  - `(site)` grubu: `/profile`, `/addresses` (pencere içi form, silme onayı, varsayılan yapma), `/admin` (geçici). Header'da oturum durumuna göre kullanıcı menüsü.
  - Oturumu okuyan tüm bölümler `<Suspense>` içinde akıyor, sayfa kabukları statik ön render ediliyor.
- **Formlar:** React Hook Form ve Zod. Aynı şema istemcide ve sunucuda kullanılıyor, hata mesajları i18n anahtarı. Türkiye cep telefonu `+90` biçimine normalize ediliyor (idempotent).
- `?next=` parametresi `safeRedirectPath` ile açık yönlendirmeye karşı korunuyor.
- `src/proxy.ts`: hesap ve admin yolları için yalnızca çerez varlığına bakan yönlendirme. Asıl kontrol servislerde.
- **Seed:** `.env`'den alınan e-posta ve parolalarla ADMIN, SELLER ve CUSTOMER demo hesapları (Better Auth `hashPassword`).
- İstemciye yalnızca istemci bileşenlerinin kullandığı çeviri bölümleri gönderiliyor (önceden tüm katalog gidiyordu).

## Önemli bulgular (kaynak kodu ve testlerle doğrulandı)
| Bulgu | Etki | Yapılan |
|---|---|---|
| Better Auth `NODE_ENV=test` ortamında origin/CSRF kontrolünü varsayılan olarak kapatıyor | Testler, geliştirme ve üretimden daha zayıf bir yapılandırmayı sınıyordu. Yabancı origin testi 200 alıyordu | `advanced.disableOriginCheck: false` açıkça verildi. Test artık 403 alıyor |
| `BETTER_AUTH_SECRET` tanımsızsa geliştirmede herkesçe bilinen sabit bir anahtara dönülüyor | Oturumlar tahmin edilebilir anahtarla imzalanabilirdi | Değişken zorunlu ve en az 32 karakter (`getAuthEnv`) |
| `input: false` alanlar kayıtta hata vermeden yok sayılıyor | Rol enjeksiyonu engelleniyor ama sessizce | Davranış testle sabitlendi (200 + `CUSTOMER`) |
| `/update-user` rastgele gövde kabul ediyor | Gereksiz saldırı yüzeyi | `disabledPaths` ile kapatıldı, test 404 bekliyor |
| `restrict_violation` SQLSTATE'i Prisma'da "Foreign key constraint violated" olarak görünüyordu | Yanıltıcı hata mesajı | Yeni migration ile P0001'e geçildi |
| `onDelete: SetNull` ile append-only trigger çakışıyordu | Kullanıcı silme anlaşılmaz bir hatayla düşerdi | FK `Restrict` yapıldı. Kural: audit geçmişi olan kullanıcı silinmez, engellenir |
| `@hookform/resolvers@6`, Prisma'nın getirdiği `effect@3` ile çakışıyor | npm kurulumu reddediyor | Zod 4'ü destekleyen 5.9.2 kullanıldı (`--force` kullanılmadı) |
| `Set-Content -Encoding utf8` (PowerShell 5.1) `package.json`'a BOM ekledi | Araçlar BOM'lu JSON'u okuyamayabilir | BOM kaldırıldı. Bundan sonra dosya düzenlemeleri Edit aracıyla yapılacak |

## Yeni migration'lar
- `20261024171740_auth_and_audit`: kimlik tabloları, Address, AuditLog ve elle eklenen kısıtlar ile trigger.
- `20261024173000_append_only_error_code`: trigger fonksiyonunun SQLSTATE düzeltmesi (`CREATE OR REPLACE`).
- Drift kontrolü: **No difference detected**.

## Çalıştırılan komutlar ve sonuçları
| Komut | Sonuç |
|---|---|
| `npm run db:deploy` / `db:test:deploy` | 2 yeni migration iki veritabanına da uygulandı |
| `npm run db:seed` | 4 kategori, 4 marka, 3 demo hesap |
| `npm run lint` | 0 hata |
| `npm run typecheck` (`next typegen && tsc`) | 0 hata |
| `npm test` | 5 dosya, **57/57 geçti** |
| `npm run test:integration` | 5 dosya, **30/30 geçti** (sıralı çalışıyor) |
| `npm run format:check` | Temiz |
| `npm run build` | Başarılı (11 rota) |

İlk entegrasyon çalıştırmasında 3 test başarısız oldu, nedenleri yukarıdaki bulgular tablosunda. Hepsi kök nedeni çözülerek düzeltildi. Tek test değişikliği, rol enjeksiyonu testindeki yanlış varsayımı (400 beklentisi) doğrulanmış davranışla (200 + `CUSTOMER`) değiştirmekti.

### Canlı HTTP doğrulaması (`npm run dev` + curl)
| Senaryo | Sonuç |
|---|---|
| Oturumsuz `/profile` | 307 → `/login?next=%2Fprofile` |
| `role: "ADMIN"` ile kayıt | 200. Profilde rol "Müşteri" |
| Müşteri olarak `/admin` | "Bu sayfaya erişim yetkiniz yok" (ve `access.denied` audit kaydı) |
| Admin olarak `/admin` | "Demo Yönetici olarak giriş yapıldı" |
| Yabancı origin ile giriş | 403 |
| Var olan ve olmayan e-posta için sıfırlama isteği | İkisi de aynı 200 yanıtı (hesap varlığı sızmıyor) |
| Sıfırlama bağlantısı | Sunucu konsoluna `[auth][demo]` önekiyle yazıldı |
| Çıkış sonrası `/profile` | 307 → `/login` |

## Kabul kriterleri
- [x] Kullanıcı rolleri güvenli biçimde atanıyor: kayıt her zaman CUSTOMER, rol yalnızca admin servisiyle değişiyor, son admin korunuyor.
- [x] Yetkisiz kullanıcı admin işlemi yapamıyor: servis ForbiddenError veriyor ve audit'e yazıyor, sayfa erişimi reddediyor.
- [x] Kullanıcılar başkasının kişisel verilerini görüntüleyemiyor: adres servisi 404 dönüyor, listede yalnızca kendi kayıtları var.
- [x] Yetkilendirme testleri mevcut: birim ve entegrasyon testleri.

## Doğrulanmayanlar ve bilinen eksikler
- **Tarayıcıda görsel ve etkileşimli test yapılmadı.** Formlar, açılır menü, adres penceresi ve toast'lar tip kontrolü ve build'den geçti, sunucu tarafı akışlar curl ile doğrulandı. Ancak istemci tarafı etkileşim (form gönderimi, hydration) bir tarayıcıda denenmedi. Server Action'lar HTTP ile değil servis testleriyle doğrulandı. E2E (Playwright) Faz 10'da planlı.
- **SELLER rolü atanamıyor** (bilinçli): Seller modeli Faz 3'te gelecek. Demo satıcı kullanıcısı şimdilik herhangi bir satıcı kaydına bağlı değil.
- Rol yönetimi arayüzü (`/admin/users`) Faz 9'da. Servis ve testleri hazır.
- Oran sınırı bellekte tutuluyor, sunucu yeniden başlayınca sıfırlanıyor (tek süreçli yerel MVP için kabul edildi).
- Geliştirme veritabanında canlı testten kalan `canli-test@smartmarket.test` müşteri hesabı duruyor. Audit kaydı olduğu için tasarım gereği silinemiyor. Zararsız, istenirse `banned` yapılabilir.
- Admin paneli geçici bir düzende. Kenar çubuklu admin düzeni Faz 3'te.

## Faz 3'ün ön koşulları
- Seller modeli eklenince: `User.sellerId`, `(role='SELLER') = (seller_id IS NOT NULL)` CHECK'i, demo satıcının bir Seller kaydına bağlanması ve `changeUserRole`'ün SELLER desteği.
