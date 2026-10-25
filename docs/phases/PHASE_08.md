# Faz 8 Raporu: LLM ve Asistan

**Tarih:** 2026-10-25 · **Durum:** Sağlayıcı adaptörü hariç tamamlandı

## Ön koşul durumu

Plan, sağlayıcı/model seçimini ve anahtarı kullanıcıya bırakıyor (ADR-012, proje kuralları: "Sağlayıcı, model kimliği veya API anahtarı uydurma"). Bu seçim yapılmadı. Plandaki "anahtar olmadan da yapılacaklar" (adaptör arayüzü, `DisabledAIProvider`, sahte sağlayıcıyla testler) ve bunlara bağlı her şey yapıldı. **Gerçek bir sağlayıcı adaptörü yazılmadı.** Uygulama şu an AI kapalı modda çalışıyor ve bunu arayüzde açıkça söylüyor.

## Tamamlanan işler

### AI altyapısı (`src/server/ai/`)

- `provider.ts`: `AIProvider` arayüzü (`generateStructured`, `chat` + isteğe bağlı metin akışı geri çağrısı), mesaj/araç türleri, `AITransientError`.
- `index.ts`: `DisabledAIProvider` (kontrollü `AI_UNAVAILABLE / aiNotConfigured`), `getAIProvider()`, testler için `setAIProviderForTests`, `callAI` (zaman aşımı, geçici hatada bir yeniden deneme, hata eşleme, içeriksiz log).
- `validate.ts`: Model çıktısı doğrulayıcıları. Doğal dil araması: Zod (`strict`, fazladan alan reddedilir) + kategori/marka varlığı + kategori sözlüğü + normalizasyon motoru. Normalizasyon önerisi: sözlük ve kategori kontrolü, değer kural motorundan geçmeli, güven en fazla 0,89.
- `tools.ts`: 5 salt okunur araç (`search_products`, `get_product_details`, `compare_products`, `get_price_history`, `get_stock_status`). Girdiler Zod ile doğrulanıyor; bilinmeyen araç ve geçersiz girdi hata sonucu dönüyor. Para karşılaştırmaları `Decimal` ile.
- `assistant.ts`: Orkestratör. AI modu: en fazla 4 araç turu, son turda araçlar verilmiyor, ürün kartları araç sonuçlarından. Kural modu: soru → `parseShoppingQuery` → arama; serbest metin sonuç vermezse yalnızca tanınan filtrelerle tekrar arama ve bunun kullanıcıya bildirilmesi. AI hatasında kural moduna düşme.
- `src/server/env.ts`: `AI_PROVIDER` (yalnızca `disabled`), `AI_MODEL`, `AI_API_KEY`, `AI_TIMEOUT_MS`; hepsi isteğe bağlı, boş değer "tanımsız" sayılıyor, hata mesajları değer içermiyor. `.env.example` güncellendi.
- `src/server/rate-limit.ts`: Token bucket (dakikada 10).

### Kural tabanlı sorgu okuyucu (`src/server/normalization/query.ts`)

AI kapalıyken doğal dil aramasını karşılıyor. Fiyat (aralık, "altı/ucuz/kadar", "üstü/üzeri", "en fazla"; yalnızca TL/lira/₺ veya "bin" ile birlikte, yani "512 GB altı" fiyat sayılmıyor), sıralama ("en ucuz", "en pahalı", "en yeni"), kategori (ad + anahtar kelimeler, Türkçe ekler), marka, teknik özellikler (eş anlamlı + sayı + birim, "en az" → aralık, var/yok, birimden tek özelliğe çıkarım, ENUM değerleri ve eş anlamlıları). Özellik filtreleri yalnızca kategori tanındığında uygulanıyor. Anlaşılmayan kelimeler metin araması olarak kalıyor.

