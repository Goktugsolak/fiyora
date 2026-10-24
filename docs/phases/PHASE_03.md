# Faz 3 Raporu: Ürün Kataloğu ve Admin Yönetimi

**Tarih:** 2026-10-24 · **Durum:** Tamamlandı

## Tamamlanan işler

### Veri modeli
- Product, ProductVariant, ProductImage, Attribute, CategoryAttribute ve ProductAttributeValue modelleri eklendi.
- Seller, SellerListing, Inventory, InventoryMovement ve PriceHistory modelleri eklendi. Fiyat geçmişi ve stok hareketi tabloları planda Faz 4'teydi, öne çekilme gerekçesi ADR-017'de.
- `User.sellerId` eklendi ve `role = SELLER ⇔ seller_id dolu` CHECK kısıtı kondu (ADR-018).
- Elle eklenen kısıtlar:
  - slug biçimi (4 tablo)
  - ürün başına tek varsayılan varyant (kısmi unique indeks)
  - özellik satırında tam olarak bir değer (`num_nonnulls = 1`)
  - fiyat > 0 ve para birimi biçimi
  - stok ≥ 0, eşik ≥ 0, hareket delta ≠ 0 ve `quantity_after` ≥ 0
  - `price_history` ile `inventory_movement` için append-only trigger'lar

### Servisler
Hepsi servis katmanında yetkilendirme yapıyor.
- `requireAdmin` koruması: admin olmayan denemeleri `access.denied` olarak audit'e yazıp `ForbiddenError` fırlatıyor. `changeUserRole` de bu korumaya geçirildi.
- `category`: oluşturma, güncelleme, silme. Döngüsel üst kategori engelleniyor. Ürünü veya alt kategorisi olan kategori silinemiyor.
- `brand`: oluşturma, güncelleme.
- `product`:
  - Ürün, varsayılan varyantıyla birlikte tek transaction'da oluşturuluyor.
  - Varyantlarda varsayılan bayrağı başka varyanta taşınabiliyor. Yayındaki ürünün son aktif varyantı pasife alınamıyor.
  - Özellik değerleri kategori tanımına göre tiplendiriliyor. Kategoride tanımlı olmayan özellik reddediliyor, zorunlu özellik boşaltılamıyor. Kategori değişince geçersiz değerler temizleniyor.
  - Görsel ekleme ve kaldırma (ürün başına en fazla 8).
- `listProductsAdmin`: doğrulanmış sorgu parametreleriyle filtre (kategori, marka, durum), büyük/küçük harfe duyarsız arama (ad, slug, SKU), 4 sıralama seçeneği ve sayfalama. Geçersiz parametreler güvenli varsayılanlara düşüyor.
- `seller`: oluşturma ve güncelleme. Satıcı üyeliği: mevcut bir hesap e-postayla bağlanıyor, rol ve bağlantı tek yazımda değişiyor, oturumlar iptal ediliyor, audit kaydı yazılıyor.
- `listing`:
  - Yetki: ADMIN ya da o satıcının SELLER'ı. Satıcı bağlantısı her seferinde veritabanından okunuyor.
  - Teklif, envanter, `PriceHistory(INITIAL)` ve stok > 0 ise `InventoryMovement(INITIAL)` tek transaction'da yazılıyor.
  - Fiyat metin olarak alınıp `decimal.js` ile işleniyor, float kullanılmıyor.
  - Askıdaki satıcı ve pasif varyant için teklif oluşturulamıyor.
- `admin-overview`: gerçek veritabanı sayıları.
- Saf fonksiyonlar: Türkçe karakterleri doğru dönüştüren `slugify`, `toTypedAttributeValue`. Sayısal özelliklerde birim içeren girdiler ("16GB") tahminle dönüştürülmeden reddediliyor. Bu tür dönüşüm Faz 7'deki normalizasyon motorunun işi.

