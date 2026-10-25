# Faz 6 Raporu: Sepet, Checkout, Sipariş

**Tarih:** 2026-10-25 · **Durum:** Tamamlandı

## Başlangıç durumu

Bir önceki çalışmada şema, migration, servisler (`cartService`, `checkoutService`, `orderService`) ve entegrasyon testleri yazılmış ama commit'lenmemişti. Arayüz yoktu. Bu çalışmada mevcut servis kodu gözden geçirildi (yeniden yazılmadı), testler çalıştırıldı ve arayüz, server action'lar ve belgeler tamamlandı.

## Tamamlanan işler

### Veritabanı (migration `20261025090000_cart_orders_payments`)

- `cart` (kullanıcı başına bir tane), `cart_item` (`(cart_id, listing_id)` unique, adet 1–99 CHECK). Sepette fiyat **tutulmuyor**.
- `customer_order`: `(user_id, idempotency_key)` unique, toplam CHECK'leri (`total = subtotal + shipping_total`, negatif değil), ödenmiş durumda `paid_at` zorunlu, adres snapshot'ı (JSONB).
- `order_item`: ürün/varyant/marka/satıcı adı, SKU, birim fiyat snapshot'ı. `line_total = unit_price × quantity` CHECK.
- `payment`: append-only (`forbid_row_mutation()` trigger'ı), `provider = 'SIMULATED'` CHECK, başarısız ödemede `failure_reason` zorunlu.
- `inventory_movement.order_id` + `ORDER_CANCELLED` nedeni. Sipariş numarası için `order_number_seq`.
- `prisma migrate diff` çıktısı Faz 5'in elle yazılmış arama indekslerini silmeye çalışıyordu. O satırlar migration'dan çıkarıldı (dosyanın başında not var).

### Servisler

- **`cartService`:** Ekleme (aynı teklif birleşir, 99'da sınırlanır, en fazla 50 satır), adet güncelleme, çıkarma, sepet görünümü (güncel fiyat, satır sorunları: `UNAVAILABLE` / `OUT_OF_STOCK` / `INSUFFICIENT_STOCK`), başlık için adet sayısı. Her sorguda `cart.userId = actor.userId`.
- **`checkoutService.checkout`** (ADR-007): Tek transaction. Teklif satırları `FOR SHARE` ile kilitleniyor (eşzamanlı `changePrice` bekliyor), fiyatlar transaction içinde okunuyor, toplam `Decimal` ile hesaplanıyor. Başarılı simülasyonda her kalem için koşullu stok düşümü + `SALE` hareketi (siparişe bağlı), ödeme kaydı, sepet boşaltma. Başarısız simülasyonda sipariş `PAYMENT_FAILED` + `Payment(FAILED)` olarak saklanıyor, stok ve sepet değişmiyor. Aynı idempotency anahtarı mevcut siparişi döndürüyor; eşzamanlı aynı anahtarlı istekler unique ihlali ya da boş sepet olarak yakalanıp kazanan sipariş döndürülüyor.
- **`orderService`:** Müşteri listesi/detayı (`userId` WHERE'de, başkasının siparişi 404). Admin listesi (durum ve sipariş no filtresi, sayfalama), admin detayı, durum değişikliği (`FOR UPDATE`, geçiş tablosu, iptalde stok iadesi, audit kaydı).

### Arayüz

- **Ürün sayfası:** Teklif tablosuna "Sepete ekle" sütunu. Stok yoksa pasif düğme, oturum yoksa `/login?next=<ürün>?v=<sku>` bağlantısı.
- **Başlık:** Sepet bağlantısı ve adet rozeti (ekran okuyucu etiketi "Sepet, N ürün"). Kullanıcı menüsüne "Siparişlerim" eklendi.
- **`/cart`:** Satırlar (görsel, satıcı, birim fiyat, adet artır/azalt, çıkar), satır sorunları, özet (ara toplam, "Kargo: Demo: hesaplanmıyor", toplam). Sorunlu satır varsa "Siparişi tamamla" pasif. Boş durum ve iskelet yükleme.
- **`/checkout`:** Adres seçimi (varsayılan önceden seçili, adres yoksa "Adres ekle" boş durumu), **"Demo / simüle edilmiş ödeme"** rozeti ve açıklaması, başarılı/başarısız simülasyon seçimi. **Kart alanı yok.** Form yalnızca `addressId`, `simulatedOutcome` ve `idempotencyKey` gönderiyor. Anahtar çift tıklamada aynı kalıyor, tamamlanan denemeden sonra yenileniyor.
- **`/orders`, `/orders/[id]`:** Liste (no, tarih, kalem sayısı, durum, toplam). Detay: kalemler (snapshot), ödeme kayıtları, toplamlar, teslimat adresi snapshot'ı, başarısız ödemede açıklama. Başkasının ya da olmayan sipariş → 404 arayüzü.
- **`/admin/orders`, `/admin/orders/[id]`:** GET filtre formu (sipariş no, durum), sayfalama, detayda müşteri bilgisi ve yalnızca izin verilen geçişleri sunan durum formu (iptalde "stoğa geri eklenir" uyarısı). Kenar çubuğundaki "Faz 6" etiketi kaldırıldı.
- `proxy.ts` eşleşmesine `/cart` ve `/checkout` eklendi. Admin istemci mesajlarına `orderStatuses` eklendi (canlı testte eksikliği bulundu).

### Belgeler

- ADR-021: durum makinesi, sipariş numarası, kargo, append-only ödeme, ADR-010'dan sapma (girişten sonra sepete ekleme otomatik yapılmıyor).

## Çalıştırılan komutlar ve sonuçları

| Komut                      | Sonuç                                                         |
| -------------------------- | ------------------------------------------------------------- |
| `npm run lint`             | 0 hata, 0 uyarı                                               |
| `npm run typecheck`        | 0 hata                                                        |
| `npm test`                 | 10 dosya, **120/120 geçti** (yeni: `order.test.ts`, 7 test)   |
| `npm run test:integration` | 10 dosya, **100/100 geçti** (yeni: `checkout.test.ts`, 12 test) |
| `prettier --check .`       | Temiz                                                         |
| `npm run build`            | Başarılı (33 rota)                                            |
| `db:status` (dev) / test DB | Migration ikisinde de uygulanmış                             |

İlk lint çalıştırmasında bir uyarı çıktı: React Compiler, React Hook Form'un `watch()` fonksiyonunu kullanan bileşeni atlıyordu. Seçili kartın vurgusu CSS `has-checked:` ile yapıldı, `watch()` kaldırıldı.

### Plandaki testlerin karşılığı

| Plandaki test                              | Nerede (`tests/integration/checkout.test.ts`)                                                       |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| Sunucu tarafı toplam hesabı                | 2 × 100,10 + 250,25 = 450,45. İstemciden gelen `total`/`price` yok sayılıyor (birimde de: şema bunları siliyor) |
| Pasif teklifin reddi                       | Sepete eklemede 404, sepette `UNAVAILABLE`, checkout'ta `ConflictError`                             |
| Stok yetersizliği                          | Sipariş, ödeme yok; stok ve sepet aynı                                                              |
| Başarısız ödemede stoğun değişmemesi       | `PAYMENT_FAILED`, stok hareketi 0, sepet korunuyor; yeni anahtarla tekrar deneme başarılı           |
| İdempotency                                | Aynı anahtar ardışık → aynı sipariş (`reused: true`); 5 eşzamanlı istek → tek sipariş, tek stok düşümü |
| Paralel son stok                           | 4 alıcı, 1 adet: 1 başarılı, 3 `InsufficientStockError`, stok 0                                     |
| Snapshot'ın fiyat değişiminden etkilenmemesi | `changePrice` + ürün adı değişikliği sonrası sipariş satırı aynı                                  |
| Başkasının siparişinin 404 dönmesi         | `getMyOrder` → `NotFoundError`, listeler kullanıcıya özel                                           |
| Ek                                         | Admin durum akışı, geçersiz geçişin reddi, iptalde stok iadesi + hareket kaydı, admin olmayanın reddi, ödeme kaydına UPDATE'in DB hatası, toplamın DB CHECK'i |

### Tarayıcı doğrulaması (Playwright, `next start`, dev veritabanı)

| Senaryo                                         | Sonuç                                                         |
| ----------------------------------------------- | ------------------------------------------------------------- |
| Oturumsuz ürün sayfası                          | "Sepete ekle" → `/login?next=/products/…?v=…`                 |
| Oturumsuz `/cart`                               | `/login`'e yönlendirme                                         |
| Müşteri: sepete ekle                            | Bildirim "Sepete eklendi.", başlık "Sepet, 1 ürün"             |
| Sepette adet artırma                            | 2 adet, ara toplam ₺179,80                                     |
| Adres yokken checkout                           | "Adres ekle" boş durumu; adres eklendikten sonra form          |
| Checkout ekranı                                 | "Demo / simüle edilmiş ödeme" rozeti var, kart alanı 0         |
| Başarısız simülasyon                            | Sipariş sayfası "Ödeme başarısız", sepet korunuyor             |
| Başarılı simülasyon                             | "Ödendi", başlık "Sepet, boş", sepet boş durumu, siparişler listesinde |
| Müşteri `/admin/orders`                         | Erişim reddedildi ekranı                                       |
| Olmayan sipariş kimliği                         | 404 arayüzü                                                    |
| Admin: sipariş no ile arama → detay             | 1 sonuç; `PREPARING` → `CANCELLED`, iptal uyarısı gösterildi, sonra "son durum" |
| Admin `/admin/inventory`                        | "Sipariş iptali" hareketi listede                              |
| Müşteri sipariş detayı (iptalden sonra)         | "İptal edildi"                                                 |
| 390 px: `/cart`, `/checkout`, `/orders/[id]`    | Yatay taşma 0 px                                               |
| Tarayıcı konsolu                                | Hata yok (son çalıştırmada)                                    |

Canlı testte bulunup düzeltilen: admin durum formu `MISSING_MESSAGE: orderStatuses` veriyordu, çünkü admin layout istemciye yalnızca listedeki namespace'leri gönderiyor. `orderStatuses` listeye eklendi.

## Kabul kriterleri

- [x] Fiyat ve toplam yalnızca sunucuda, veritabanından hesaplanıyor; istemciden fiyat alınmıyor.
- [x] Stok düşümü koşullu UPDATE ile, transaction içinde; her değişiklik siparişe bağlı bir `InventoryMovement`.
- [x] İdempotency anahtarı zorunlu ve DB unique kısıtıyla korunuyor.
- [x] Başarısız ödeme stoğu ve sepeti değiştirmiyor.
- [x] Sipariş satırları snapshot; sonraki fiyat/ad değişiklikleri geçmiş siparişi etkilemiyor.
- [x] Başkasının siparişi 404.
- [x] Ödeme ekranı demo olduğunu açıkça gösteriyor, kart alanı yok.
- [x] Loading, empty ve error durumları mevcut. Mobilde taşma yok.

## Bilinen eksikler ve sınırlamalar

- **Kargo ücreti hesaplanmıyor** (0,00, ADR-021).
- **Girişten sonra sepete ekleme otomatik değil** (ADR-021, ADR-010 sapması).
- **Kargodaki sipariş iptal edilemez**, iade akışı yok.
- **Satıcı paneli siparişleri göstermiyor.** Satıcı stoğun düştüğünü stok hareketlerinde görüyor. Satıcıya özel sipariş listesi plan kapsamında değildi.
- **Dev veritabanında doğrulama verisi:** Tarayıcı testleri demo müşteri hesabıyla 6 sipariş (ikisi iptal edilmiş), 3 adres ve ilgili stok hareketleri oluşturdu. Doğrulama betiğinin ilk sürümleri bekleme hatası yüzünden her çalıştırmada yeni adres ekledi.