Spesifikasyondaki örnekler: "16 GB RAM ve 512 GB SSD olan laptoplar" → dizüstü + RAM 16 + depolama 512; "30 bin TL altı telefon" → telefon + en fazla 30.000; "Oyun için uygun dizüstü bilgisayar" → dizüstü + metin "oyun" (asistan, metin sonuç vermeyince filtrelerle arıyor); "En düşük fiyatlı 1 TB SSD" → fiyat artan + metin "1 tb ssd" (kategori yok, özellik filtresi uygulanmıyor); "Fiyatı son dönemde düşen ürünler" → **desteklenmiyor**, metin olarak kalıyor.

### Servisler

- `queryUnderstanding.understandQuery`: AI açıksa model + doğrulama, değilse veya başarısızsa kural tabanlı okuyucu (`aiFallbackReason` ile).
- `normalizationService.requestAISuggestion`: Geçerli öneri → yeni `AI` / `NEEDS_REVIEW` sonuç (orijinal `REJECTED`, not `superseded_by_ai`); geçersiz öneri → `AI` / `REJECTED` kayıt + ham yanıt, orijinal bekliyor. Ürüne hiçbir şey yazılmıyor.

### Arayüz

- `/assistant`: Mod bildirimi (sunucu tarafında), örnek sorular, akışlı NDJSON okuma, mod rozeti, "Anlaşılan" etiketleri, bilgilendirmeler, ürün kartları, "Bu filtrelerle aramada aç" bağlantısı, Enter ile gönderme, 429/hata mesajları. Kategori şeridine "Asistan" bağlantısı.
- `/search`: Serbest metin sorgusunda filtrelere çevrilebilen bir şey varsa "Sorgunuzu şu filtrelere çevirebiliriz" kutusu ve bağlantısı. Sonuçlar kendiliğinden değişmiyor.
- `/admin/normalization`: "AI önerisi" düğmesi, yalnızca sağlayıcı açıkken görünüyor.
- `/api/assistant`: Zod (en fazla 12 mesaj, mesaj başına 2000 karakter, son mesaj kullanıcıdan), oran sınırı, akış.

## Çalıştırılan komutlar ve sonuçları

| Komut                        | Sonuç                                                                   |
| ---------------------------- | ----------------------------------------------------------------------- |
| `npm run lint`               | 0 hata, 0 uyarı                                                         |
| `npm run typecheck`          | 0 hata                                                                  |
| `npm test`                   | 12 dosya, **167/167 geçti** (yeni: `ai.test.ts`, 19 test)               |
| `npm run test:integration`   | 12 dosya, **116/116 geçti** (yeni: `assistant.test.ts`, 10 test)        |
| `npm run eval:normalization` | %100, sessiz yanlış 0 (değişmedi)                                       |
| `prettier --check .`         | Temiz                                                                   |
| `npm run build`              | Başarılı                                                                |
| `npm run check:secrets`      | 1295 dosya, 6 gizli değer + 4 desen, **sızıntı yok**                    |

`check:secrets` ilk çalıştırmada sunucu source map'lerinde 4 "private key block" eşleşmesi verdi. İnceledim: `jose` kütüphanesinin PEM ayrıştırıcısındaki `-----BEGIN PRIVATE KEY-----` sabiti, ardından anahtar verisi yok. Desen başlıktan sonra anahtar verisi arayacak şekilde daraltıldı. Betiğin gerçekten yakaladığını, geçici bir klasöre yerleştirilmiş sahte bir anahtar ve `.env` değeriyle doğruladım (ikisi de yakalandı, çıkış kodu 1).

### Plandaki testlerin karşılığı