### Admin arayüzü
- **Düzen:** Koyu kenar çubuklu ayrı bir admin düzeni, müşteri arayüzüyle aynı tasarım token'larını kullanıyor. Henüz yapılmamış ekranlar menüde "Faz N" etiketiyle pasif gösteriliyor, ölü bağlantı yok.
- **Ekranlar:** `/admin` (sayılar), `/admin/categories`, `/admin/brands`, `/admin/products` (JS gerektirmeyen GET filtre formu ve sayfalama), `/admin/products/new`, `/admin/products/[id]` (temel bilgi, varyantlar, kategoriye göre üretilen özellik formu, görseller, teklifler), `/admin/sellers`, `/admin/sellers/[id]` (bilgi, kullanıcı bağlama, teklifler, yeni teklif, durum değiştirme).
- **Görseller:** Placeholder SVG'ler (`public/placeholders/`) her yerde "Temsilî" etiketiyle gösteriliyor.
- **Ortak bileşenler:** `NativeSelect`, `Textarea`, `useServerAction` (alan hatalarını forma eşleme, toast, yenileme), durum rozetleri, sayfalama.
- **Sayfa düzeni:** Her admin sayfası kendi `<Suspense>` sınırını ve admin kontrolünü taşıyor (ADR-019).

### Demo verisi
- Deterministik, sabit tohumlu ve tekrar çalıştırılabilir seed.
- İçerik: 4 kategori, 6 kurgusal marka, 11 özellik, 5 kurgusal satıcı, 32 ürün, 72 varyant, 423 özellik değeri, 138 teklif.
- Fiyat geçmişi kayıtları `source = SEED` ile işaretli.
- Demo satıcı hesabı ilk satıcıya bağlı.

## Canlı testte bulunan ve düzeltilen sorunlar
| Sorun | Neden | Çözüm |
|---|---|---|
| Build: `usePathname()` Suspense dışında | Cache Components'ta URL istek verisi sayılıyor | Kenar çubuğu, statik yedek + Suspense içinde aktif sürüm olarak ayrıldı |
| Her admin sayfasında "uncached data outside of `<Suspense>`" | İstemci gezintisi yalnızca paylaşılan layout'un altını render ediyor. Layout'taki ve `loading.tsx`'teki sınır kapsam dışında kalıyordu | Her sayfa kendi Suspense sınırına geçirildi (ADR-019). `loading.tsx` kaldırıldı |
| Müşteri `/admin/*` açınca logda `ForbiddenError` ve çift audit kaydı | Layout ve sayfa paralel render ediliyor, layout'taki gate sayfanın çalışmasını durdurmuyordu | Admin kontrolü sayfa içine taşındı (`getAdminViewer`). Reddedilen istek başına tek audit, servis çağrısı yok |
| Olmayan ürün ID'si 200 + genel "Sayfa bulunamadı" | Akış başladıktan sonra `notFound()` durum kodunu değiştiremiyor | Sayfa içinde açık "Ürün bulunamadı" durumu gösteriliyor. HTTP 200 sınırlaması belgelendi |
| Seed'de ürün adlarında marka tekrarı ("Lumio Lumio …") | Ad birleştirme tutarsızdı | `productName()` yardımcısı |
| Koda gömülü Türkçe metinler ("Sayfalama", "Ürün", "Temsilî görsel") | i18n kuralı ihlali | Mesaj dosyasına taşındı, `placeholderLabel` zorunlu prop yapıldı |

## Yeni migration
- `20261024174034_catalog_sellers_listings`: katalog, satıcı, teklif, stok ve fiyat geçmişi tabloları ile yukarıdaki kısıtlar ve trigger'lar.
- **Veri adımı (açıkça belirtiyorum):** Satıcı bağlantısı olmayan mevcut SELLER kullanıcılar CUSTOMER'a çevrildi, aksi halde CHECK kısıtı eklenemezdi. Bu yalnızca geliştirme veritabanındaki demo satıcı hesabını etkiledi. Seed hesabı satıcıya bağlayıp rolünü geri verdi.
- Drift: **No difference detected**.

## Çalıştırılan komutlar ve sonuçları
| Komut | Sonuç |
|---|---|
| `db:deploy` / `db:test:deploy` | Uygulandı |
| `db:seed` (2 kez) | 1. çalıştırma: 138 teklif. 2. çalıştırma: 0 yeni teklif (tekrar çalıştırılabilir) |
| Seed tutarlılık sorguları | Teklif başına tam bir fiyat kaydı (138/138). Stok = hareket toplamı (0 uyumsuzluk). Bağlantısız SELLER: 0. Varsayılan varyantı olmayan ürün: 0. Fiyat ≤ 0: 0 |
| `npm run lint` | 0 hata |
| `npm run typecheck` | 0 hata |
| `npm test` | 6 dosya, **77/77 geçti** |
| `npm run test:integration` | 7 dosya, **57/57 geçti** |
| `format:check` | Temiz |
| `npm run build` | Başarılı (19 rota) |

