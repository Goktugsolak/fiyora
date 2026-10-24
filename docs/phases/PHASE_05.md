# Faz 5 Raporu: Müşteri Deneyimi ve Arama

**Tarih:** 2026-10-25 · **Durum:** Tamamlandı

## Başlangıç durumu
Depoda daha önceki bir çalışmada yazılmış bir mağaza arayüzü vardı (ana sayfa katalog görünümü, hero, karşılama penceresi, hızlı bakış). İncelemede şu sorunlar bulundu, bu yüzden veri katmanı ve bu bileşenler yeniden yazıldı:
- **Uydurma veri:** ürün kimliğinden üretilen "4,5–5,0 yıldız / 18–189 yorum", satıcılar arası fiyat farkından türetilen "%X tasarruf" ve "indirim", gerçekte var olmayan bir kupon kodu (`SMARTAI100`), "ücretsiz kargo / hızlı teslimat" iddiaları, veri yokken gösterilen sabit "138+" sayacı. Arayüz metninde gerçek şirket adlarına atıf vardı.
- **Kural ihlalleri:** `Number` ile para aritmetiği, bileşenlerde sabit Türkçe metin.
- **Arama:** Tüm ürünler bütün teklifleriyle belleğe yüklenip `toLowerCase().includes()` ile filtreleniyordu. FTS, Türkçe normalizasyon ve Zod doğrulaması yoktu. Arama çubuğu `/search`'e değil ana sayfaya gidiyordu.
- **Mobil:** Başlık 390 px'de yatay taşıyordu (sayfa genişliği 513 px).

## Tamamlanan işler

### Veritabanı (migration `20261024213200_search_and_favorites`)
- `product.search_text` (katlanmış metin) ve `product.search_vector` (tsvector, ağırlıklı). İkisi de trigger'larla güncelleniyor: ürün alanları, varyant ekleme/değiştirme/silme, özellik değeri değişimi, marka ve kategori adı değişimi. Mevcut ürünler geriye dönük dolduruldu. GIN (tsvector) ve GIN trigram (`search_text`) indeksleri.
- `favorite` tablosu: `(user_id, product_id)` unique, kullanıcı ve ürün silinince cascade.
- Tasarım kararları ADR-020'de: `turkish` yerine `simple` + `lower(unaccent())`, önek FTS + `pg_trgm`.

### Servisler
- **`searchService.searchProducts`:** Parametreli SQL (tagged template, `Prisma.sql`/`Prisma.join`).
  - Eşleşme varyant düzeyinde: özellik filtreleri aynı varyantta sağlanmalı ve en düşük fiyat eşleşen varyantlardan hesaplanıyor.
  - Ürün düzeyinde gruplama, aktif satıcıların aktif teklifleri, yalnızca yayındaki ürünler.
  - Filtreler: metin, kategori (alt kategoriler dahil), marka, fiyat aralığı (en düşük teklif), stokta olanlar, birden fazla satıcılı, kategoriye göre filtrelenebilir özellikler (ENUM/TEXT değer listesi, BOOLEAN, NUMBER değer listesi ya da aralık).
  - Sıralama: ilgi düzeyi, fiyat (artan/azalan), en yeniler, en çok satıcı. Sayfalama: sayfa başına 24.
  - Facet'ler: kategori kapsamındaki markalar ve özellik seçenekleri, ürün sayılarıyla.
  - Özellik anahtarları kategorinin `isFilterable` sözlüğüne göre süzülüyor. Bilinmeyen anahtar SQL'e hiç ulaşmıyor.
