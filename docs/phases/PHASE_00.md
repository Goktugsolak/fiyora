# Faz 0 Raporu — Analiz ve Proje Planı

**Tarih:** 2026-10-24 · **Durum:** Tamamlandı (Faz 1 için ortam engeli var, aşağıya bakın)

## Tamamlanan işler
- Gereksinim belgesi incelendi.
- Çalışma ortamı kontrol edildi.
- Teknoloji, veritabanı, kimlik doğrulama, checkout, arama, normalizasyon, AI ve i18n kararları gerekçeleriyle kaydedildi (ADR-001 … ADR-016).
- Veri modeli, ilişkiler, kısıtlar ve eş zamanlılık stratejisi tasarlandı.
- Tehdit listesi ve rol-yetki matrisi oluşturuldu.
- 10 fazlık plan, bağımlılıklar ve kabul kriterleri yazıldı.

## Oluşturulan dosyalar
- `docs/CONVENTIONS.md`, `.gitignore`
- `docs/PROJECT_OVERVIEW.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE_DESIGN.md`, `docs/IMPLEMENTATION_PLAN.md`, `docs/SECURITY.md`, `docs/DECISIONS.md`
- `docs/phases/PHASE_00.md`

## Ortam kontrolü sonuçları (2026-10-24)
| Araç | Durum |
|---|---|
| Git | 2.54.0 ✓ |
| Node.js / npm | İlk kontrolde yoktu → winget ile kuruldu: Node 24.22.1, npm 11.19.1 ✓ |
| Docker | Yok, kullanıcı istemedi, kurulmayacak |
| PostgreSQL | İlk kontrolde yoktu → winget ile kuruldu: 18.6, servis `postgresql-x64-18`, port 5432 ✓ |
| Python | Yalnızca Microsoft Store yönlendiricisi (projede gerekmiyor) |
| winget | Mevcut ✓ (araç kurulumu için kullanılabilir) |

## Migration / test
Bu fazda kod yok. Migration, lint ve test çalıştırılmadı (uygulanabilir değil).

## Kabul kriteri kontrolü
- [x] Mimari kararlar açıklandı ve gerekçelendirildi.
- [x] Temel veri ilişkileri tanımlandı.
- [x] Güvenlik gereksinimleri ve eksik bilgiler listelendi.

## Faz 1'in ön koşulları (engelleyici)
1. ~~Node.js LTS~~ ✓ kuruldu.
2. ~~PostgreSQL~~ ✓ kuruldu. İlk deneme Türkçe yerel ayar adı (`Turkish_Türkiye.1254`) yüzünden `initdb` adımında başarısız oldu, kurulum `--locale tr-TR` ile tekrarlanınca başarılı oldu. Süper kullanıcı parolası rastgele üretildi ve yalnızca `%USERPROFILE%\.smartmarket\pg-superuser.txt` dosyasında saklanıyor (yalnızca kullanıcı erişebilir).
3. **Proje konumu (karar bekleniyor):** Klasör şu an OneDrive ile eşitleniyor (`OneDrive\Masaüstü`). `node_modules` ve `.next` içindeki on binlerce dosyanın eşitlenmesi yavaşlığa ve dosya kilidi hatalarına yol açabilir. Projenin OneDrive dışında bir klasöre (ör. `C:\dev\smartmarket-ai`) taşınması önerilir.

## Bilinen eksikler
- LLM sağlayıcısı ve anahtar: Faz 8'de gerekecek, şu an engelleyici değil.
