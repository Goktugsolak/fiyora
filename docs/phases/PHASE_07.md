# Faz 7 Raporu: Normalizasyon Motoru

**Tarih:** 2026-10-25 · **Durum:** Tamamlandı

## Tamamlanan işler

### Saf motor (`src/server/normalization/`)

G/Ç yapmayan, sözlüğü parametre olarak alan modüller (ADR-022):

| Dosya           | İçerik                                                                                                                                                                                                                           |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `types.ts`      | Sözlük, bağlam, sonuç türleri (`accepted` / `review` / `rejected`), 21 gerekçe kodu, otomatik kabul eşiği (0,90)                                                                                                                  |
| `text.ts`       | Katlama: arama anahtarıyla aynı Türkçe büyük/küçük harf ve aksan dönüşümü, ayraçların boşluğa çevrilmesi                                                                                                                          |
| `units.ts`      | Birim sistemleri (RAM ikili, depolama ondalık, inç/cm/mm, kg/g/lb, Hz/kHz, W/kW, ml/cl/l) ve özellik başına olası aralık, hassasiyet, "birimsiz değer kabul edilir mi" kuralı                                                       |
| `values.ts`     | Sayı ayrıştırma (`15,6`, `1.000,5`, `1,000.5`; `1.000` belirsiz), tek sayı + birim çıkarma, negatif sayı tespiti, var/yok, ENUM eşleştirme                                                                                        |
| `dictionary.ts` | Varsayılan eş anlamlılar (18 özellik, ~100 ifade), kategoriye özel eş anlamlılar ("Bellek" yalnızca dizüstünde RAM), ENUM değer eş anlamlıları (renk, panel, beden, kumaş, cilt tipi, enerji sınıfı)                                |
| `pipeline.ts`   | `normalizeAttribute`: temizle → özelliği çöz (ad, değerin içindeki eş anlamlı, son çare olarak birimden çıkarım) → kategori kontrolü → veri tipine göre ayrıştır → dönüştür → aralık/tip doğrula → güven. `normalizeBatch` (aynı özellik iki satırda → inceleme), `parseRawLines` |

Sayısal değerin son biçimi mevcut `toTypedAttributeValue` ile üretiliyor; elle girişle aynı gösterim ("16 GB", "15,6 inç").

### Veritabanı (migration `20261025120000_normalization`)

