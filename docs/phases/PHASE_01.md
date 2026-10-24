# Faz 1 Raporu: Geliştirme Ortamı ve Proje İskeleti

**Tarih:** 2026-10-24 · **Durum:** Tamamlandı

## Tamamlanan işler
- Proje OneDrive'dan `C:\dev\smartmarket-ai` klasörüne taşındı ve `git init` yapıldı.
- Next.js 16.4.3 iskeleti kuruldu: App Router, Turbopack, Cache Components, Partial Prefetching, `src/`, `@/*` alias.
- TypeScript için `strict`, `noUncheckedIndexedAccess`, `noImplicitOverride` ve `noFallthroughCasesInSwitch` açıldı, hedef ES2022.
- ESLint kuralları eklendi: `no-explicit-any`, `$queryRawUnsafe`/`$executeRawUnsafe` yasağı, `react/no-danger`. Prettier ve Tailwind sınıf sıralaması eklendi.
- shadcn/ui (Radix, Nova) kuruldu. Bileşenler: Button, Input, Select, Dialog, Badge (deal/success/warning/info varyantlarıyla), Card, Table, Sonner (Toast), Skeleton, Label, Separator ve özel EmptyState.
- Tasarım token'ları tanımlandı: petrol yeşili ana renk ve kehribar fırsat rengi. Durum renkleri, fiyat artış/düşüş renkleri, gölgeler, radius ve admin kenar çubuğu paleti. Açık ve koyu tema desteği var.
- Yazı tipleri Plus Jakarta Sans ve JetBrains Mono, Türkçe karakterler için `latin-ext` alt kümesiyle.
- next-intl tek dil (`tr`) olarak kuruldu, URL'de dil öneki yok, mesaj anahtarları tip güvenli (`messages/tr.json`).
- PostgreSQL için `scripts/db-setup.ps1` yazıldı: süper kullanıcı olmayan `smartmarket` rolü, `smartmarket_dev` ve `smartmarket_test` veritabanları. Parolalar stdin üzerinden aktarılıyor ve yalnızca `.env`'e yazılıyor.
- Prisma 7.10.1 kuruldu: `prisma.config.ts`, `prisma-client` üreteci ve `@prisma/adapter-pg`. İstemci `getDb()` ile ilk kullanımda oluşturuluyor.
- İlk migration: `unaccent` ve `pg_trgm` eklentileri, `category` ve `brand` tabloları, kategorinin kendi kendinin üst kategorisi olmasını engelleyen CHECK kısıtı.
- İdempotent demo seed: 4 kategori ve 4 kurgusal marka. Production ortamında çalışmayı reddediyor.
- `src/server/env.ts`: Zod ile ortam değişkeni doğrulaması. Hata mesajlarında değişken değeri gösterilmiyor, AI değişkenleri isteğe bağlı.
- `src/lib/money.ts`: decimal.js tabanlı para hesapları. Ondalıklı `number` girdisi reddediliyor, ROUND_HALF_UP yuvarlama, `tr-TR` biçimlendirme.
- Servis katmanı başlatıldı: `catalog.listTopLevelCategories`, `health.checkHealth`.
- Ana sayfa: marka kimliği, demo uyarısı, yetenek kartları (sonraki fazlarda geleceği belirtiliyor) ve veritabanından gelen kategoriler. Kategori bölümü yüklenme, boş veri ve hata durumlarını gösteriyor.
- `/api/health`: veritabanı erişilebilirse 200, değilse 503. Yanıt `no-store` ve bağlantı ayrıntısı içermiyor.
- `error.tsx` ve `not-found.tsx` Türkçe.
- README yazıldı: Windows kurulumu, Türkçe yerel ayar uyarısı, komut tablosu, yedekleme ve sıfırlama.