- **`searchFiltersSchema` / `parseSearchParams`:** Geçersiz değerler hata yerine "filtre yok"a düşüyor. Türkçe sayı girişi destekleniyor ("1.000" = bin, "12.999,90"). GET formundan tekrarlı gelen parametreler birleştiriliyor.
- **`catalogService`** yeniden yazıldı: kategoriler, canlı istatistikler (ürün, aktif teklif, satıcı ve fiyat değişikliği sayıları), yayındaki ürün detayı (varyantlar, kategori sırasıyla özellikler, en düşükten pahalıya teklifler, düşük stok bilgisi).
- **`compareService.getComparison`** (ADR-009, en fazla 4 varyant): Her sütunda en düşük teklifin hangi satıcıdan geldiği ve stok kodu gösteriliyor. Özellik satırları tüm ürünlerin özelliklerinin birleşimi. Eksik değer `null` → "—". `differs` yalnızca değeri olan ürünler arasında hesaplanıyor, eksik değer hiçbir şeye eşit sayılmıyor. Yayından kalkan ya da bilinmeyen kimlikler düşürülüp kullanıcıya bildiriliyor.
- **`favoriteService`:** Her sorguda `userId` filtresi var. Yalnızca yayındaki ürünler eklenebiliyor (değilse 404). Ekleme idempotent, kullanıcı başına en fazla 200.

### Arayüz
- **`/` ana sayfa:** Canlı sayılar, kategori kartları, "birden fazla satıcısı olan ürünler", "yeni eklenenler". Henüz gelmemiş özellikler (normalizasyon, asistan) "sonraki fazlarda" notuyla gösteriliyor.
- **`/search` ve `/categories/[slug]`:** Ortak sonuç görünümü. Masaüstünde açık filtre paneli, mobilde katlanır. Etkin filtreler kaldırılabilir etiketler olarak gösteriliyor. Değişince gönderilen sıralama seçimi, sayfalama, boş durum ("Sonuç bulunamadı" + filtreleri temizle) ve iskelet yükleme durumu var.
- **`/products/[slug]`:** Gezinti yolu, görseller ("Temsilî görsel" etiketiyle), `?v=SKU` ile varyant seçimi, en düşük fiyat ve satıcısı, teklif tablosu (en düşük rozeti; stokta / son N adet / stokta yok), teknik özellikler, garanti, açıklama, fiyat geçmişi grafiği (seçili varyantla açılıyor, Faz 4 bileşeni).
- **Favori düğmesi:** İyimser güncelleme yapıyor. Oturum yoksa giriş bağlantısına dönüşüyor. **Karşılaştırma düğmesi:** localStorage'da tutuluyor, depolama erişilemezse URL üzerinden çalışmaya devam ediyor.
- **`/compare`:** Tablo görünümü. "Farklı" rozeti, "—" (ekran okuyucu için "Değer yok"), ürün çıkarma, listeyi temizleme. Kimliksiz açılınca kayıtlı liste geri yükleniyor, paylaşılan bağlantı kayıtlı listeye dönüşüyor.
- **`/favorites`:** Oturum gerekli (`proxy.ts` yönlendirmesi + sayfada `requireUserOrRedirect`). Güncel en düşük fiyat ve "artık yayında değil" durumu gösteriliyor.
- **Başlık:** Arama çubuğu `/search`'e GET formu. Kategori şeridi gerçek rotalara bağlanıyor ("Çok satanlar" ve "Flaş fırsatlar" gibi verisi olmayan kısayollar kaldırıldı, "Çok satıcılı" ve "Karşılaştır" eklendi). Kullanıcı menüsüne "Favorilerim" eklendi. Mobilde arama ikinci satıra iniyor.
- `(site)/not-found.tsx`: site düzeni içinde 404 arayüzü.
- **Silinenler:** `catalog-view`, `hero-banner`, `welcome-modal`, `product-quick-view-modal` ve önceki çalışmadan kalan `scripts/tmp-*.mts` betikleri.

### Seed hatası (bu fazda bulundu ve düzeltildi)
Seed tekrar çalıştırılınca her seferinde yüzlerce yeni teklif ekliyordu. **Neden:** teklif zaten varsa `continue` ile atlanıyordu, ama `demoPriceHistory` çağrılmadığı için rastgele sayı üretecinden çekilmesi gereken değerler de çekilmiyordu. Sonraki varyantlar farklı satıcılara denk geliyor, her çalıştırmada yeni (satıcı, varyant) çiftleri oluşuyordu. **Düzeltme:** Geçmiş varlık kontrolünden önce üretiliyor. Test veritabanında arka arkaya iki çalıştırma: ilki 987, ikincisi **0** yeni teklif.

