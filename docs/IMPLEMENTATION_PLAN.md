# Uygulama Planı

Her faz `docs/phases/PHASE_XX.md` raporuyla kapanır. Bir fazın kabul kriterleri karşılanmadan sonraki fazın büyük işlerine başlanmaz. Süreler tahmindir.

| Faz | Başlık | Tahmini süre | Bağımlılık |
|---|---|---|---|
| 0 | Analiz ve plan | 1 gün | – |
| 1 | Ortam ve iskelet | 2–3 gün | 0 + Node.js + PostgreSQL |
| 2 | Kimlik ve yetki | 4–5 gün | 1 |
| 3 | Katalog ve admin | 1 hafta | 2 |
| 4 | Stok ve fiyat geçmişi | 4–5 gün | 3 |
| 5 | Müşteri deneyimi ve arama | 1 hafta | 3, 4 |
| 6 | Sepet, checkout, sipariş | 1 hafta | 2, 4 |
| 7 | Normalizasyon motoru | 4–5 gün | 3 |
| 8 | LLM ve asistan | 1 hafta | 5, 7 + LLM sağlayıcı/anahtar |
| 9 | Raporlar ve operasyon | 4 gün | 4, 6, 7 |
| 10 | Test, güvenlik, teslim | 1 hafta | hepsi |

Toplam yaklaşık 9–10 hafta. Faz 7, Faz 3 bittikten sonra Faz 5–6 ile paralel yürütülebilir.

## Faz 0 — Analiz ve plan ✅
Çıktılar: `docs/*.md`, `docs/CONVENTIONS.md`, `.gitignore`, `docs/phases/PHASE_00.md`.

## Faz 1 — Ortam ve iskelet ✅ (2026-10-24, rapor: phases/PHASE_01.md)
**Ön koşul:** Node.js LTS ve PostgreSQL (yerel Windows kurulumu, ✓ tamamlandı).
1. `git init`, `.gitignore` (mevcut).
2. `create-next-app` (TypeScript, App Router, Tailwind, ESLint, `src/`, `@/*` alias). `tsconfig` strict + `noUncheckedIndexedAccess`.
3. Prettier, ESLint kuralları (`no-explicit-any`, `$queryRawUnsafe` yasağı).
4. shadcn/ui başlatma. Tasarım token'ları (renk, radius, gölge, tipografi). Temel bileşenler: Button, Input, Select, Dialog, Badge, Card, Table, Toast, Skeleton, EmptyState.
5. next-intl (`messages/tr.json`).
6. Yerel PostgreSQL'de uygulamaya özel `smartmarket` rolü ile `smartmarket_dev` ve `smartmarket_test` veritabanlarını oluşturan betik (`scripts/db-setup.ps1`, süper kullanıcı parolasını yalnızca yerel dosyadan okur).
7. Prisma kurulumu. İlk migration: eklentiler (`unaccent`, `pg_trgm`) + `Category`, `Brand` (bağlantı ve migration hattını doğrulamak için minimum şema).
8. Seed mekanizması (idempotent, demo kategoriler).
9. `.env.example`, ortam değişkenlerini Zod ile doğrulayan `src/env.ts` (AI anahtarı opsiyonel).
10. Ana sayfa iskeleti (marka kimliği, header/footer). `/api/health` (DB `SELECT 1`).
11. Vitest kurulumu + `money.ts` birim testleri. `npm run lint | typecheck | test | build` komutları.
12. README kurulum bölümü (PowerShell + bash).

**Kabul:** `npm run dev` açılıyor, `/api/health` 200 + `db: ok` döndürüyor, migrate ve seed belgelenmiş ve çalışıyor, lint, typecheck, test ve build yeşil.

## Faz 2 — Kimlik ve yetki ✅ (2026-10-24, rapor: phases/PHASE_02.md)
Better Auth + Prisma adaptörü. User/Session/Account/Verification ve Address modelleri. `/register`, `/login`, `/forgot-password` (demo davranışı), `/profile`, `/addresses` (CRUD). `getActor()`, `permissions.ts`, `AuditLog` modeli + `auditService`. `src/proxy.ts` yönlendirmeleri (Next.js 16'da middleware'in yeni adı). Seed: `.env`'den alınan parolalarla admin, satıcı ve müşteri demo hesapları. Oran sınırı.
**Testler:** rol helper birim testleri. Kayıtta rol enjeksiyonu reddi. Müşteri `/admin` → yönlendirme ve servis seviyesinde `ForbiddenError`. Başkasının adresine erişim → 404.

## Faz 3 — Katalog ve admin ✅ (2026-10-24, rapor: phases/PHASE_03.md)
Modeller: Product, ProductVariant, ProductImage, Attribute, CategoryAttribute, ProductAttributeValue, Seller, SellerListing (fiyatsız iskelet + Inventory 1:1). Admin layout + `/admin`, `/admin/categories`, `/admin/brands`, `/admin/products` (varyant ve özellik düzenleme), `/admin/sellers` (satıcı ve satıcı kullanıcısı oluşturma). Katalog sorgu servisi: filtre, sıralama, sayfalama (Zod şeması). Placeholder görsel sistemi. Demo katalog seed'i (yaklaşık 40–60 ürün, 3–4 kategori, 4–5 satıcı).
**Testler:** ürün oluşturma, teklif oluşturma, unique ihlalleri, admin olmayan kullanıcının reddedilmesi, filtre şeması birim testleri.