## Teknik kararlar ve sapmalar
| Konu | Karar |
|---|---|
| Docker | Kullanıcı istemedi. PostgreSQL yerel Windows servisi olarak kuruldu (ADR-002 güncellendi). |
| Prisma sürümü | npm'de `latest` etiketi `8.0.0-rc.27` olduğu için aday sürüm yerine son kararlı 7.10.1 seçildi. |
| Prisma istemcisi | Modül yüklenirken değil, ilk kullanımda oluşturuluyor. Aksi halde `next build`, `.env` olmadan çöküyordu. |
| Middleware | Next.js 16'da adı `proxy.ts`. Belgeler güncellendi. |
| npm 11 `allowScripts` | Prisma, esbuild, @swc/core ve unrs-resolver kurulum betikleri onaylandı. @parcel/watcher'ın `node-gyp rebuild` betiği reddedildi (hazır derlenmiş dosya kullanılıyor). |
| `cn` paketi | shadcn'in kendi `cn` paketi (`shadcn-ui/cn` deposu) olduğu doğrulandı ve kullanıldı. |
| Test veritabanı koruması | Entegrasyon testleri yalnızca adı `_test` ile biten bir veritabanında ve `DATABASE_URL` test veritabanını gösteriyorsa çalışıyor. Aksi halde atlanmıyor, açıkça hata veriyor. |

## Yeni migration
- `prisma/migrations/20261024170000_init`: `prisma migrate diff` çıktısına elle eklenen eklentiler ve CHECK kısıtı. `prisma migrate diff --from-config-datasource --to-schema` sonucu: **No difference detected** (drift yok).

## Çalıştırılan komutlar ve sonuçları
| Komut | Sonuç |
|---|---|
| `scripts/db-setup.ps1` (kullanıcı çalıştırdı) | Rol ve iki veritabanı oluşturuldu |
| `npm run db:deploy` | `20261024170000_init` uygulandı |
| `npm run db:seed` (2 kez) | 4 kategori, 4 marka. İkinci çalıştırmada hata yok |
| `npm run db:test:deploy` | Test veritabanına uygulandı |
| `npm run db:status` | Database schema is up to date |
| `npm run lint` | 0 hata, 0 uyarı |
| `npm run typecheck` | 0 hata |
| `npm test` | 2 dosya, **19/19 geçti** |
| `npm run test:integration` | 2 dosya, **6/6 geçti** |
| Koruma testi: `vitest run tests/integration` (betik olmadan) | Beklendiği gibi reddedildi |
| `npm run format:check` | Tüm dosyalar Prettier stilinde (shadcn dosyaları da biçimlendirildi) |
| `npm run build` | Başarılı: `/` Partial Prerender, `/api/health` dinamik, `/_not-found` statik |
| `npm run dev` + istekler | `/api/health` 200 `{"status":"ok","checks":{"database":"ok"}}`, `/` 200 (`lang="tr"`, 4 kategori görünüyor), `/yok-boyle-sayfa` 404. Sunucu logunda uyarı yok |

## Kabul kriterleri
- [x] Uygulama yerelde açılıyor.
- [x] Veritabanı bağlantısı doğrulanıyor (`/api/health` ve entegrasyon testleri).
- [x] Migration ve seed işlemleri belgelenmiş (README) ve çalıştırılmış.
- [x] Lint ve type-check çalışıyor ve temiz.

## Doğrulanmayanlar ve bilinen eksikler
- **Görsel ve responsive kontrol yapılmadı.** Sayfa HTML olarak doğrulandı ama tarayıcıda ekran görüntüsüyle mobil/tablet düzeni incelenmedi. Faz 5'in kabul kriterlerinde var. İstenirse daha önce de yapılabilir.
- **`/api/health` 503 yolu canlı test edilmedi.** Bunun için PostgreSQL servisini durdurmak yönetici izni gerektiriyor. Kod yolu basit, ancak bu durumu doğrulayan bir test yok.
- Koyu tema token'ları tanımlandı ama tema değiştirici yok (kapsam dışı).
- Git commit'i henüz yapılmadı (onay bekleniyor).

## Eksik gizli bilgiler ve entegrasyonlar
- Faz 2 için `AUTH_SECRET` (yerelde üretilecek) ve demo hesap parolaları (`.env`) gerekecek.
- LLM sağlayıcısı ve anahtar: Faz 8.

## Faz 2'nin ön koşulları
- Better Auth 1.7.x'in Next.js 16 / Prisma 7 ile uyumu peer dependency düzeyinde doğrulandı (`next ^16`, `prisma ^7`). Kurulumda Cache Components ile birlikte kullanım için `authentication-with-cache-components` kılavuzu okunacak.
