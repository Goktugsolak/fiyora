# SmartMarket AI — Proje Genel Bakış

## Amaç

SmartMarket AI, farklı satıcıların aynı ürün için verdiği teklifleri tek bir katalog kaydı altında toplayan, teknik özellikleri standart hale getiren, gerçek fiyat geçmişini gösteren ve simüle edilmiş ödemeyle uçtan uca sipariş akışı sunan bir e-ticaret / ürün karşılaştırma platformudur. Bitirme projesi olarak geliştirilmektedir.

## Hedef kullanıcılar

| Rol | Ne yapar |
|---|---|
| Ziyaretçi | Ürünleri arar, filtreler, karşılaştırır, fiyat geçmişini görür |
| Müşteri (`CUSTOMER`) | Ziyaretçinin yapabildiklerine ek olarak favori, sepet, adres, sipariş ve AI asistanı kullanır |
| Satıcı (`SELLER`) | Yalnızca kendi tekliflerinin fiyat ve stoğunu yönetir (MVP'de sınırlı panel) |
| Yönetici (`ADMIN`) | Katalog, satıcı, stok, sipariş, kullanıcı, normalizasyon ve raporlar |

## Ayırt edici özellikler

1. **Ürün ile teklifin ayrılması:** Bir laptop tek bir katalog kaydıdır. Satıcı A ile satıcı B'nin fiyat ve stokları ayrı tekliflerdir.
2. **Özellik normalizasyonu:** `16 GB RAM`, `RAM 16GB`, `16384 MB` gibi farklı yazımlar → `ram = 16 GB`. Önce kurallar uygulanır, kuralların çözemediği belirsiz girdilerde LLM devreye girer. Güveni düşük sonuçlar yönetici incelemesine gider.
3. **Gerçek fiyat geçmişi:** Her fiyat değişikliği silinemeyen bir geçmiş kaydı oluşturur. Grafikler yalnızca bu kayıtlardan üretilir.
4. **Doğal dilde arama:** "30 bin TL altı telefon" gibi bir sorgu doğrulanmış filtrelere dönüştürülür ve veritabanında aranır.
5. **Araç kullanan AI asistanı:** Asistan yalnızca tanımlı, salt okunur araçlarla katalog verisine erişir. Ürün veya fiyat uyduramaz.

## Kapsam

### MVP kapsamında
- Kayıt, giriş, roller, profil, adresler
- Kategori, marka, ürün, varyant, teknik özellik, görsel (placeholder)
- Admin tarafından satıcı oluşturma ve satıcı teklifleri
- Stok hareketleri, fiyat geçmişi, düşük stok uyarısı
- Arama, filtreler, sıralama, sayfalama, favoriler, karşılaştırma
- Sepet, checkout, simüle edilmiş başarılı/başarısız ödeme, siparişler
- Normalizasyon motoru ve inceleme kuyruğu
- LLM tabanlı doğal dil arama ve asistan (anahtar sağlanırsa)
- Admin dashboard, raporlar, audit log

### Kapsam dışında (MVP)
- Gerçek ödeme, gerçek kart verisi toplama
- Gerçek kargo entegrasyonu
- Haricî sitelerden fiyat kazıma
- Satıcı başvuru/onay akışı (model buna hazır tasarlanacak)
- Gerçek e-posta gönderimi (parola sıfırlama bağlantısı yerelde konsola/geliştirici ekranına yazılır ve bu durum açıkça belirtilir)
- Misafir sepeti, çok dilli içerik, vektör arama

## Başarı ölçütleri
- Ana alışveriş akışı (kayıt → arama → detay → sepet → ödeme → sipariş) E2E testiyle doğrulanmış olmalı.
- Yetkilendirme testleri başarılı olmalı: başkasının siparişi görülemez, müşteri admin işlemi yapamaz.
- Eş zamanlı checkout testinde stok hiçbir zaman negatife düşmemeli.
- Normalizasyon test kümesinde başarı oranı raporlanmalı (hedef: tanımlı kümede %95 ve üzeri, bilinmeyen girdilerde sıfır sessiz yanlış dönüşüm).
- AI anahtarı yokken ürün listesi, sepet, sipariş ve admin özellikleri tam çalışmalı.

## Demo verisi politikası
Seed verisi **demo** verisidir. Ürün adları gerçekçi ama kurgusal markalarla oluşturulur, görseller placeholder'dır, fiyat geçmişi seed betiğinin oluşturduğu tarihli kayıtlardan gelir. Arayüzde ve README'de bunun demo verisi olduğu belirtilir. Seed betiği, oluşturduğu geçmiş kayıtlarını `source = SEED` ile işaretler.
