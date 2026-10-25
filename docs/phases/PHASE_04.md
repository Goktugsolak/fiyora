# Faz 4 Raporu: Stok ve Fiyat Geçmişi

**Tarih:** 2026-10-25 · **Durum:** Tamamlandı

## Bağlam
Faz 4 kodunun büyük kısmı önceki bir çalışmada yazılmış ve "Initial Commit" içinde depoya girmişti, ancak faz raporu yoktu. Bu çalışmada mevcut kod plana ve proje kurallarına göre gözden geçirildi, eksikler kapatıldı ve her şey yeniden doğrulandı. Aşağıdaki "Tamamlanan işler" bölümü fazın tamamını, "Bu çalışmadaki değişiklikler" bölümü yalnızca bu çalışmada yapılanları anlatır.

## Tamamlanan işler

### Servisler
Yetki kontrolünü her servis kendisi yapıyor.
- **`inventoryService.applyStockChange(tx, change)`**: Tek bir koşullu `UPDATE inventory … WHERE quantity + delta >= 0 RETURNING` ile kontrol ve yazım aynı adımda yapılıyor (önce okuyup sonra yazma yok). Ardından `InventoryMovement` kaydı (`quantityAfter` dahil) yazılıyor. Çağıranın transaction'ında çalıştığı için Faz 6'daki checkout'ta `SALE` nedeniyle yeniden kullanılacak.
- **`adjustStock`**: Admin ya da teklifin sahibi satıcı yapabilir (satıcı bağlantısı veritabanından okunuyor). Kişinin seçebileceği nedenler: `RESTOCK`, `MANUAL_ADJUSTMENT`, `CORRECTION`, `RETURN`. `RESTOCK` ve `RETURN` yalnızca pozitif olabilir. `SALE` ve `INITIAL` arayüzden seçilemiyor. Her değişiklik audit'e yazılıyor.
- **`setLowStockThreshold`**, **`listLowStock`** (sütunlar arası karşılaştırma için parametreli `$queryRaw`), **`listRecentMovements`**.
- **`pricingService.changePrice`**: Fiyatı değiştirmenin tek yolu (ADR-008). Teklif satırı `SELECT … FOR UPDATE` ile kilitleniyor, `previousPrice` kilitli satırdan okunuyor, `PriceHistory(MANUAL)` ve audit aynı transaction'da yazılıyor. Aynı fiyat girilirse hiçbir şey yapılmıyor, geçmişe kayıt eklenmiyor. Fiyat `decimal.js` ile işleniyor, float kullanılmıyor.
- **`priceHistoryService`**:
  - `getProductPriceHistory`: Her varyant için, aktif tekliflerin gerçek kayıtlarından "en düşük teklif fiyatı" basamak serisi üretiyor (son 365 gün ve pencere öncesindeki son değer). Ara değer üretilmiyor. Yayında olmayan ürünlerin geçmişini yalnızca admin görebiliyor.
  - `productHasSeedPriceData`: Grafiğin "demo verisi" notu için.
  - `listRecentPriceChanges`: Sayfalı fiyat değişikliği akışı.
- **`sellerPanelService.listMyListings`**: Satıcı kimliği girdiden değil veritabanından alınıyor. Satıcı olmayan kullanıcı için `access.denied` audit kaydı yazılıp `ForbiddenError` fırlatılıyor.
- **Server Action'lar** (`src/server/actions/listing.ts`): Admin ve satıcı panelleri ortak kullanıyor. Yalnızca oturum, kimlik doğrulama, servis çağrısı ve hata eşlemesi yapıyorlar.

### Arayüz
- **`/admin/inventory`**: Düşük stoklu aktif teklifler (stok 0 ise kırmızı rozet) ve son 50 stok hareketi (kim, ne zaman, hangi nedenle, not). Her iki bölümün de boş durumu var.
- **`/admin/prices`**: Sayfalı fiyat değişikliği kaydı. Önceki ve yeni fiyat, % değişim rozeti, kaynak (İlk / Manuel / Demo) ve değiştiren kişi gösteriliyor.
- **`/seller`** (satıcı paneli): Kendi teklifleri, düşük stok rozeti, askıya alınmış satıcı uyarısı. Satıcı olmayanlara "yalnızca satıcı hesaplarına açık" mesajı gösteriliyor.
- **`ListingActions`**: Fiyat değiştirme ve stok güncelleme pencereleri (React Hook Form + Zod, alan hataları, toast). Admin stok ekranında, admin satıcı detayında ve satıcı panelinde kullanılıyor.
- **`PriceHistoryChart`** (Recharts, admin ürün detayında):
  - Varyant seçimi ve 30/90/180/365 gün aralığı.
  - En düşük, en yüksek, son fiyat ve % değişim kutucukları.
  - "Teklif yok", "veri yok" ve "yeterli veri yok" durumları.
  - Seed verisi varsa "demo verisi" notu.
  - Erişilebilirlik için grafiğin tablo görünümü.

