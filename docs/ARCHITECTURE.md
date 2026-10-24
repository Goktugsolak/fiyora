# Mimari

## 1. Genel görünüm

```text
┌──────────────────────── Tarayıcı ────────────────────────┐
│ React Server Components (HTML) + Client Components       │
│ (form, sepet etkileşimi, karşılaştırma, grafik, asistan)  │
└───────────────┬──────────────────────────┬───────────────┘
                │ Server Actions           │ Route Handlers (/api/*)
                ▼                          ▼
┌──────────────── Next.js sunucusu (tek süreç) ─────────────┐
│  Giriş katmanı:  app/**/actions.ts   app/api/**/route.ts  │
│     │  (oturum çöz → Zod ile girdi doğrula → servis çağır)│
│     ▼                                                      │
│  Servis katmanı: src/server/services/*                     │
│     │  (iş kuralları + yetki kontrolü + transaction)       │
│     ├──► src/server/db (Prisma Client) ───► PostgreSQL     │
│     ├──► src/server/normalization (saf fonksiyonlar)       │
│     └──► src/server/ai (AIProvider adaptörü) ──► LLM API   │
└────────────────────────────────────────────────────────────┘
```

**Kural:** Server Components okumaları da servis katmanı üzerinden yapar. Sayfa bileşenlerinde doğrudan `prisma.*` çağrısı yapılmaz.

## 2. Katmanlar ve sorumluluklar

| Katman | Konum | Sorumluluk | Yasak |
|---|---|---|---|
| Sayfa/UI | `src/app/**/page.tsx`, `src/components/**` | Görüntüleme, kullanıcı etkileşimi | Prisma, iş kuralı, yetki kararı |
| Giriş noktası | `actions.ts`, `route.ts` | Oturumu `Actor`'a çevirmek, Zod ile doğrulamak, servisi çağırmak, hatayı kullanıcıya uygun mesaja çevirmek | İş kuralı |
| Servis | `src/server/services/*.ts` | İş kuralı, yetki, transaction | HTTP/React bilgisi |
| Veri erişimi | `src/server/db/` | Prisma istemcisi, raw SQL yardımcıları | İş kuralı |
| Alan mantığı | `src/lib/` (`money.ts`, `search-text.ts`) ve `src/server/normalization/` | Saf, test edilebilir fonksiyonlar | G/Ç (I/O) |
| AI | `src/server/ai/` | Sağlayıcı adaptörü, prompt'lar, araçlar, çıktı şemaları | Doğrudan DB yazma |

## 3. Klasör yapısı (planlanan)

```text
bitirme-odevi/
├── README.md, .env.example, .gitignore
├── scripts/db-setup.ps1          # yerel PostgreSQL'de rol + dev/test veritabanları
├── docs/                         # bu belgeler + phases/PHASE_XX.md
├── messages/tr.json              # arayüz metinleri (next-intl)
├── prisma/
│   ├── schema.prisma
│   ├── migrations/               # Prisma + elle eklenmiş SQL (CHECK, trigger, tsvector)
│   └── seed/                     # index.ts, catalog.ts, users.ts
├── public/placeholders/
├── src/
│   ├── app/
│   │   ├── (shop)/               # müşteri arayüzü: /, /search, /products/[slug], /cart …
│   │   ├── (auth)/               # /login, /register, /forgot-password
│   │   ├── (account)/            # /profile, /addresses, /orders …
│   │   ├── admin/                # admin paneli (ayrı layout)
│   │   └── api/                  # health, assistant (stream), search
│   ├── components/
│   │   ├── ui/                   # shadcn tabanlı temel bileşenler
│   │   ├── shop/, admin/, charts/
│   ├── lib/                      # money, format, search-text, utils (istemci + sunucu)
│   ├── server/
│   │   ├── auth/                 # better-auth yapılandırması, getActor(), permissions.ts
│   │   ├── db/                   # prisma client
│   │   ├── services/             # catalog, listing, pricing, inventory, cart, checkout,
│   │   │                         # order, favorite, user, seller, report, audit, search
│   │   ├── normalization/        # dictionary, units, rules, pipeline
│   │   └── ai/                   # provider.ts, providers/*, tools/*, schemas.ts
│   ├── validators/               # paylaşılan Zod şemaları
│   └── types/
└── tests/
    ├── unit/                     # money, units, normalization, permissions, filters
    ├── integration/              # servisler + gerçek test DB
    ├── e2e/                      # Playwright
    └── fixtures/normalization-dataset.json
```

## 4. Temel veri akışları