## Faz 4 — Stok ve fiyat geçmişi ✅ (2026-10-25, rapor: phases/PHASE_04.md)
(Tablolar, trigger'lar ve INITIAL kayıtlar Faz 3'te oluşturuldu, ADR-017.) `inventoryService.adjust`, `pricingService.changePrice`. `/admin/inventory`, `/admin/prices`. Satıcı paneli (kendi teklifleri). Düşük stok listesi. Fiyat geçmişi sorgusu ve grafik bileşeni (Recharts).
**Testler:** negatif stok reddi, paralel stok düşümü, fiyat geçmişine UPDATE/DELETE denemesinin DB hatası vermesi, satıcının başka satıcının teklifini değiştirememesi.

## Faz 5 — Müşteri deneyimi ve arama ✅ (2026-10-25, rapor: phases/PHASE_05.md)
search_vector + trigger migration. `searchService`. `/`, `/categories/[slug]`, `/search`, `/products/[slug]` (teklif tablosu, fiyat geçmişi grafiği, "yeterli veri yok" durumu), `/favorites`, `/compare`. Özellik filtreleri (CategoryAttribute.isFilterable). Responsive kontrolü.
**Testler:** Türkçe normalizasyon (`şarj`/`sarj`, `İ`/`i`), filtre doğruluğu, sonuç olmadığında boş durum, karşılaştırmada eksik özelliğin "—" olarak gösterilmesi.

## Faz 6 — Sepet, checkout, sipariş ✅ (2026-10-25, rapor: phases/PHASE_06.md)
Cart, CartItem, Order, OrderItem, Payment. `cartService`, `checkoutService` (ADR-007), `orderService`. `/cart`, `/checkout` (adres seçimi + demo ödeme seçimi), `/orders`, `/orders/[id]`, `/admin/orders` (durum güncelleme).
**Testler:** sunucu tarafı toplam hesabı, pasif teklifin reddi, stok yetersizliği, başarısız ödemede stoğun değişmemesi, idempotency, paralel son stok, snapshot'ın fiyat değişiminden etkilenmemesi, başka kullanıcının siparişinin 404 dönmesi.

## Faz 7 — Normalizasyon motoru ✅ (2026-10-25, rapor: phases/PHASE_07.md)
`src/server/normalization/`: sözlük (Attribute + AttributeAlias seed), metin normalizasyonu, değer/birim ayrıştırıcı, birim dönüşüm tablosu, kategori bağlamı doğrulaması, güven puanı, pipeline. RawAttributeInput + NormalizationResult. Admin ürün formunda ham özellik girişi → önizleme. `/admin/normalization` inceleme kuyruğu (onayla, reddet, düzelt).
**Testler:** `tests/fixtures/normalization-dataset.json` (en az 100 örnek, pozitif ve ret durumları dahil). Başarı oranı raporu betiği (`npm run eval:normalization`).

## Faz 8 — LLM ve asistan ✅ sağlayıcı adaptörü hariç (2026-10-25, rapor: phases/PHASE_08.md)
**Ön koşul:** Kullanıcı sağlayıcıyı seçer ve anahtarı `.env`'e kendisi ekler. Anahtar olmadan da yapılacaklar: adaptör arayüzü, `DisabledAIProvider`, sahte (fake) sağlayıcıyla testler.
AIProvider + seçilen sağlayıcı adaptörü, zaman aşımı/yeniden deneme/hata eşlemesi. `parseNaturalLanguageSearch`, `normalizeAttributeWithAI`, asistan araçları, `/assistant` (akışlı yanıt, araç sonuçlarından ürün kartları). Oran sınırı.
**Testler:** fake provider ile araç çağrısı akışı, geçersiz LLM çıktısının reddedilmesi, sözlükte olmayan anahtarın reddedilmesi, AI kapalıyken aramanın çalışması, build çıktısında anahtar sızıntısı kontrolü.

## Faz 9 — Raporlar ve operasyon ✅ (2026-10-25, rapor: phases/PHASE_09.md)
`/admin` dashboard metrikleri, `/admin/reports` (tarih aralığı: sn/users` (rol yönetimi, engelleme), `/admin/audit-logs`. CSV diparişler, kategori dağılımı, stok, fiyat değişimleri, ödeme simülasyonu sonuçları), `/admiışa aktarma (hassas veri olmadan).
**Testler:** metriklerin bilinen seed verisiyle eşleşmesi, admin olmayan kullanıcının reddedilmesi, CSV kaçışlama.

## Faz 10 — Test, güvenlik, teslim ✅ (2026-10-25, rapor: phases/PHASE_10.md)
Playwright E2E (ana senaryo + 5 ek senaryo). Güvenlik incelemesi (SECURITY.md tablosu tek tek kontrol edilir). Erişilebilirlik kontrolü (klavye, kontrast). Build. README, TESTING.md, bilinen eksikler listesi, yedekleme ve sıfırlama talimatları. `docs/phases/PHASE_10.md` içinde nihai teslim kontrol listesi.

## Eksik bilgi / bağımlılık takibi
| Bilgi | Gerektiği faz | Durum |
|---|---|---|
| Node.js LTS kurulumu | 1 | ✓ Node 24.22.1 / npm 11.19.1 (winget, 2026-10-24) |
| PostgreSQL | 1 | ✓ PostgreSQL 18.6, Windows servisi `postgresql-x64-18`, port 5432, locale `tr-TR` (Docker kullanılmadı) |
| Proje konumu (OneDrive dışı önerilir) | 1 | Kullanıcı kararı bekleniyor |
| AUTH_SECRET | 2 | Kurulumda yerelde üretilecek |
| Demo hesap parolaları | 2 | Kullanıcı `.env`'e yazacak |
| LLM sağlayıcı + model + anahtar | 8 | Kullanıcı kararı bekleniyor. Bu karar verilene kadar AI kapalı, kural tabanlı mod çalışıyor (ADR-023) |
| Ürün görselleri | 3 | Placeholder kullanılacak |