### Demo verisi
Her teklif için `source = SEED` işaretli, son 180 güne yayılmış 0–5 tarihli fiyat değişikliği (`demoPriceHistory`, deterministik). Zincir tutarlılığı aşağıda doğrulandı.

## Bu çalışmadaki değişiklikler
| Sorun | Çözüm |
|---|---|
| `/admin/inventory` sayfası fiyatları `getDb()` ile doğrudan okuyordu (kural: sayfada Prisma yok) | Fiyat ve para birimi `listLowStock` sorgusuna eklendi (`price::text`, `numeric(12,2)` olduğu için hep 2 hane). Sayfadaki DB erişimi kaldırıldı, entegrasyon testi yeni alanları da kontrol ediyor |
| `price-history.ts` yorumu, "duraklatılan teklif geçmişten düşer" basitleştirmesinin `DATABASE_DESIGN.md`'de belgelendiğini söylüyordu ama belgede yoktu | Grafik sorgusunun algoritması ve basitleştirme `DATABASE_DESIGN.md` §4'e yazıldı |
| Grafikte rastgele boyut (`text-[11px]`) | `text-xs` token'ı |
| Faz 4 dosyaları Prettier'dan geçmiyordu | Yalnızca Faz 4 dosyaları biçimlendirildi (davranış değişikliği yok) |

Yeni migration yok. Mimari karar değişmediği için yeni ADR yok.

## Çalıştırılan komutlar ve sonuçları
| Komut | Sonuç |
|---|---|
| `npm run lint` | 0 hata |
| `npm run typecheck` | 0 hata |
| `npm test` | 8 dosya, **88/88 geçti** |
| `npm run test:integration` | 8 dosya, **69/69 geçti** |
| `npm run build` | Başarılı (22 rota) |
| `db:status` / `db:test:deploy` | Şema güncel, bekleyen migration yok |
| Seed fiyat geçmişi tutarlılık sorgusu (dev DB) | 1125 teklif, 3565 kayıt, kırık `previous→price` zinciri: **0**, son kayıt ≠ güncel fiyat: **0**, gelecek tarihli kayıt: **0** |
| `prettier --check .` | **Temiz değil:** Faz 5 alanındaki 9 dosya (`src/components/shop/*`, `src/app/(site)/page.tsx`, `src/server/services/catalog.ts`, `scripts/tmp-screens.mts`). Faz kapsamı dışında oldukları için dokunulmadı |

### Plandaki testlerin karşılığı
| Plandaki test | Nerede |
|---|---|
| Negatif stok reddi | `pricing-inventory.test.ts` › "never goes negative and records nothing on failure" |
| Paralel stok düşümü | › "10 concurrent −1 adjustments on stock 5: exactly 5 succeed, quantity ends at 0" |
| Fiyat geçmişine UPDATE/DELETE → DB hatası | `seller-listing.test.ts` › "price_history and inventory_movement are append-only" |
| Satıcı başka satıcının teklifini değiştiremez | › "validates input and enforces seller ownership" (fiyat), "sellers can adjust only their own stock" (stok), "lists only the signed-in seller's own offers" (panel) |
| Ek | Paralel 10 fiyat değişikliğinde kesintisiz `previous→price` zinciri. Aynı fiyatta kayıt eklenmemesi. Grafik serisinin yalnızca aktif tekliflerin gerçek kayıtlarından üretilmesi. Yayında olmayan ürün geçmişinin yalnızca admin'e açık olması |

