# Test Stratejisi

## Katmanlar

| Katman          | Araç                        | Konum                | Veritabanı                          | Komut                        |
| --------------- | --------------------------- | -------------------- | ----------------------------------- | ---------------------------- |
| Birim           | Vitest                      | `tests/unit`         | Yok                                 | `npm test`                   |
| Entegrasyon     | Vitest                      | `tests/integration`  | `smartmarket_test` (her testte boşaltılır) | `npm run test:integration`   |
| Uçtan uca (E2E) | Playwright + axe-core       | `tests/e2e`          | `smartmarket_test` (çalıştırmada sıfırlanır ve seed'lenir) | `npm run test:e2e`           |
| Değerlendirme   | tsx betiği                  | `scripts/eval-normalization.ts` | Yok                     | `npm run eval:normalization` |
| Build taraması  | Node betiği                 | `scripts/check-build-secrets.mjs` | Yok (build çıktısı)    | `npm run check:secrets`      |

Son çalıştırma sonuçları: `docs/phases/PHASE_10.md`.

## Veritabanı koruması

Entegrasyon ve E2E testleri **geliştirme veritabanına dokunmaz**:

- `scripts/with-test-db.mjs` ve `scripts/e2e-server.mjs`, `DATABASE_URL` değerini `TEST_DATABASE_URL` ile değiştirir. İkisi aynıysa çalışmayı reddeder.
- `tests/support/test-db.ts` (entegrasyon) ve `tests/e2e/support/db.ts` (E2E), adı `_test` ile bitmeyen bir veritabanında hata verir.
- E2E sunucusu başlamadan önce test veritabanındaki bütün tabloları boşaltır (`_prisma_migrations` hariç) ve demo seed'ini çalıştırır. Her çalıştırma aynı başlangıç verisiyle başlar.

Ön koşul: `npm run db:test:deploy` (migration'lar) ve `.env` içinde üç demo hesabın parolası.

## Birim testleri (`tests/unit`)

Para aritmetiği (`Decimal`), doğrulayıcılar (Zod), yetki kuralları, güvenli yönlendirme, normalizasyon (metin, birim, değer, güven puanı), arama sorgu ayrıştırıcı, fiyat serisi, sipariş durum geçişleri, AI çıktı doğrulama ve `callAI` (zaman aşımı, yeniden deneme), CSV kaçışlama ve formül enjeksiyonu, rapor tarih aralığı, giriş hata eşlemesi, ortam değişkeni doğrulama.

## Entegrasyon testleri (`tests/integration`)

Gerçek PostgreSQL üzerinde servis katmanı: kayıt/giriş (Better Auth, origin kontrolü, engelli hesap, oran sınırı), rol değişikliği ve son admin koruması, katalog yönetimi, satıcı teklifleri ve sahiplik, fiyat geçmişi ve stok hareketleri (eş zamanlı düşüm), arama, sepet ve checkout (idempotency, paralel checkout'ta stok yarışı, toplamların sunucuda hesaplanması), adresler (IDOR), normalizasyon kuyruğu, asistan (sahte AI sağlayıcısı), raporlar, kullanıcı engelleme ve denetim kayıtları.

## E2E testleri (`tests/e2e`)

`playwright.config.ts`: üretim derlemesi (`next start`, port `E2E_PORT`, varsayılan 3100), Chromium, tek worker. Testler aynı seed'lenmiş veritabanını paylaşır. Her senaryo farklı bir teklif seçerek diğerlerinin stoğunu etkilemez.

**Oturumlar:** `auth.setup.ts` her demo rolüyle bir kez giriş yapar ve oturumu `tests/e2e/.auth/` altına kaydeder (Git'e girmez). Better Auth dakikada 5 giriş denemesine izin verir; senaryolar bu oturumları yeniden kullanır.

| Dosya                     | Senaryo (gereksinim belgesi §19)                                                                 | Doğrulananlar                                                                                                                       |
| ------------------------- | ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `shopping.spec.ts`        | **Ana senaryo:** kayıt → arama → ürün detayı → sepete ekleme → checkout → başarılı demo ödeme → sipariş detayı | Yeni hesabın rolü CUSTOMER. Adres yokken checkout adres istiyor. "Demo / simüle edilmiş ödeme" etiketi var, kart alanı yok. İstek gövdesinde fiyat/toplam yok. Sipariş PAID, toplam kalemlerin toplamına eşit, SALE stok hareketi var, sepet boşaldı |
| `payment-failure.spec.ts` | Başarısız ödeme                                                                             | Sipariş PAYMENT_FAILED, ödeme FAILED. Stok değişmedi, stok hareketi yok, ürün sepette kaldı                                          |
| `stock.spec.ts`           | Stok yetersizliği                                                                           | Stoktan fazla adet: sepette uyarı, checkout düğmesi devre dışı, checkout sayfası engelli. Checkout açıkken stok biterse sunucu reddediyor, sipariş oluşmuyor, stok eksiye düşmüyor |
| `invalid-input.spec.ts`   | Geçersiz fiyat veya miktar                                                                  | Satıcı panelinde `-5`, `abc`, `0` istemcide reddediliyor. İstemciyi atlayıp değiştirilen istek (`-5`) sunucuda reddediliyor. Sepette `-5`, `0`, `1.5`, `100000`, `"abc"` miktarları sunucuda reddediliyor. Checkout isteğine eklenen `unitPrice`/`total` yok sayılıyor, toplam sunucudaki fiyat |
| `order-access.spec.ts`    | Başka kullanıcının siparişine erişim                                                        | Başka bir hesap 404 görüyor, sipariş numarası listesinde yok. Oturumsuz ziyaretçi girişe yönlendiriliyor                             |
| `admin-access.spec.ts`    | Admin olmayan kullanıcının admin sayfasına erişimi                                          | Müşteri ve satıcı 6 admin sayfasında erişim reddi görüyor, tablo render edilmiyor, CSV uç noktası 403. Oturumsuz ziyaretçi girişe yönlendiriliyor. Yönetici erişebiliyor |
| `accessibility.spec.ts`   | Erişilebilirlik                                                                             | 17 sayfada axe-core WCAG 2.1 A/AA (renk kontrastı dahil) ihlali yok, konsol hatası (CSP ihlali dahil) yok. Klavye: "İçeriğe geç" ilk odak, arama ve giriş formu yalnızca klavyeyle kullanılabiliyor, hata `role="alert"` ile duyuruluyor, odak görünür |

İstemci doğrulamasını atlayan senaryolar Server Action isteğinin gövdesini Playwright `route` ile değiştirir. Yardımcı, değişikliğin gerçekten uygulandığını da doğrular.

Test verisi gerçek kullanıcı veya ödeme bilgisi içermez (`.test` alan adı, simüle ödeme).

### Hata ayıklama

```powershell
npx playwright show-report          # son çalıştırmanın HTML raporu
npx playwright test stock --headed  # tek dosyayı görünür tarayıcıyla çalıştır
npx playwright show-trace test-results\<klasör>\trace.zip
```

Başarısız testlerde ekran görüntüsü ve trace `test-results/` altına yazılır (Git'e girmez).

## Normalizasyon değerlendirmesi

`tests/fixtures/normalization-dataset.json` içindeki 150 örnek (kabul, inceleme ve ret beklenen durumlar). Hedef: %95 başarı ve sıfır "sessiz yanlış dönüşüm" (yanlış olduğu hâlde otomatik kabul edilen değer).

## Kapsam dışı / bilinen sınırlar

- E2E yalnızca Chromium'da çalışıyor (Firefox/WebKit projeleri eklenmedi).
- axe-core yalnızca açık temada çalıştırıldı.
- Gerçek LLM sağlayıcısıyla test yok (adaptör yazılmadı). AI akışları sahte sağlayıcıyla test ediliyor.
- Yük ve performans testi yapılmadı.
