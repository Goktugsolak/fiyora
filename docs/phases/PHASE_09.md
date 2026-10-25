# Faz 9 Raporu: Raporlar ve Operasyon

**Tarih:** 2026-10-25 · **Durum:** Tamamlandı

## Tamamlanan işler

### Servisler

- `src/server/services/reports.ts`:
  - `getReports(actor, range)`: Siparişler (duruma göre adet/tutar, ödenmiş sipariş, ciro, ortalama sepet, günlük seri), kategori dağılımı (yayındaki ürün, satılan adet, ciro), stok (aktif teklif, toplam adet, düşük stok, stokta yok, aralıktaki hareketler), fiyat değişimleri (adet, artış, düşüş, ortalama yüzde, en büyük 5 düşüş), ödeme simülasyonu (duruma göre adet/tutar, başarı oranı), yeni kullanıcı sayısı.
  - `getDashboard(actor)`: Bugün ve son 7 gün için sipariş/ciro, son 7 günün ödeme başarı oranı, bekleyen normalizasyon incelemesi, düşük stok / stokta yok, son 5 sipariş.
  - `buildReportCsv(actor, kind, range)`: 5 rapor türü için CSV (kişisel veri yok), her dışa aktarma audit log'a yazılıyor.
- `userService.listUsersAdmin`: Arama (ad/e-posta), rol ve engel filtresi, sayfalama. Parola, oturum veya token alanı seçilmiyor.
- `userService.setUserBanned`: Kendini engelleme yok, son aktif admin korumalı (`FOR UPDATE`), engellemede oturumlar siliniyor, audit kaydı tutuluyor.
- `auditService.listAuditLogs`: İşlem öneki, varlık türü, işlemi yapan (ad/e-posta) ve gün aralığı filtreleri, sayfalama, işlem listesi.
- Hepsi `requireAdmin` ile başlıyor. Rol değişikliği mevcut `changeUserRole` servisini kullanıyor.

### Yardımcılar ve doğrulama

