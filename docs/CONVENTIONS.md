# SmartMarket AI — proje kuralları

Yapay zekâ destekli e-ticaret ve ürün karşılaştırma platformu (bitirme projesi). Kararlar: `docs/DECISIONS.md`. Plan: `docs/IMPLEMENTATION_PLAN.md`.

## Yığın

Next.js (App Router) · TypeScript strict · Tailwind + shadcn/ui · PostgreSQL + Prisma · Better Auth · next-intl (tr) · Zod · React Hook Form · Recharts · Vitest · Playwright.

## Çalışma protokolü

- Her faz için önce ilgili `docs/` belgesini ve mevcut kodu oku. Faz kapsamı dışına taşma.
- Faz sonunda `npm run lint`, `npm run typecheck`, `npm test` ve mümkünse `npm run build` çalıştır. Sonuçları `docs/phases/PHASE_XX.md` raporuna olduğu gibi yaz. Başarısız test, başarılı olarak raporlanmaz.
- Mimari kararı değiştirirsen `docs/DECISIONS.md`'ye yeni bir ADR ekle.
- Çalışan kodu gereksiz yere yeniden yazma.

## Mimari kurallar

- İş kuralları ve yetki kontrolleri `src/server/services/*` içinde. Server Action ve Route Handler yalnızca: oturum → `Actor`, Zod doğrulaması, servis çağrısı, hata eşlemesi.
- Sayfa ve bileşenlerde doğrudan `prisma` kullanma.
- Her servis fonksiyonu yetki kontrolünü kendisi yapar (`requireRole`, `assertOwns…`). UI'da buton gizlemek güvenlik değildir.
- Kullanıcıya ait kaynak sorgularında `userId` her zaman `where` içinde olmalı. Kaynak bulunamazsa 404 döner.
- Sunucuya özel modüller `import "server-only"` ile başlar.

## Veri kuralları

- Para: `Prisma.Decimal` + `src/lib/money.ts`. `number` ile para aritmetiği yapma. Para birimi varsayılanı TRY.
- Stok düşümü yalnızca koşullu `UPDATE … WHERE quantity >= n` ile ve transaction içinde yapılır. Her stok değişikliği bir `InventoryMovement` kaydı oluşturur.
- Fiyat değişikliği yalnızca `pricingService.changePrice` ile yapılır. `PriceHistory` append-only'dir.
- Checkout fiyatı ve toplamı sunucuda hesaplar. İstemciden fiyat alma. İdempotency anahtarı zorunlu.
- Uygulanmış migration'ları düzenleme, yeni migration ekle. `migrate reset` / drop işlemlerini yalnızca test DB'de veya proje sahibinin açık onayıyla çalıştır.
- Raw SQL için yalnızca `$queryRaw` / `$executeRaw` tagged template kullan. `…Unsafe` yasak.

## AI kuralları

- AI yalnızca `src/server/ai/` içinde, `AIProvider` arayüzü üzerinden kullanılır. Anahtar yoksa uygulama çalışmaya devam eder.
- LLM çıktısı her zaman Zod ile doğrulanır. LLM yalnızca sözlükte bulunan özellik anahtarlarını önerebilir.
- Asistan araçları salt okunurdur ve yalnızca yayındaki katalog verisine erişir.
- Sağlayıcı, model kimliği veya API anahtarı uydurma.

## UI kuralları

- Arayüz metinleri `messages/tr.json` içinde tutulur. Bileşenlere sabit Türkçe metin yazma.
- Tasarım token'larını kullan (renk ve boşluk için rastgele hex/px değer yazma). Ortak bileşenler `src/components/ui`.
- Her veri ekranında loading, empty ve error durumları bulunur.
- Arayüzde "demo" ifadesi kullanılmaz (canlıya geçiş, ADR-031). Temsilî görseller "Temsilî görsel" etiketini taşır.
- Gerçek ödeme sağlayıcısı bağlanana kadar ödeme ekranı ücret çekilmediğini açıkça belirtir ("Test ödemesi"). Kart alanı yoktur.

## Gizli bilgiler

- `.env` Git'e girmez. `.env.example` yalnızca placeholder içerir. Gizli değerleri terminale, loga veya belgelere yazma.
- `NEXT_PUBLIC_` önekiyle gizli değer tanımlama.

## Ortam

- Windows 11, PowerShell. README komutları hem PowerShell hem bash için yazılır.

## Next.js 16 notları


- Kod yazmadan önce ilgili kılavuzu `node_modules/next/dist/docs/` altından oku. Bu sürümün API'leri önceki sürümlerden farklı.
- `cacheComponents` açık: istek anında veri okuyan bileşenler `<Suspense>` içinde olmalı ve `await connection()` (veya `cookies()`/`headers()`) kullanmalı. Önbelleğe alınacak veride `"use cache"` + `cacheLife` kullanılır.
- Middleware'in yeni adı `src/proxy.ts`. Yalnızca yönlendirme için kullanılır, yetki sınırı değildir.
- Prisma istemcisi `getDb()` ile tembel (lazy) alınır (`src/server/db/client.ts`). Böylece `next build` `.env` olmadan da çalışır.
- Üretilen Prisma istemcisi: `@/generated/prisma/client` (Git'e girmez, `npm install` → `postinstall` ile üretilir).
- Admin sayfaları: senkron kabuk + `<Suspense>` içinde async içerik. İçerikte önce `getAdminViewer(path)` çağrılır, `null` dönerse `<AdminAccessDenied />` render edilir (`src/components/admin/admin-view.tsx`, ADR-019). Layout'ta yetki kontrolü yapma: layout ve sayfa paralel render edilir.
- Prisma `Decimal` değerleri istemci bileşenlerine string olarak (`toFixed(2)`) geçirilir.
- SELLER rolü yalnızca `sellerService.addSellerMember/removeSellerMember` ile değişir (DB CHECK: role SELLER ⇔ seller_id).