## Çalıştırılan komutlar ve sonuçları
| Komut | Sonuç |
|---|---|
| `npm run lint` | 0 hata |
| `npm run typecheck` | 0 hata |
| `npm test` | 9 dosya, **113/113 geçti** (yeni: `search.test.ts`, 25 test) |
| `npm run test:integration` | 9 dosya, **88/88 geçti** (yeni: `search.test.ts`, 19 test) |
| `prettier --check .` | Temiz |
| `npm run build` | Başarılı (27 rota) |
| `db:migrate` (dev) / `db:test:deploy` | Uygulandı. 332 ürünün tamamında `search_text` dolu |

Testlerde ilk çalıştırmada çıkan hatalar:
- Çoklu satıcı testi: Beklentim yanlıştı. Telefonun iki varyantı farklı satıcılardan satılıyor, servis bunu doğru biçimde ürün düzeyinde "2 satıcı" sayıyor.
- Favori testleri: `migrate dev` yarıda kaldığı için Prisma istemcisi yeniden üretilmemişti. `prisma generate` ile düzeldi.
- Birim test "1.000": Fiyat filtresinin Türkçe binlik ayracını anlamadığını gösterdi (1,000 olarak okuyup reddediyordu). `normalizeTrNumber` eklendi.

### Plandaki testlerin karşılığı
| Plandaki test | Nerede |
|---|---|
| Türkçe normalizasyon (`şarj`/`sarj`, `İ`/`i`) | Birim: `normalizeSearchText` örnekleri. Entegrasyon: uygulama anahtarı = SQL `search_fold()` eşlemesi; `şarj/sarj/ŞARJ`, `iphone/İPHONE/ıphone`, `ışıklı/ISIKLI` aynı ürünü buluyor |
| Filtre doğruluğu | Entegrasyon: fiyat aralığı, stok, çoklu satıcı, kategori + marka, aynı varyantta özellik eşleşmesi (`ram=8 & color=Gri` → sonuç yok), aralık, boolean, sıralama, sözlük dışı anahtarların yok sayılması, taslak ürünün hiç görünmemesi |
| Sonuç yokken boş durum | Entegrasyon: boş liste, `total = 0`. Tarayıcı: "Sonuç bulunamadı" ekranı |
| Karşılaştırmada eksik özelliğin "—" olması | Entegrasyon: `values = ["Var", null, null]`, `differs = false`. Tarayıcı: "—" hücreleri |
| Ek | Kötü niyetli girdinin (`'; DROP TABLE …`, tsquery operatörleri) yalnızca metin olarak işlenmesi; marka adı değişince arama belgesinin güncellenmesi (trigger); favorilerin sahibine özel olması |