- `attribute_alias`: `(alias, category_id)` unique + global eş anlamlılar için kısmi unique indeks (NULL'lar unique kısıtında çakışmadığı için).
- `raw_attribute_input`: ham girdi. Trigger ad/değer/kaynak değişikliğini ve silmeyi reddediyor; yalnızca varyant/kategori bağlantısı silme sırasında NULL olabiliyor.
- `normalization_result`: her deneme bir satır (yöntem `RULE`/`AI`/`MANUAL`, kural kimliği, güven, durum, gerekçe kodu, inceleme bilgisi, AI ham yanıtı). CHECK'ler: güven 0–1, en fazla bir değer sütunu, değer varsa özellik zorunlu, kabul/onay durumunda değer zorunlu, inceleme bilgisi yalnızca onay/ret durumunda, AI yanıtı yalnızca AI yönteminde.
- `product_attribute_value.normalization_result_id`: değerin hangi sonuçtan geldiği. Değer elle değiştirilirse bağlantı kalkıyor, değişmeyen değerlerde kalıyor.
- Drift kontrolü (`migrate diff`): yalnızca Faz 5'in Prisma'nın bilmediği elle yazılmış arama indeksleri görünüyor (beklenen durum).

### Servis (`normalizationService`)

`loadDictionary` (veritabanından), `previewRawAttributes` (yazmadan önizleme), `submitRawAttributes` (ham girdi + sonuç kaydı, otomatik kabul edilenlerin ürüne yazılması, audit), `listNormalizationResults` (durum sekmeleri, sayılar, sayfalama), `approveResult`, `rejectResult` (not zorunlu), `correctResult` (orijinal `REJECTED`, yeni `MANUAL`/`APPROVED` sonuç, kategori ve tip doğrulaması), `listCorrectionAttributes`, `getDictionaryStats`. İnceleme işlemleri satırı `FOR UPDATE` ile kilitliyor; incelenmiş kayıt ikinci kez incelenemiyor. Hepsi `requireAdmin`.

### Arayüz

- **Admin ürün sayfası → "Ham özellik girişi":** Varyant seçimi, çok satırlı metin, "Önizle" (sonuç türü rozeti, özellik, değer, kural kimliği, güven, gerekçe), "Kaydet ve uygula" (önizleme yapılmadan pasif).
- **`/admin/normalization`:** Durum sekmeleri (sayılarla), ham girdi, ürün/varyant bağlantısı, öneri, yöntem ve kural, gerekçe, güven. İnceleme bekleyenlerde Onayla (yalnızca öneri varsa) / Düzelt (özellik seçimi + tipine göre değer alanı) / Reddet (not zorunlu). Diğer sekmelerde kimin ne zaman incelediği ve not.
- Kenar çubuğundaki "Faz 7" etiketi kaldırıldı. Ana sayfadaki yol haritası notu güncellendi.
- **Önceden var olan hata düzeltildi:** Admin sayfalarında tablo içeren bölümler 390 px'de sayfayı taşırıyordu (`/admin/inventory` 790 px, ürün sayfası 367 px). `AdminSection` grid öğesi olarak daralamıyordu; `min-w-0` eklendi. Ölçümden sonra tüm admin sayfalarında taşma 0.

### Seed

- Eş anlamlılar idempotent olarak ekleniyor (102 kayıt).
- Kuyruk boş görünmesin diye 3 kategoriden 10 demo ham girdi (kaynak `SEED`). Seçilen girdilerin hiçbiri otomatik kabul edilmiyor, yani seed bu yoldan ürün değerlerini değiştirmiyor. Bir kez ekleniyor.
- Test DB'de art arda iki çalıştırma: ilki 102 eş anlamlı + 10 demo kaydı, ikincisi 0 + 0.

## Ölçüm: `npm run eval:normalization`

`tests/fixtures/normalization-dataset.json`: **150 örnek** (8 kategori + kategorisiz bağlam; beklenen 101 kabul, 12 inceleme, 37 ret). Her örnekte ham ad, ham değer, beklenen sonuç türü, beklenen anahtar/değer (kanonik birimde) ve gerekiyorsa beklenen gerekçe var.

```
Normalizasyon değerlendirmesi — 150 örnek
  beklenen accepted: 101/101
  beklenen review  : 12/12
  beklenen rejected: 37/37
Başarı oranı: 100.0% (hedef ≥ 95%)
Sessiz yanlış dönüşüm (yanlış ama otomatik kabul): 0
```

**Bu sonucu nasıl yorumlamalı:** Veri kümesini motoru yazan ben hazırladım, iki yan aynı varsayımları paylaşıyor. %100 değeri "motor kendi tasarım kararlarıyla tutarlı" anlamına geliyor, gerçek satıcı verisinde aynı oranı göstermez. Değerlendiricinin gerçekten karşılaştırma yaptığını, bilerek yanlış yazılmış bir beklentiyle doğruladım (başarısız ve "sessiz yanlış" olarak işaretlendi). Veri kümesini hazırlarken bulunup düzeltilen motor hataları:

- `-8 GB` → `8 GB` olarak kabul ediliyordu (eksi işareti hem sayı deseninde hem metin katlamada kayboluyordu). Negatif sayı tespiti eklendi, katlama artık yalnızca kelime arasındaki ve tek başına duran tireyi boşluğa çeviriyor.
- `Beden: Tek Beden` reddediliyordu, çünkü değerden "beden" eş anlamlısı silinince geriye "tek" kalıyordu. ENUM eşleştirmesi önce tam değeri deniyor.
- `Bellek: 128 GB` telefonda RAM = 128 GB olarak kabul edilecekti. "Bellek" global eş anlamlılardan çıkarıldı, yalnızca dizüstü kategorisine bağlandı.

## Çalıştırılan komutlar ve sonuçları

| Komut                         | Sonuç                                                                    |
| ----------------------------- | ------------------------------------------------------------------------ |
| `npm run lint`                | 0 hata, 0 uyarı                                                          |
| `npm run typecheck`           | 0 hata                                                                   |
| `npm test`                    | 11 dosya, **148/148 geçti** (yeni: `normalization.test.ts`, 28 test)      |
| `npm run test:integration`    | 11 dosya, **106/106 geçti** (yeni: `normalization.test.ts`, 6 test)       |
| `npm run eval:normalization`  | 150 örnek, %100, sessiz yanlış 0 (yukarıdaki yorumla birlikte)            |
| `prettier --check .`          | Temiz                                                                    |
| `npm run build`               | Başarılı                                                                 |
| `db:test:deploy` / `db:deploy` | Migration ikisinde de uygulandı                                         |
| `db:seed` (test ve dev)       | Başarılı, idempotent                                                     |

### Plandaki testlerin karşılığı

| Plandaki madde                                           | Nerede                                                                                                                |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| En az 100 örnekli veri kümesi (pozitif ve ret durumları) | `tests/fixtures/normalization-dataset.json` (150), birim testi en az 100 örnek, inceleme ve ret durumlarının varlığını kontrol ediyor |
| Başarı oranı raporu betiği                               | `npm run eval:normalization` (hedefin altında veya sessiz yanlış varsa çıkış kodu 1)                                  |
| RAM/depolama birim ayrımı                                | Birim: `1 TB` RAM = 1024 GB, depolama = 1000 GB                                                                       |
| Ham verinin korunması                                    | Entegrasyon: `raw_attribute_input` UPDATE/DELETE → DB hatası                                                          |
| Önizleme → kayıt → inceleme (onayla, reddet, düzelt)     | Entegrasyon: önizleme yazmıyor; kayıt yalnızca kabul edilenleri uyguluyor; onay öneriyi uyguluyor; ret not istiyor; düzeltme geçmişi koruyor; ikinci inceleme `ConflictError` |
| Yetki                                                    | Entegrasyon: müşteri tüm normalizasyon servislerinde `ForbiddenError`                                                 |

### Tarayıcı doğrulaması (Playwright, `next start`, dev veritabanı, admin hesabı)

| Senaryo                                                                 | Sonuç                                                                                         |
| ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `/admin/normalization` (seed sonrası)                                   | 10 inceleme kaydı, durum sekmeleri sayılarla                                                  |
| Dizüstü ürününde 5 satır önizleme                                       | `RAM: 16384 MB` → 16 GB (kabul, `ram.unit.mb_to_gb`); `Renk: Uzay Grisi` → Gri (kabul); `Depolama: 1.000 GB` → belirsiz sayı (ret); `RAM: 1 TB` → 1024 GB (inceleme, aynı özellik ikinci satır); `Garanti: 2 yıl` → sözlükte yok (ret) |
| Kaydet                                                                  | "2 otomatik kabul, 3 inceleme kuyruğunda."                                                     |
| Kuyrukta onay / düzeltme (1000) / ret (notla)                           | Üçü de bildirimle tamamlandı; Onaylandı sekmesinde 2, Reddedildi sekmesinde 2 kayıt           |
| Varyant değerleri (DB)                                                  | Renk = Gri ← RULE/AUTO_ACCEPTED; RAM = 1024 GB ← RULE/APPROVED; Depolama = 1000 GB ← MANUAL/APPROVED |
| Herkese açık ürün sayfası                                               | Teknik özelliklerde yeni değerler                                                             |
| Müşteri `/admin/normalization`                                          | Erişim reddedildi                                                                             |
| 390 px: `/admin`, inventory, prices, sellers, products, ürün detayı, orders, normalization | Taşma 0 (düzeltmeden sonra)                                                   |
| Tarayıcı konsolu                                                        | Hata yok                                                                                      |

Not: Doğrulama dev veritabanındaki bir demo dizüstünün (Kuzey Teknoloji Aero 15) RAM değerini 1024 GB, depolamasını 1000 GB yaptı. Seed tekrar çalıştırılınca değerler seed değerlerine döndü (8 GB / 256 GB). Bu sırada seed'in normalizasyon bağlantısını temizlemediği fark edildi ve düzeltildi (`normalizationResultId: null`). İnceleme kayıtları (onaylanan/reddedilen sonuçlar ve ham girdiler) dev veritabanında kalıyor.

## Kabul kriterleri

- [x] Ham veri korunuyor (DB trigger'ı).
- [x] Her deneme ayrı sonuç kaydı; kullanılan kural ve güven saklanıyor.
- [x] Birim dönüşümleri açık tablolarla; RAM ve depolama sistemleri karışmıyor.
- [x] Kategori ve veri tipine göre doğrulama.
- [x] Düşük güvenli sonuçlar ürüne yazılmıyor, inceleme kuyruğuna gidiyor; belirsiz girdilerde öneri uydurulmuyor.
- [x] Admin ürün formunda ham giriş → önizleme; `/admin/normalization` kuyruğunda onayla / reddet / düzelt.
- [x] Veri kümesinde %95 hedefi ve sıfır sessiz yanlış kabul (sınırlamasıyla birlikte raporlandı).

## Bilinen eksikler ve sınırlamalar

- **AI adımı yok** (Faz 8). Kuralların çözemediği girdiler doğrudan yöneticiye gidiyor.
- **Eş anlamlı yönetim ekranı yok:** Eş anlamlılar seed ile ekleniyor, veritabanında düzenlenebilir ama arayüzü yok.
- **Toplu içe aktarma yok:** `source = IMPORT` şemada var, CSV/akış içe aktarması yapılmadı.
- **Arama indeksi:** Normalizasyonla yazılan değerler mevcut trigger'lar sayesinde aramaya yansıyor, ayrıca test edilmedi.
- **Veri kümesinin bağımsız olmaması** (yukarıda açıklandı).