- `src/lib/csv.ts`: RFC 4180 kaçışlama, CRLF, UTF-8 BOM, formül enjeksiyonu koruması. Bu çalışmada düzeltme yapıldı: `"-10.0"` gibi ondalık sayı metinleri `'` önekiyle bozuluyordu (fiyat CSV'sindeki negatif yüzdeler). Artık sayı olarak yazılıyor, `-1e3` gibi diğer metinler yine korunuyor.
- `src/validators/reports.ts`: İstanbul takvim günü, varsayılan son 30 gün, en fazla 366 gün, imkânsız tarih reddi, kullanıcı ve audit sorgu şemaları (geçersiz parametre sayfayı bozmuyor, varsayılana dönüyor).

### Arayüz

- `/admin`: "Satış ve operasyon" kutucukları (bugün, son 7 gün, ödeme başarı oranı, bekleyen inceleme, düşük stok), son siparişler tablosu, katalog sayıları. Kullanıcılar kutucuğu `/admin/users`'a bağlandı.
- `/admin/reports`: Tarih aralığı formu, 5 bölüm, Recharts günlük sipariş/ciro grafikleri (`daily-bar-chart.tsx`, tablo olarak gösterme seçeneği), bölüm başına "CSV indir".
- `/admin/reports/export`: CSV Route Handler (geçersiz tür 400, yetkisiz 401/403).
- `/admin/users`: Filtreler, tablo, rol seçimi (müşteri ↔ yönetici; satıcı satıcı sayfasından), engelle/kaldır (`user-controls.tsx`).
- `/admin/audit-logs`: Filtreler, tablo, sayfalama.
- Kenar çubuğunda üç bağlantının "Faz 9" etiketi kaldırıldı. Metinler `messages/tr.json` içinde.
- Bu çalışmada düzeltme yapıldı: Admin layout istemciye `roles` ad alanını göndermiyordu, `/admin/users` tarayıcı konsolunda `MISSING_MESSAGE: roles` hatası veriyordu. `ADMIN_CLIENT_NAMESPACES` listesine eklendi.

### Belgeler

- ADR-024: Ciro tanımı, İstanbul gün sınırları, CSV içeriği ve kaçışlama, engelleme kuralları.

## Çalıştırılan komutlar ve sonuçları

| Komut                      | Sonuç                                                                  |
| -------------------------- | ---------------------------------------------------------------------- |
| `npm run lint`             | 0 hata, 0 uyarı                                                        |
| `npm run typecheck`        | 0 hata                                                                 |
| `npm test`                 | 13 dosya, **183/183 geçti** (yeni: `reports.test.ts`)                  |
| `npm run test:integration` | 13 dosya, **121/121 geçti** (yeni: `reports.test.ts`, 5 test)          |
| `prettier --check .`       | Temiz                                                                  |
| `npm run build`            | Başarılı (`roles` düzeltmesinden sonra tekrar çalıştırıldı, başarılı)  |
| `npm run check:secrets`    | 1400 dosya, 6 gizli değer + 4 desen, **sızıntı yok**                   |

Not: Birim ve entegrasyon testleri `roles` düzeltmesinden önce çalıştırıldı. Düzeltme yalnızca layout'taki ad alanı listesine bir eleman ekliyor. Sonrasında build ve tarayıcı doğrulaması tekrarlandı.

### Plandaki testlerin karşılığı

| Plandaki test                                  | Nerede                                                                                                                         |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Metriklerin bilinen seed verisiyle eşleşmesi   | Entegrasyon: ödenmiş / başarısız / iptal edilmiş sipariş + fiyat değişikliği içeren bilinen veri seti. Durum tablosu, ciro 200,20, kategori, stok hareketleri (+20, +1, −3), fiyat −%10,0, ödeme başarı oranı %66,7, dashboard. Boş aralıkta sıfırlar ve `null` (uydurma sayı yok) |
| Admin olmayan kullanıcının reddedilmesi        | Entegrasyon: müşteri ve satıcı için 6 servis fonksiyonu `ForbiddenError`, oturumsuz istek reddediliyor. Tarayıcı: müşteri 4 admin sayfasında "erişim yetkiniz yok", CSV 403, oturumsuz CSV 307 (girişe yönlendirme) |
| CSV kaçışlama                                  | Birim: virgül, tırnak, satır sonu, baş/son boşluk, Türkçe karakter, formül enjeksiyonu (`=`, `+`, `-`, `@`, sekme), sayılar, ondalık metin, BOM/CRLF. Entegrasyon: tam CSV çıktısı, 5 türde e-posta ve adres yok, 6 `report.export` audit kaydı |
| Ek                                             | Tarih aralığı (İstanbul gece yarısı, ters/uzun/geçersiz/imkânsız tarih), engelleme (oturum silme, kendini engelleme, son admin, 404, audit) |

### Tarayıcı doğrulaması (Playwright, `next start`, dev veritabanı)

| Senaryo                                   | Sonuç                                                                                  |
| ----------------------------------------- | -------------------------------------------------------------------------------------- |
| `/admin` (admin)                          | 5 operasyon kutucuğu, "Son siparişler", "Katalog"                                       |
| `/admin/reports` (son 30 gün)             | 5 bölüm, 2 grafik, sayılar dev verisiyle tutarlı                                        |
| `/admin/reports?from=2020-01-01&to=…`     | Boş aralık hatasız açılıyor                                                             |
| 5 CSV indirme                             | 200, `text/csv; charset=utf-8`, beklenen başlıklar, `@` karakteri (e-posta) yok          |
| `?kind=x`                                 | 400                                                                                     |
| `/admin/users`, `?role=ADMIN`             | 4 / 1 satır                                                                             |
| Arayüzden engelle → kaldır                | Satır "Engelli" → "Aktif", bildirimler "Hesap engellendi." / "Engel kaldırıldı."          |
| `/admin/audit-logs`                       | 50 satır (sayfa boyutu), ilk satır az önceki `report.export`                             |
| 390 px, 4 sayfa                           | Taşma 0                                                                                 |
| Tarayıcı konsolu (admin)                  | `roles` düzeltmesinden sonra hata yok                                                   |
| Müşteri hesabı                            | 4 admin sayfasında erişim reddi kartı, tablo yok. CSV 403                                |

## Kabul kriterleri

- [x] Dashboard metrikleri veritabanından anlık hesaplanıyor.
- [x] Tarih aralıklı raporlar: siparişler, kategori dağılımı, stok, fiyat değişimleri, ödeme simülasyonu sonuçları.
- [x] Kullanıcı yönetimi (rol, engelleme) ve audit log ekranı. İşlemler servis katmanında yetki kontrollü ve audit'li.
- [x] CSV dışa aktarma, hassas veri içermiyor, kaçışlama ve formül koruması var.
- [x] Loading (Suspense iskeleti), empty ve error durumları.

## Bilinen eksikler ve sınırlamalar

- **Fiyat CSV'si** yalnızca en büyük 5 düşüşü içeriyor, aralıktaki tüm fiyat değişikliklerini değil.
- **Raporlar önbelleğe alınmıyor.** Her istekte hesaplanıyor; demo veri hacminde sorun yok, büyük veride materyalize görünüm veya önbellek gerekir.
- **Giriş hata mesajı (Faz 2'den kalan):** `authErrorKey` her 403 yanıtını "Bu hesap erişime kapatılmış" mesajına eşliyor. Uygulama `BETTER_AUTH_URL` dışındaki bir adresten açılırsa (ör. farklı port) Better Auth origin kontrolü 403 dönüyor ve kullanıcı yanlışlıkla "hesap kapatılmış" mesajını görüyor. Doğrulama sırasında 3100 portunda bu yaşandı. Faz 10 güvenlik incelemesinde hata koduna göre ayrıştırılacak.
- **Dev veritabanında bir test kullanıcısının adı bozuk kodlanmış** ("Canl� Test"). Daha önceki elle yapılan bir testte terminalden yanlış kodlamayla gönderilmiş. Uygulama hatası değil, seed verisinde yok.