### Tarayıcı doğrulaması (Playwright, `next start`, dev veritabanı)
| Senaryo | Sonuç |
|---|---|
| Ana sayfa | Canlı sayılar (332 ürün, 2.447 teklif, 8 satıcı, 8.182 fiyat değişikliği), 16 ürün kartı |
| Arama `şarj` / `sarj` / `ŞARJ` | Üçü de 90 ürün, aynı ilk sonuç. 90 sayısı veriyle tutarlı (FTS, trigram ve alt dize sayımları eşit) |
| Arama `novabite` (yazım hatası) | Novabyte ürünleri bulundu |
| Eşleşmeyen arama | "Sonuç yok" + boş durum ekranı |
| Başlıktan arama | `/search?q=monitör`, 31 ürün |
| Kategori `dizustu-bilgisayar` | 45 ürün. Filtre grupları: Marka, Fiyat, Teklif durumu, RAM, Depolama, İşlemci, Ekran boyutu, Renk |
| RAM = 8 GB filtresi + etiketi kaldırma | 45 → 45. Veriyle tutarlı: 45 dizüstünün hepsinde 8 GB varyant var (32 GB: 7 ürün) |
| Sıralama fiyat artan | ₺18.349,90, ₺18.499,99, ₺19.069,99 … |
| `min=1.000&max=20.000&stock=1` | 5 ürün, en ucuzu ₺19.069,99 |
| Ürün sayfası | 7 teklif satırı, grafik çiziliyor, `?v=` ile varyant değişiyor |
| Oturumsuz favori | `/login?next=/products/…` bağlantısı |
| Karşılaştırma (2 ürün) | 2 sütun, 7 "—" hücresi, 1 "Farklı" satırı. Kimliksiz `/compare` kayıtlı listeyi geri yüklüyor, ürün çıkarma ve listeyi temizleme çalışıyor |
| Olmayan ürün / kategori | 404 arayüzü + `robots=noindex`, HTTP 200 (ADR-020) |
| Müşteri: favori ekle → `/favorites` → çıkar | 1 öğe → boş durum |
| Oturumsuz `/favorites` | `/login`'e yönlendirme |
| 390 px: `/`, `/search`, kategori, ürün, `/compare` | Yatay taşma 0 px |
| Yanıt süresi (`curl`, akışın başlangıcı) | 55–67 ms |
| Tarayıcı konsolu | Hata yok |

Canlı testte bulunup düzeltilen: kimliksiz `/compare` kayıtlı listeyi geri yüklemiyordu. Efekt yalnızca hidrasyon anındaki boş değeri görüyordu, iki ayrı efekte bölündü ve tekrar doğrulandı.

## Kabul kriterleri
- [x] Arama sonuçları veritabanından geliyor, sonuç yoksa ürün uydurulmuyor.
- [x] Türkçe normalizasyon uygulamada ve veritabanında aynı, testle sabitlendi.
- [x] Filtreler sunucuda doğrulanıyor, özellik filtreleri kategori sözlüğüyle sınırlı.
- [x] Karşılaştırma doğru ürünleri kullanıyor, eksik özellik "—" ve eşit sayılmıyor, verinin kaynağı (satıcı, stok kodu) görünüyor.
- [x] Fiyat geçmişi grafiği yalnızca gerçek kayıtlardan çiziliyor ("yeterli veri yok" durumu Faz 4 bileşeninde).
- [x] Favoriler kullanıcıya özel.
- [x] Loading, empty ve error durumları mevcut. Mobilde taşma yok.

## Bilinen eksikler ve sınırlamalar
- **"Bulunamadı" sayfaları HTTP 200 dönüyor** (`noindex` ile). Gerekçe ve alternatifler ADR-020'de.
- **Arama sayfaları JavaScript gerektiriyor** (akışla gelen içerik). Formlar GET olduğu için bağlantılar paylaşılabilir.
- **Kök bulma yok:** "telefonlar" gibi çekimli kelimeler önek ya da trigram benzerliğiyle yakalanıyor, morfolojik analiz yapılmıyor.
- **Dev veritabanı şişkin:** Seed hatası düzeltilmeden önceki tekrarlı çalıştırmalar yüzünden fazla teklif var (2.447 teklif, 332 ürün; temiz seed: 987 teklif, 300 ürün). İçinde Faz 3 seed'inden kalan 32 ürün de var. Temizlemek için dev veritabanını sıfırlayıp seed'i yeniden çalıştırmak gerekiyor. Proje kuralları gereği bu, proje sahibinin açık onayını bekliyor. Test veritabanı her test dosyasında temizleniyor, etkilenmiyor.
- `prisma migrate dev` bu fazda migration'ı uyguladıktan sonra takıldı ve durduruldu. Migration uygulanmıştı (`migrate status`: güncel), istemci `prisma generate` ile yeniden üretildi. Drift kontrolü (`migrate diff`) bu nedenle çalıştırılmadı.
- **Seed'de `Number` aritmetiği:** `demoPriceHistory` / `shelfPrice` hâlâ `Number` ile hesaplıyor (yalnızca demo verisi üretimi, Faz 4 raporunda da not edildi).
