# Güvenlik

## 1. Tehdit ve risk listesi

| # | Risk | Önlem | Doğrulama |
|---|---|---|---|
| S1 | Müşterinin başkasının sipariş/adres verisini görmesi (IDOR) | Tüm kullanıcıya ait sorgular `where: { id, userId: actor.userId }` biçiminde. Bulunamazsa 404 döner (403 yerine, varlık bilgisi sızmasın) | Entegrasyon + E2E testi |
| S2 | Yetki yükseltme (kayıtta `role: ADMIN` göndermek) | `role` alanı `input: false`. Rol yalnızca admin servisiyle değişir. Rol değişince kullanıcının oturumları iptal edilir | Entegrasyon testi |
| S3 | Admin işlemine yetkisiz erişim | Servis katmanında `requireRole`. `proxy.ts` yalnızca yönlendirme yapar | Her admin servisi için ret testi |
| S4 | Satıcının başka satıcının teklifini değiştirmesi | `assertSellerOwnsListing(actor, listing)` | Entegrasyon testi |
| S5 | İstemciden gelen fiyat/toplam manipülasyonu | Checkout girdisinde fiyat alanı yok. Toplamlar sunucuda Decimal ile hesaplanır | Birim + entegrasyon testi |
| S6 | Stok yarışı (eş zamanlı sipariş) | Koşullu UPDATE + CHECK kısıtı + transaction | Paralel checkout testi |
| S7 | Mükerrer sipariş (çift tıklama, yeniden gönderme) | `UNIQUE(userId, idempotencyKey)` | Entegrasyon testi |
| S8 | SQL injection | Prisma, raw sorgularda yalnızca `$queryRaw` tagged template kullanılır. `$queryRawUnsafe` yasak | Lint kuralı / kod incelemesi |
| S9 | XSS | React otomatik escape yapar. `dangerouslySetInnerHTML` yasak. Ürün açıklaması düz metin veya güvenli markdown alt kümesiyle gösterilir. LLM çıktısı düz metin/markdown olarak sanitize edilip gösterilir | Kod incelemesi |
| S10 | CSRF | Server Actions'ın yerleşik Origin kontrolü + Better Auth origin kontrolü (test ortamında da açıkça etkin, ADR-003). Yabancı origin'den gelen giriş isteği 403 alıyor | Entegrasyon testi (`auth.test.ts`) + canlı istek ✓ |
| S10b | Açık yönlendirme (`?next=`) | `safeRedirectPath()` yalnızca aynı origin'deki göreli yolları kabul ediyor (`//host`, `/\host`, şemalı URL ve kontrol karakterleri reddediliyor) | Birim testi ✓ |
| S11 | Parola güvenliği | Better Auth scrypt hash. En az 8 karakterlik parola kuralı. Giriş hatasında "e-posta veya parola hatalı" gibi genel bir mesaj | Birim testi |
| S12 | Kaba kuvvet / kötüye kullanım | Giriş, kayıt, parola sıfırlama ve AI uç noktalarında oran sınırı (Better Auth yerleşik + AI için bellek içi token bucket. Tek süreçli yerel MVP için yeterli, ölçeklenince Redis değerlendirilir) | Entegrasyon testi |
| S13 | API anahtarı sızıntısı | AI anahtarı yalnızca `src/server/**` içinde okunur, `server-only` paketiyle istemciye import edilmesi engellenir. `NEXT_PUBLIC_` önekiyle gizli bilgi tutulmaz. Build çıktısında anahtar araması yapılır | Build sonrası `grep` kontrolü (Faz 8) |
| S14 | Prompt injection (ürün açıklaması veya kullanıcı mesajı yoluyla) | Araçlar salt okunur ve yalnızca yayındaki katalog verisine erişir. Kullanıcı verisine veya yazma işlemine erişim yoktur. Araç girdileri Zod ile doğrulanır. Sistem talimatı ile kullanıcı içeriği ayrı tutulur | Kırmızı takım test istemleri (Faz 8) |
| S15 | LLM çıktısının doğrudan veriye yazılması | Normalizasyon çıktısı Zod + sözlük kontrolünden geçer. Düşük güven → inceleme kuyruğu | Birim testi |
| S16 | Hassas veri loglama | Parola, oturum token'ı, tam adres ve telefon loglanmaz. AuditLog metadata alanları beyaz listeyle sınırlıdır. **Bilinçli istisna:** e-posta sağlayıcısı olmadığı için parola sıfırlama bağlantısı (token içerir) yalnızca geliştirme ortamında sunucu konsoluna yazılıyor. Üretimde bu akış hata veriyor (§4) | Kod incelemesi |
| S17 | Hata mesajında iç bilgi sızması | `AppError` → kullanıcı mesajı. Beklenmeyen hata → genel mesaj, ayrıntı yalnızca sunucu logunda | Birim testi |
| S18 | Demo admin parolasının üretimde kullanılması | Seed, `NODE_ENV=production` iken demo hesap oluşturmaz. Parola `.env`'den gelir, koda gömülmez | Seed kodu incelemesi |
| S19 | Kart verisi toplanması | Checkout formunda kart alanı yok. Yalnızca "başarılı/başarısız simülasyon" seçimi var ve ekranda açıkça "Demo ödeme" yazıyor | UI incelemesi |
| S20 | Girdi boyutu saldırıları | Zod ile maksimum uzunluk sınırları (arama sorgusu 200, AI mesajı 2000 karakter, sayfa boyutu en fazla 48 gibi). Görsel URL'leri izinli alan adı listesiyle sınırlanır | Birim testi |
| S21 | CSV dışa aktarmada veri sızıntısı | Kişisel veri (e-posta, telefon, adres) dışa aktarılmaz veya maskelenir. CSV formül enjeksiyonuna karşı `=`, `+`, `-`, `@` ile başlayan hücreler kaçışlanır | Birim testi (Faz 9) |