İlk entegrasyon çalıştırmasında 1 test başarısız oldu. Hata testteydi: tr-TR sıralamasında "Ü"nün "L"den sonra geldiğini hesaba katmadan sayfalama beklentisini yanlış yazmıştım. Beklenti düzeltildi, test artık Türkçe sıralamayı da sabitliyor.

### Canlı HTTP doğrulaması (`npm run dev` + curl, admin/müşteri/satıcı oturumlarıyla)
| Senaryo | Sonuç |
|---|---|
| Admin: `/admin` ve 7 admin ekranı | 200, gerçek veri (32 ürün, kategoriler, markalar, satıcılar) |
| Admin: `?q=lumio&sort=name_asc` | "Sayfa 1 / 1 · 7 kayıt" |
| Admin: `?page=2&pageSize=10` | "Sayfa 2 / 4 · 32 kayıt" |
| Admin: ürün detayı | Varyantlar, özellikler, 6 satıcı teklifi ve TRY fiyatları |
| Admin: satıcı detayı | Bağlı demo satıcı, teklifler, düşük stok rozeti |
| Müşteri: `/admin/brands` | Render edilmiş "erişim yok" paneli, sıfır marka verisi, **tek** `access.denied` kaydı |
| Satıcı: admin ürün detayı | Ürün verisi gönderilmiyor |
| Düzeltmelerden sonra sunucu logu | Hata/uyarı yok |

## Kabul kriterleri
- [x] Admin ürün oluşturup güncelleyebiliyor (servis ve entegrasyon testleri, canlı ekranlar).
- [x] Admin satıcı oluşturabiliyor ve kullanıcıyı satıcıya bağlayabiliyor.
- [x] Ürün ve satıcı teklifi birbirinden ayrı: ürün tablosunda fiyat/stok yok. İki satıcı aynı varyanta farklı fiyatla teklif verebiliyor, testli.
- [x] Katalog sorguları doğrulanıyor: Zod şeması, geçersiz parametrede güvenli varsayılan, yalnızca Prisma sorguları.
- [x] Boş ve hata durumları ele alınıyor (EmptyState, "bulunamadı", erişim yok, form alan hataları).

## Doğrulanmayanlar ve bilinen eksikler
- **Formlar tarayıcıda denenmedi.** Admin formları (oluşturma ve düzenleme pencereleri, özellik formu, teklif oluşturma) tip kontrolünden ve build'den geçti. Arkalarındaki servisler entegrasyon testleriyle doğrulandı. Ancak form gönderimi, toast ve yenileme bir tarayıcıda tıklanarak denenmedi. Bu en büyük doğrulanmamış alan, Faz 10'daki Playwright E2E testlerinde ele alınacak. İsterseniz daha önce tarayıcıyla manuel kontrol yapabilirim.
- Responsive (mobil/tablet) görünüm görsel olarak kontrol edilmedi.
- "Bulunamadı" durumları akış nedeniyle HTTP 200 dönüyor (ADR-019).
- Kategori özellik tanımları (Attribute/CategoryAttribute) için admin arayüzü yok, seed ile yönetiliyor. Arayüzü normalizasyon sözlüğüyle birlikte Faz 7'de gelecek.
- Fiyat ve stok değiştirme, satıcı paneli, `/admin/inventory` ve `/admin/prices` ekranları Faz 4'te.
- Görsel yükleme yok. Yalnızca URL (https veya `/placeholders/`) giriliyor, bu bilinçli bir MVP kararı.

## Faz 4'ün ön koşulları
- Tablolar ve trigger'lar hazır. Gerekenler: `pricingService.changePrice` (teklif satırını `FOR UPDATE` ile kilitleyip `previousPrice` yazan), `inventoryService.adjust` (koşullu UPDATE ve hareket kaydı), eş zamanlılık testleri ve seed'e tarihli fiyat serisi (`source = SEED`, grafik için).