| Plandaki test                               | Nerede                                                                                                                        |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Fake provider ile araç çağrısı akışı        | Entegrasyon: `search_products` çağrısı → ürün kartı araç sonucundan, araç sonucu modele dönüyor, sunulan araçların listesi     |
| Geçersiz LLM çıktısının reddedilmesi        | Birim: yanlış tip, fazladan alan, JSON olmayan çıktı → `ZodError`; normalizasyon önerisinde eksik alan → `INVALID_AI_OUTPUT`. Entegrasyon: geçersiz çıktıda kural moduna düşme; geçersiz araç girdisi ve bilinmeyen araç |
| Sözlükte olmayan anahtarın reddedilmesi     | Birim: aramada düşürülüp raporlanması, öneride `UNKNOWN_ATTRIBUTE` / `NOT_IN_CATEGORY`. Entegrasyon: `droppedKeys`, araçta `ignoredAttributeKeys`, normalizasyonda `REJECTED` AI kaydı |
| AI kapalıyken aramanın çalışması            | Birim: varsayılan sağlayıcı kapalı. Entegrasyon: kural modunda asistan ve `understandQuery`. Tarayıcı: `/assistant` ve `/search` önerisi |
| Build çıktısında anahtar sızıntısı kontrolü | `npm run check:secrets` (yukarıda)                                                                                             |
| Ek                                          | `callAI` yeniden deneme / zaman aşımı / hata eşleme; oran sınırı; sağlayıcı hatasında kullanıcı bildirimi + kural modu; AI önerisinin ürüne yazılmaması |

### Tarayıcı doğrulaması (Playwright, `next start`, dev veritabanı, oturumsuz)

| Senaryo                                                    | Sonuç                                                                                         |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `/assistant` bildirimi                                     | "Yapay zekâ sağlayıcısı yapılandırılmadı… kural tabanlı modda…"                               |
| Örnek: "16 GB RAM ve 512 GB SSD olan laptoplar"            | Rozet "Kural tabanlı arama"; etiketler Dizüstü / RAM 16 GB / Depolama 512 GB; 45 ürün, 8 kart; arama bağlantısı `/search?category=dizustu-bilgisayar&f.ram=16&f.storage_capacity=512` |
| "Oyun için uygun dizüstü bilgisayar"                       | "“oyun” için eşleşme bulunamadı; yalnızca tanınan filtrelerle arandı." + 8 kart               |
| `/search?q=30 bin tl altı telefon`                         | Öneri kutusu → `/search?category=akilli-telefon&max=30000`                                    |
| `/api/assistant`, aynı istemciden 12 istek                 | 10 × 200, 2 × 429                                                                              |
| 2001 karakterlik mesaj                                     | 400                                                                                            |
| 390 px `/assistant`                                        | Taşma 0                                                                                        |
| Tarayıcı konsolu                                           | Hata yok                                                                                       |

## Kabul kriterleri

- [x] AI yalnızca `src/server/ai/` içinde, `AIProvider` arayüzü üzerinden; anahtar yokken uygulama çalışıyor.
- [x] LLM çıktısı her zaman Zod ile doğrulanıyor; yalnızca sözlükteki anahtarlar kabul ediliyor.
- [x] Asistan araçları salt okunur ve yalnızca yayındaki katalog verisine erişiyor.
- [x] Zaman aşımı, yeniden deneme, hata eşleme, oran sınırı.
- [x] Anahtar sızıntısı kontrolü.
- [ ] **Gerçek sağlayıcı adaptörü** — kullanıcının sağlayıcı/model seçimini bekliyor.
- [ ] **Akışlı yanıt (gerçek modelle)** — olay akışı ve istemci tarafı hazır, metin parçası akışı adaptörle birlikte doğrulanacak.

## Bilinen eksikler ve sınırlamalar

- **Sağlayıcı adaptörü yok** (yukarıda). Seçim yapılınca eklenecekler: adaptör dosyası, `AI_PROVIDERS` listesine değer, gerçek bir istekle duman testi, araç çağrısı biçim dönüşümü, metin akışı.
- **Kural modu sohbet etmez:** Önceki mesajları dikkate almaz, yalnızca son soruyu filtrelere çevirir.
- **"Fiyatı son dönemde düşen ürünler"** gibi fiyat geçmişine dayalı sorgular desteklenmiyor (ne kural modunda ne arama filtrelerinde).
- **Oran sınırı süreç belleğinde:** Sunucu yeniden başlayınca sıfırlanır, çok süreçte paylaşılmaz. İstemci adresi `x-forwarded-for` başlığından okunuyor; doğrudan erişilen bir sunucuda bu başlık istemci tarafından değiştirilebilir (yerel MVP için kabul edildi).
- **Asistan oturumsuz da kullanılabiliyor** (yalnızca katalog verisi; oran sınırı istemci adresine göre).