## 2. Rol yetki matrisi

| İşlem | Ziyaretçi | CUSTOMER | SELLER | ADMIN |
|---|---|---|---|---|
| Katalog görüntüleme/arama/karşılaştırma | ✓ | ✓ | ✓ | ✓ |
| Favori, sepet, sipariş, adres (kendi) | – | ✓ | ✓* | ✓* |
| Başkasının siparişini görme | – | – | – | ✓ (admin paneli) |
| Kendi tekliflerinin fiyat/stok güncellemesi | – | – | ✓ | ✓ |
| Başka satıcının teklifi | – | – | – | ✓ |
| Ürün/kategori/marka yönetimi | – | – | – | ✓ |
| Satıcı oluşturma, SELLER rolü atama | – | – | – | ✓ |
| ADMIN rolü atama | – | – | – | ✓ (son admin kendi rolünü düşüremez) |
| Raporlar, audit log, normalizasyon inceleme | – | – | – | ✓ |

\* MVP'de satıcı ve admin hesapları alışveriş yapabilir. Bu bir iş kuralı kararıdır ve gerekirse kapatılabilir.

## 3. Gizli bilgiler
- `.env` Git'e eklenmez. `.env.example` yalnızca placeholder içerir.
- `AUTH_SECRET` yerelde rastgele üretilir (README'de PowerShell ve bash komutları olacak).
- LLM anahtarı kullanıcı tarafından sağlanır ve hiçbir belgeye, loga veya terminal çıktısına yazılmaz.
- Anahtar yoksa uygulama açılır, AI özellikleri "yapılandırılmadı" durumunu gösterir.

## 4. Parola sıfırlama (yerel demo)
Gerçek e-posta altyapısı yok. Geliştirme ortamında sıfırlama bağlantısı sunucu konsoluna yazılır ve arayüzde "Demo modunda e-posta gönderilmez" uyarısı gösterilir. Üretimde e-posta sağlayıcısı yapılandırılmadan bu akış devre dışı kalır.