### 4.1 Kimlik ve yetki
1. Better Auth oturum çerezini doğrular → `getActor()` → `{ userId, role, sellerId } | null`.
2. Giriş noktası `Actor`'ı servise geçirir.
3. Servis `requireRole(actor, 'ADMIN')`, `assertOwnsOrder(actor, order)` gibi kontrolleri yapar. Başarısız olursa `ForbiddenError` fırlatır. Kritik retler `AuditLog`'a yazılır.
4. `src/proxy.ts` (Next.js 16'da eski adıyla middleware) yalnızca `/admin` ve hesap sayfalarına girişi kolaylaştırmak için yönlendirme yapar. Asıl kontrol servistedir.

### 4.2 Fiyat değişikliği
`pricingService.changePrice(actor, listingId, newPrice)` → yetki (ADMIN veya teklifin sahibi SELLER) → transaction: `SellerListing.price` güncellemesi + `PriceHistory` INSERT (`previousPrice`, `price`, `changedById`, `source=MANUAL`) + gerekirse `AuditLog`.

### 4.3 Stok değişikliği
`inventoryService.adjust(actor, listingId, delta, reason, note)` → transaction: koşullu UPDATE (`quantity + delta >= 0`) + `InventoryMovement` INSERT (`quantityAfter`, `actorId`, `reason`). Etkilenen satır yoksa → `InsufficientStockError`.

### 4.4 Checkout (ADR-007)
```text
POST checkout(addressId, idempotencyKey, simulatedOutcome)
 ├─ aynı (userId, idempotencyKey) siparişi var mı? → varsa onu döndür
 └─ TRANSACTION
     ├─ sepet kalemlerini teklif/varyant/ürün/satıcıyla oku
     ├─ teklif ACTIVE mi, ürün yayında mı, miktar > 0 mı → değilse hata
     ├─ fiyatları DB'den al, toplamı money.ts ile hesapla
     ├─ Order(PENDING_PAYMENT) + OrderItem snapshot'ları (ad, varyant, satıcı, sku, birim fiyat)
     ├─ ödeme simülasyonu
     │   ├─ SUCCESS → her kalem için koşullu stok düşümü (0 satır → ROLLBACK, "stok yetersiz")
     │   │            InventoryMovement(SALE), Payment(SUCCESS), Order→PAID, sepeti boşalt
     │   └─ FAILED  → Payment(FAILED, failureReason), Order→PAYMENT_FAILED, stok ve sepet değişmez
     └─ COMMIT
```

### 4.5 Arama
1. `/search?q=…&brand=…&min=…` → `searchFiltersSchema` (Zod) doğrulaması.
2. AI etkinse ve sorgu serbest metinse: `parseNaturalLanguageSearch(q)` → LLM'den yapılandırılmış filtre → aynı Zod şemasıyla doğrulama → izinli özellik anahtarları sözlükte var mı kontrolü. AI yoksa veya başarısız olursa yalnızca metin araması yapılır.
3. `searchService.search(filters)` → parametreli SQL (FTS + trigram + özellik filtreleri + fiyat aralığı) → varyant düzeyinde eşleşme → ürün düzeyinde gruplama, en düşük aktif fiyat → sayfalama.

### 4.6 AI asistanı
1. İstemci son N mesajı gönderir (konuşma MVP'de veritabanında saklanmaz).
2. Sunucu: oturum (opsiyonel), oran sınırı, mesaj uzunluğu sınırı.
3. `AIProvider.chatWithTools(messages, tools)`. Araçlar: `searchProducts`, `getProductDetails`, `compareProducts`, `getPriceHistory`, `getStockStatus`. Hepsi salt okunurdur ve yalnızca yayındaki katalog verisini döndürür. Kullanıcıya ait veri (adres, sipariş) araçlara açık değildir.
4. Araç girdileri Zod ile doğrulanır, çıktılar servis katmanından gelir.
5. Yanıtta geçen ürünler araç sonuçlarındaki kimliklerle eşleştirilir. UI, ürün kartlarını modelin metninden değil araç sonucundan çizer.
6. Zaman aşımı/hata → kullanıcıya anlaşılır mesaj + normal aramaya bağlantı.

## 5. Hata modeli
`src/server/errors.ts`: `AppError` alt sınıfları `ValidationError`, `UnauthorizedError`, `ForbiddenError`, `NotFoundError`, `ConflictError`, `InsufficientStockError`, `AIUnavailableError`. Giriş noktaları bunları `{ ok: false, code, message }` biçimine çevirir. Beklenmeyen hatalar sunucu loguna yazılır, kullanıcıya genel bir mesaj gösterilir. Stack trace ve SQL ayrıntısı istemciye gönderilmez.

## 6. Ortamlar
| Ortam | Veritabanı | Not |
|---|---|---|
| development | `smartmarket_dev` | seed verisi |
| test | `smartmarket_test` | testler kendi verisini kurar; `prisma migrate reset` yalnızca bu DB'de otomatik çalışır |
| production | — | MVP'de yok; demo admin parolası üretimde reddedilir |

## 7. Ayrı servis gerekip gerekmediği
Şu an gerek yok. Şu durumlardan biri ölçülürse yeniden değerlendirilecek: AI istekleri web sunucusunu bloke ediyor, embedding üretimi için toplu iş gerekiyor veya arama gecikmesi kabul edilemez hale geliyor.