### Tarayıcı doğrulaması (Playwright, `npm run start`, seed hesaplarıyla)
Faz 3'te "formlar tarayıcıda denenmedi" diye not düşülmüştü. Bu fazın formları gerçekten tıklanarak denendi.
| Senaryo | Sonuç |
|---|---|
| Satıcı: fiyatı `0` girmek | Alan hatası: "Fiyat sıfırdan büyük olmalıdır." |
| Satıcı: fiyatı `1234,50` yapmak | Toast "Fiyat güncellendi ve geçmişe kaydedildi.", satırda ₺1.234,50 |
| Satıcı: stoğun altına düşüren negatif değişim | Toast "Stok yetersiz: bu değişiklik stoğu sıfırın altına düşürür." |
| Satıcı: +5 stok girişi (notlu) | Toast "Yeni miktar: 10" |
| Admin `/admin/prices` | İlk satır: satıcının değişikliği, ₺139,99 → ₺1.234,50, +781,8%, Manuel, "Demo Satıcı" |
| Admin `/admin/inventory` | Hareket satırı: +5, 10, Stok girişi, not ve "Demo Satıcı" |
| Müşteri `/admin/inventory`, `/admin/prices` | "Bu sayfaya erişim yetkiniz yok" paneli, tablo yok |
| Müşteri `/seller` | "Bu sayfa yalnızca satıcı hesaplarına açıktır." |
| Satıcı paneli 390 px genişlikte | Yatay sayfa taşması yok (tablo kendi kapsayıcısında kayıyor) |
| Tarayıcı konsolu / sunucu logu | Hata veya uyarı yok |

Notlar:
- Test sırasında art arda girişler oran sınırına takıldı (HTTP 429). Faz 2'deki sınır beklendiği gibi çalışıyor. 60 saniye sonra tekrar denendi.
- Doğrulama dev veritabanına gerçek kayıt yazdı. Demo satıcının bir teklifinde iki `MANUAL` fiyat kaydı oluştu (139,99 → 1234,50 → 139,99, fiyat geri alındı) ve bir `RESTOCK +5` hareketi oluştu. Bu tablolar append-only olduğu için kayıtlar silinmedi. Seed tekrar çalıştırılınca var olan tekliflere dokunulmaz.
- Doğrulama scriptleri geçiciydi ve silindi.

## Kabul kriterleri
- [x] Stok yalnızca koşullu UPDATE ile ve transaction içinde değişiyor, her değişiklik `InventoryMovement` kaydı oluşturuyor.
- [x] Fiyat yalnızca `changePrice` ile değişiyor, `PriceHistory` append-only (DB trigger, testli).
- [x] Negatif stok ve paralel düşüm testli.
- [x] Satıcı yalnızca kendi tekliflerini görüp değiştirebiliyor (servis seviyesinde, testli).
- [x] `/admin/inventory`, `/admin/prices`, `/seller` ve fiyat grafiği çalışıyor. Loading, empty ve error durumları mevcut.

## Doğrulanmayanlar ve bilinen eksikler
- **Grafik görsel olarak bu çalışmada incelenmedi.** Grafik bileşeni build'den ve birim testlerinden geçti (`price-series.test.ts`). Önceki çalışmadan kalan `scripts/tmp-screens.mts` grafik ekran görüntüsü için yazılmış, ancak bu çalışmada çalıştırılmadı.
- Grafik, ürün sayfasında yalnızca admin tarafında var. Müşteri ürün sayfası (`/products/[slug]`) Faz 5'te.
- Duraklatılan teklif geçmiş seriden de düşüyor (belgelenmiş basitleştirme, `DATABASE_DESIGN.md` §4).
- `prisma/seed/catalog.ts` içindeki `demoPriceHistory` / `shelfPrice` demo fiyatı üretirken `Number` aritmetiği kullanıyor. Yalnızca seed verisi üretimi, para hesabı değil. Yine de para kuralına tam uymuyor ve çalışan kodu bozmamak için değiştirilmedi.
- **Faz 5 alanında önceden yazılmış kod var:** `src/components/shop/*` ve ana sayfa katalog görünümü (`/`). Bu fazda gözden geçirilmedi. Gözlemler (Faz 5'te ele alınacak):
  - 390 px genişlikte ana sayfa başlığındaki nav yatay taşma yapıyor (sayfa genişliği 513 px).
  - Sıralama seçeneklerinde `popular` ve `rating` var. Veri modelinde bunları besleyen alan olup olmadığı kontrol edilmeli.
  - 9 dosya Prettier'dan geçmiyor.
- `scripts/tmp-debug.mts`, `tmp-screens.mts` ve `tmp-verify-history.mts` önceki çalışmadan kalma geçici scriptler. Depoda duruyorlar, silinmeleri ya da `scripts/` altında kalıcı hale getirilmeleri için karar gerekiyor.

## Faz 5'in ön koşulları
- `getProductPriceHistory` herkese açık ürün sayfasında doğrudan kullanılabilir (yayındaki ürünler için oturum gerektirmiyor).
- Gerçek 404 için ürün varlığı Suspense'ten önce kontrol edilmeli (ADR-019 sınırlaması).
- Ana sayfadaki mevcut katalog görünümü, Faz 5 kapsamına göre gözden geçirilmeli (yukarıdaki gözlemler).
