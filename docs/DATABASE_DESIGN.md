# Veritabanı Tasarımı

PostgreSQL + Prisma (ADR-002). Bu belge mantıksal tasarımdır. Kesin şema `prisma/schema.prisma` dosyasıdır ve fazlara göre aşamalı olarak eklenir. Tablo adları `snake_case` (Prisma `@@map`), model adları `PascalCase`.

**Genel kurallar**
- Birincil anahtar: `id String @id @default(cuid())`. Sipariş için ek olarak insan tarafından okunabilir `orderNumber`.
- Zaman damgaları: `createdAt`, `updatedAt` (`timestamptz`).
- Para: `Decimal @db.Decimal(12,2)` + `currency String @db.Char(3) @default("TRY")`.
- Miktarlar: `Int` + `CHECK (>= 0)` veya `CHECK (> 0)` (migration SQL'inde).
- Finansal/geçmiş kayıtlar silinmez. Katalog kayıtları `status` / `isActive` ile arşivlenir.
- Silme davranışı: geçmişi tutan ilişkilerde `onDelete: Restrict`, sahiplik ilişkilerinde (adres → kullanıcı, sepet kalemi → sepet) `Cascade`.

## 1. ER özeti

```mermaid
erDiagram
  User ||--o{ Address : has
  User ||--o| Cart : owns
  User ||--o{ Order : places
  User ||--o{ Favorite : marks
  User }o--o| Seller : "member of (SELLER)"
  Category ||--o{ Category : parent
  Category ||--o{ Product : contains
  Brand ||--o{ Product : makes
  Product ||--|{ ProductVariant : has
  Product ||--o{ ProductImage : has
  Category ||--o{ CategoryAttribute : defines
  Attribute ||--o{ CategoryAttribute : "used in"
  Attribute ||--o{ AttributeAlias : "known as"
  ProductVariant ||--o{ ProductAttributeValue : has
  Attribute ||--o{ ProductAttributeValue : typed
  Seller ||--o{ SellerListing : offers
  ProductVariant ||--o{ SellerListing : "offered as"
  SellerListing ||--|| Inventory : stock
  Inventory ||--o{ InventoryMovement : log
  SellerListing ||--o{ PriceHistory : log
  Cart ||--o{ CartItem : contains
  SellerListing ||--o{ CartItem : ""
  Order ||--|{ OrderItem : contains
  Order ||--o{ Payment : paid_by
  SellerListing ||--o{ OrderItem : "snapshot of"
  RawAttributeInput ||--o{ NormalizationResult : attempts
```

## 2. Kullanıcı ve erişim

**User** (Better Auth tablosu, alanlar genişletilmiş)
| Alan | Tür | Not |
|---|---|---|
| id, email (unique), emailVerified, name, image | | Better Auth |
| role | enum `Role { CUSTOMER, SELLER, ADMIN }` default `CUSTOMER` | kayıtta istemciden alınmaz |
| sellerId | String? FK → Seller | **Faz 3'te eklenecek** (Seller modeli o fazda geliyor). `role = SELLER` iken zorunlu (servis kuralı + CHECK). Bu nedenle Faz 2'de `changeUserRole` SELLER atamasını reddediyor |
| banned | Boolean default false | admin engelleyebilir |
| phone | String? | |

CHECK (Faz 3): `(role = 'SELLER') = (seller_id IS NOT NULL)`. Bu kısıtla satıcı rolü ile satıcı bağlantısı her zaman tutarlı kalır. Kısıt eklenmeden önce seed'deki demo satıcı kullanıcısı bir Seller kaydına bağlanacak.

Faz 2'de uygulanan ek kısıtlar: `email = lower(email)` CHECK'i ve varsayılan adres için kısmi unique indeks (`address_one_default_per_user`).

**Session, Account, Verification:** Better Auth standart tabloları. Parola hash'i `Account.password` alanında tutulur.

**Address**: `userId` FK (Cascade), `title`, `fullName`, `phone`, `city`, `district`, `neighborhood?`, `line`, `postalCode?`, `isDefault`. Kısmi unique indeks: kullanıcı başına en fazla bir `isDefault = true`.

## 3. Katalog

**Category**: `name`, `slug` unique, `parentId?` (self FK, Restrict), `sortOrder`, `isActive`.
**Brand**: `name` unique, `slug` unique, `isActive`.
**Product**: `name`, `slug` unique, `description` (text), `categoryId` FK, `brandId` FK, `status` enum `DRAFT | PUBLISHED | ARCHIVED`, `warrantyMonths Int?`, `searchText` (katlanmış metin) ve `searchVector` (tsvector, `Unsupported`); ikisi de trigger ile güncellenir (ADR-020). İndeks: `(categoryId, status)`, `(brandId)`, GIN(`search_vector`), GIN trigram(`search_text`).
**ProductVariant**: `productId` FK (Cascade yalnızca DRAFT ürünler için, servis kuralı. Teklifi olan varyant silinemez, Restrict), `sku` unique, `name` (ör. "16 GB / 512 GB · Gri"), `isDefault`, `isActive`.
**ProductImage**: `productId`, `url`, `alt`, `sortOrder`, `isPlaceholder Boolean`.

**Attribute** (kanonik özellik sözlüğü)
| Alan | Not |
|---|---|
| key unique | `ram`, `storage_capacity`, `cpu_model`, `screen_size`, `color`, `weight`, `energy_class` |
| label | arayüz etiketi (Türkçe) |
| dataType | enum `NUMBER, TEXT, BOOLEAN, ENUM` |
| unitFamily | `DATA_SIZE`, `LENGTH`, `MASS`, `NONE` … |
| canonicalUnit | `GB`, `inch`, `kg` … |
| allowedValues | Json? (ENUM için) |

**CategoryAttribute**: `(categoryId, attributeId)` unique, `isFilterable`, `isRequired`, `sortOrder`. Hangi özelliğin hangi kategoride geçerli olduğunu belirler. Normalizasyonun "bağlam" bilgisi buradan gelir.

**AttributeAlias**: `alias` (normalize edilmiş metin), `attributeId`, `categoryId?` (null = her kategoride geçerli). Unique `(alias, categoryId)`.

**ProductAttributeValue**: `(variantId, attributeId)` unique, `valueNumber Decimal(14,4)?`, `valueText?`, `valueBool?`, `displayValue`, `normalizationResultId?` (hangi normalizasyon kaydından geldiği). CHECK: tam olarak bir değer sütunu dolu olmalı. İndeks: `(attributeId, valueNumber)`, `(attributeId, valueText)` (filtreleme için).

## 4. Satıcı, teklif, stok, fiyat

**Seller**: `name`, `slug` unique, `taxNumber?`, `contactEmail`, `status` enum `ACTIVE | SUSPENDED`, `createdById` (admin). İleride başvuru akışı için `status`'e `PENDING` eklenebilir.

**SellerListing**
| Alan | Not |
|---|---|
| sellerId, variantId | FK; unique `(sellerId, variantId)`: satıcı başına varyant için bir teklif |
| sellerSku | String?, unique `(sellerId, sellerSku)` |
| price | Decimal(12,2), CHECK `> 0` |
| currency | Char(3) default TRY |
| status | enum `ACTIVE | PAUSED | ARCHIVED` |
| İndeks | `(variantId, status, price)` (en düşük fiyat sorgusu) |

**Inventory**: `listingId` unique FK, `quantity Int` CHECK `>= 0`, `lowStockThreshold Int default 5` CHECK `>= 0`, `updatedAt`.

**InventoryMovement** (append-only)
| Alan | Not |
|---|---|
| inventoryId | FK |
| delta | Int, CHECK `<> 0` |
| quantityAfter | Int, CHECK `>= 0` |
| reason | enum `INITIAL, RESTOCK, MANUAL_ADJUSTMENT, SALE, RETURN, CORRECTION` |
| actorId | User FK? (sistem işlemlerinde null) |
| orderId | Order FK? (SALE/RETURN) |
| note | String? |

**PriceHistory** (append-only, UPDATE/DELETE engelleyen trigger var)
| Alan | Not |
|---|---|
| listingId | FK Restrict |
| price | Decimal(12,2), yeni fiyat |
| previousPrice | Decimal(12,2)? (ilk kayıtta null) |
| currency | Char(3) |
| source | enum `INITIAL, MANUAL, BULK_IMPORT, SEED` |
| changedById | User FK? |
| changedAt | timestamptz default now(), indeks `(listingId, changedAt)` |

**Ürün grafiği (Faz 4, `priceHistoryService.getProductPriceHistory` + `src/lib/price-series.ts`):** Her aktif varyant için, o varyantın şu an `ACTIVE` olan tekliflerinin `PriceHistory` kayıtları okunur. Son 365 günün kayıtlarına, pencere açıldığında yürürlükte olan fiyatı vermek için her teklifin pencere öncesindeki son kaydı eklenir. Bu kayıtlardan "en düşük teklif fiyatı" basamak serisi üretilir: her teklifin fiyatı bir sonraki kaydına kadar geçerli sayılır ve yalnızca minimum değiştiğinde nokta eklenir. Ara değer üretilmez (interpolasyon yok). Fiyatlar Decimal metin olarak taşınır.

**Bilinen basitleştirme:** Teklif durum değişiklikleri (ACTIVE → PAUSED/ARCHIVED) tarihlenmiyor. Bu yüzden duraklatılan bir teklif geçmiş seriden de tamamen çıkar ve grafik "bugün aktif olan tekliflerin geçmişini" gösterir. Tam doğruluk gerekirse durum geçmişi tablosu eklenmelidir.

## 5. Sepet, sipariş, ödeme

**Cart**: `userId` unique.
**CartItem**: `cartId` (Cascade), `listingId`, `quantity` CHECK `> 0 AND <= 99`, unique `(cartId, listingId)`. Fiyat **saklanmaz**, her zaman güncel tekliften okunur.

**Order**
| Alan | Not |
|---|---|
| orderNumber | unique, ör. `SM-20261024-000123` |
| userId | FK Restrict |
| status | enum `PENDING_PAYMENT, PAID, PAYMENT_FAILED, PREPARING, SHIPPED, DELIVERED, CANCELLED` |
| idempotencyKey | unique `(userId, idempotencyKey)` |
| subtotal, shippingTotal, total | Decimal(12,2), CHECK `>= 0`, `total = subtotal + shippingTotal` |
| currency | Char(3) |
| shippingAddress | Json (adres snapshot'ı; adres sonradan değişse de sipariş etkilenmez) |
| placedAt, paidAt? | |

**OrderItem**: `orderId`, `listingId?` (SetNull değil, Restrict, çünkü teklifler silinmez), snapshot alanları `productName`, `variantName`, `brandName`, `sellerName`, `sku`, `unitPrice`, `quantity` CHECK `> 0`, `lineTotal` CHECK `= unitPrice * quantity`.

**Payment**: `orderId`, `status` enum `SUCCESS | FAILED`, `amount`, `currency`, `provider` sabit `'SIMULATED'`, `failureReason?` (ör. `INSUFFICIENT_FUNDS_SIMULATED`), `createdAt`. Kart verisi alanı **yoktur**.

## 6. Favoriler
**Favorite**: `(userId, productId)` unique. Karşılaştırma istemcide tutulur (ADR-009).

## 7. Normalizasyon ve denetim

**RawAttributeInput**: `variantId?`, `categoryId?`, `rawName`, `rawValue`, `source` (`ADMIN_FORM | IMPORT | SEED`), `createdById?`, `createdAt`. Ham veri **hiç değiştirilmez**.

**NormalizationResult**
| Alan | Not |
|---|---|
| rawInputId | FK |
| attributeId? | eşleşen kanonik özellik (null = tanınmadı) |
| valueNumber?, valueText?, unit?, displayValue? | |
| method | enum `RULE, AI, MANUAL` |
| ruleId? | ör. `ram.unit.mb_to_gb` |
| confidence | Decimal(3,2) 0–1 |
| status | enum `AUTO_ACCEPTED, NEEDS_REVIEW, APPROVED, REJECTED` |
| reviewedById?, reviewedAt?, reviewNote? | |
| aiRawResponse? | Json, yalnızca AI yönteminde ve doğrulamadan önceki ham çıktı (denetim için) |

**AuditLog** (Faz 2'de uygulandı): `actorId?`, `action` (ör. `seller.create`, `user.role.change`, `price.change`, `access.denied`), `entityType`, `entityId?`, `metadata Json` (yalnızca kimlik, enum ve sayı. Parola, token, e-posta, adres içermez), `createdAt`.
- Append-only: `forbid_row_mutation()` trigger'ı UPDATE ve DELETE işlemlerini reddediyor (SQLSTATE P0001). Aynı fonksiyon ileride `price_history` ve `inventory_movement` için kullanılacak.
- `actorId` FK'si **Restrict**. `SetNull` bir UPDATE gerektirir ve append-only trigger buna izin vermez. Audit geçmişi olan kullanıcı silinmez, engellenir (`banned`).
- IP adresi kişisel veri olduğu için MVP'de saklanmıyor.

**AIConversation / AIMessage:** MVP'de **oluşturulmuyor** (gizlilik ve kapsam). İhtiyaç olursa Faz 8'de yeniden değerlendirilecek.

## 8. Elle yazılacak SQL (migration'lara eklenecek)
1. CHECK kısıtları (yukarıda belirtilenler).
2. `price_history` ve `inventory_movement` için `BEFORE UPDATE OR DELETE` → `RAISE EXCEPTION` trigger'ı.
3. `CREATE EXTENSION IF NOT EXISTS unaccent; pg_trgm;`
4. `product.search_vector` sütunu, GIN indeksi ve güncelleme trigger'ı (ürün adı, marka, kategori).
5. Varsayılan adres için kısmi unique indeks.

## 9. Eş zamanlılık
- Stok düşümü yalnızca koşullu `UPDATE … WHERE quantity >= n` ile yapılır. Önce okuyup sonra yazma (read-then-write) **kullanılmaz**.
- Fiyat güncellemesinde `previousPrice` değerinin doğru olması için teklif satırı `SELECT … FOR UPDATE` ile kilitlenir.
- Checkout transaction'ı `ReadCommitted` seviyesinde çalışır. Tutarlılık koşullu güncellemeler ve kısıtlarla sağlanır.
- Entegrasyon testi: aynı son stok için paralel 10 checkout → yalnızca stok kadar başarılı sipariş, `quantity >= 0`.

## 10. Migration, seed, sıfırlama
- Geliştirmede `prisma migrate dev`, testte `prisma migrate deploy` kullanılır.
- Uygulanmış migration dosyaları düzenlenmez. Değişiklik yeni bir migration olarak eklenir.
- Seed betiği idempotenttir (upsert). Demo kullanıcı parolaları `.env` içindeki `SEED_ADMIN_PASSWORD` gibi değişkenlerden okunur ve koda gömülmez. `NODE_ENV=production` iken demo hesapları oluşturulmaz.
- Veritabanını sıfırlama (`prisma migrate reset`) **verileri siler**. Bu komut yalnızca kullanıcının açık talimatıyla veya test veritabanında çalıştırılır.
- Yedekleme: `pg_dump -Fc` (README'de komutlarla belgelenecek).
