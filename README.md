# Fiyora

Yapay zekâ destekli e-ticaret ve ürün karşılaştırma platformu (bitirme projesi).

> **Durum:** Faz 0–10 tamamlandı. LLM sağlayıcısı: Google Gemini (ücretsiz katman, ADR-026). Anahtar tanımlanmazsa uygulama kural tabanlı modda çalışır ve bunu arayüzde açıkça belirtir. Tüm ürün, satıcı ve fiyat verileri **demo** verisidir. **Gerçek ödeme alınmaz**, ödeme ekranı simülasyondur ve kart bilgisi istemez. Bilinen eksikler: `docs/phases/PHASE_10.md`.

## Özellikler

- **Katalog:** Kategori ağacı, marka, ürün ve varyant, ürün ile satıcı tekliflerinin ayrı modellenmesi, kategoriye özel teknik özellikler.
- **Arama ve karşılaştırma:** Metin araması, kategori/marka/fiyat/teknik özellik filtreleri, sıralama, en fazla 4 ürünü yan yana karşılaştırma, favoriler.
- **Stok ve fiyat:** Koşullu stok düşümü, her değişiklik için stok hareketi kaydı, append-only fiyat geçmişi ve grafiği.
- **Sepet ve sipariş:** Sunucuda hesaplanan toplamlar, idempotent checkout, simüle edilmiş başarılı/başarısız ödeme, sipariş anındaki fiyat ve ürün bilgisinin saklanması.
- **Normalizasyon:** Ham özellik değerlerini sözlük, birim dönüşümü ve güven puanıyla standart forma çeviren motor, yönetici inceleme kuyruğu.
- **Asistan:** Gemini ile katalog araçlarını kullanan alışveriş asistanı ve doğal dil araması. Anahtar yoksa doğal dil sorgularını filtrelere çeviren kural tabanlı okuyucu devreye girer.
- **Yönetim paneli:** Ürün, kategori, marka, satıcı, stok, fiyat, sipariş, kullanıcı (rol/engelleme), raporlar (CSV), denetim kayıtları.
- **Satıcı paneli:** Kendi tekliflerinin fiyat ve stok yönetimi.

## Mimari

Fiyora tek bir Next.js uygulamasıdır (modüler monolit, ADR-001). Tarayıcıdan gelen her istek aynı katmanlardan geçer: **giriş noktası → servis → veri**. Sayfa bileşenleri veritabanına doğrudan erişmez. Yetki kontrolü servis katmanında, tek yerde yapılır (ADR-004). Ayrıntılar: `docs/ARCHITECTURE.md`.

### Sistem görünümü

```mermaid
flowchart LR
    subgraph Client["🖥️ Tarayıcı"]
        RSC["Server Components<br/>(sunucuda üretilen HTML)"]
        CC["Client Components<br/>sepet · karşılaştırma · grafik · asistan"]
    end

    subgraph Server["⚙️ Next.js sunucusu (tek süreç)"]
        direction TB
        PX["proxy.ts<br/>iyimser yönlendirme"]
        subgraph Entry["Giriş katmanı"]
            SA["Server Actions<br/>actions.ts"]
            RH["Route Handlers<br/>/api/assistant · /api/auth<br/>/api/images · /api/health"]
        end
        subgraph Svc["Servis katmanı · src/server/services"]
            BL["İş kuralları + yetki + transaction"]
        end
        NORM["Normalizasyon<br/>saf fonksiyonlar"]
        AI["AI katmanı<br/>AIProvider adaptörü"]
        AUTH["Better Auth<br/>oturum · roller · misafir"]
        DBC["Prisma Client"]
    end

    PG[("🐘 PostgreSQL 18<br/>FTS · pg_trgm · trigger · CHECK")]
    LLM["☁️ Google Gemini<br/>OpenAI uyumlu uç nokta"]

    CC -- "form / buton" --> SA
    CC -- "fetch / NDJSON stream" --> RH
    RSC -- "okuma" --> BL
    PX -.-> Entry
    SA --> BL
    RH --> BL
    Entry -. "getActor()" .-> AUTH
    BL --> NORM
    BL --> AI
    BL --> DBC
    AUTH --> DBC
    DBC --> PG
    AI -- "HTTPS + API anahtarı (yalnızca sunucuda)" --> LLM
```

### Katmanlar

```mermaid
flowchart TB
    UI["<b>Sayfa / UI</b><br/>src/app/**/page.tsx · src/components<br/>Görüntüleme ve etkileşim"]
    EP["<b>Giriş noktası</b><br/>actions.ts · route.ts<br/>Oturum → Actor · Zod doğrulaması · hata → kullanıcı mesajı"]
    SV["<b>Servis</b><br/>src/server/services<br/>İş kuralı · yetki · transaction"]
    DA["<b>Veri erişimi</b><br/>src/server/db<br/>Prisma · parametreli raw SQL"]
    DM["<b>Alan mantığı</b><br/>src/lib · src/server/normalization<br/>Saf, I/O içermeyen fonksiyonlar"]
    AIL["<b>AI</b><br/>src/server/ai<br/>Adaptör · prompt · salt okunur araçlar"]

    UI --> EP --> SV
    SV --> DA
    SV --> DM
    SV --> AIL
    AIL -- "araçlar servisleri çağırır" --> SV
```

| Katman | Yapar | Yapmaz |
| --- | --- | --- |
| Sayfa / UI | Görüntüleme, etkileşim | Prisma, iş kuralı, yetki kararı |
| Giriş noktası | Oturumu `Actor`'a çevirir, Zod ile doğrular, servisi çağırır | İş kuralı |
| Servis | İş kuralı, yetki, transaction | HTTP / React bilgisi |
| AI | Sağlayıcı adaptörü, araçlar, çıktı şemaları | Veritabanına yazma |

### Veri modeli (özet)

Bir ürün kataloğa **bir kez** girer. Her satıcı, ürünün bir varyantı için kendi **teklifini** (fiyat + stok) verir (ADR-005). Fiyat, stok ve denetim geçmişi tabloları **append-only**'dir: UPDATE ve DELETE işlemlerini bir PostgreSQL trigger'ı reddeder.

```mermaid
erDiagram
    CATEGORY ||--o{ CATEGORY : "alt kategori"
    CATEGORY ||--o{ PRODUCT : "içerir"
    BRAND ||--o{ PRODUCT : "üretir"
    PRODUCT ||--|{ PRODUCT_VARIANT : "varyantları"
    PRODUCT_VARIANT ||--o{ PRODUCT_ATTRIBUTE_VALUE : "teknik özellik"
    SELLER ||--o{ SELLER_LISTING : "teklif verir"
    PRODUCT_VARIANT ||--o{ SELLER_LISTING : "satılır"
    SELLER_LISTING ||--|| INVENTORY : "stok"
    INVENTORY ||--o{ INVENTORY_MOVEMENT : "append-only"
    SELLER_LISTING ||--o{ PRICE_HISTORY : "append-only"
    USER ||--o| CART : "sahip"
    CART ||--o{ CART_ITEM : "içerir"
    SELLER_LISTING ||--o{ CART_ITEM : ""
    USER ||--o{ ORDER : "verir"
    ORDER ||--|{ ORDER_ITEM : "anlık görüntü"
    ORDER ||--o{ PAYMENT : "simüle"

    SELLER_LISTING {
        decimal price "NUMERIC(12,2), CHECK > 0"
        enum status "ACTIVE | PAUSED | ARCHIVED"
    }
    INVENTORY {
        int quantity "CHECK >= 0"
    }
    ORDER {
        string idempotencyKey "UNIQUE(userId, key)"
        json shippingAddress "adres anlık görüntüsü"
    }
    ORDER_ITEM {
        string productName "sipariş anındaki ad"
        decimal unitPrice "sipariş anındaki fiyat"
    }
```

## Veri akışları

### 1. Sipariş (checkout): tek transaction, koşullu stok düşümü

Sipariş, ödeme simülasyonu ve stok düşümü **tek bir transaction** içinde yapılır (ADR-007). İstemciden fiyat alınmaz. Stok, "önce oku, sonra yaz" yöntemiyle değil, koşullu `UPDATE` ile düşülür. Bu sayede eş zamanlı siparişlerde stok hiçbir zaman negatife inmez.

```mermaid
sequenceDiagram
    autonumber
    actor U as Kullanıcı
    participant B as Tarayıcı
    participant A as Server Action
    participant S as checkout servisi
    participant DB as PostgreSQL

    U->>B: "Siparişi ver"
    B->>A: addressId, idempotencyKey (UUID), simulatedOutcome
    Note over B,A: Girdide fiyat alanı yok
    A->>A: getActor() + Zod
    A->>S: checkout(actor, input)
    S->>DB: Bu anahtarla sipariş var mı?
    alt Aynı anahtar daha önce kullanılmış (çift tıklama)
        DB-->>S: mevcut sipariş
        S-->>B: aynı siparişi döndür
    else Yeni istek
        S->>DB: BEGIN
        S->>DB: SELECT … FROM seller_listing … FOR SHARE (id sırasıyla)
        S->>DB: Güncel fiyatları oku → toplamı Decimal ile hesapla
        S->>DB: INSERT order (PENDING_PAYMENT) + order_item anlık görüntüleri
        alt Ödeme başarılı
            loop Her sepet kalemi
                S->>DB: UPDATE inventory SET quantity = quantity - n<br/>WHERE listing_id = X AND quantity >= n
                alt 0 satır etkilendi
                    DB-->>S: stok yetersiz
                    S->>DB: ROLLBACK (hiçbir şey kaydedilmez)
                end
                S->>DB: INSERT inventory_movement (SALE)
            end
            S->>DB: Payment SUCCESS · Order → PAID · sepeti boşalt
        else Ödeme başarısız
            S->>DB: Payment FAILED · Order → PAYMENT_FAILED
            Note over S,DB: Stok ve sepet değişmez
        end
        S->>DB: INSERT audit_log
        S->>DB: COMMIT
        S-->>B: orderNumber, status
    end
```

| Risk | Önlem |
| --- | --- |
| Son ürünü iki kişinin aynı anda alması | Koşullu `UPDATE … WHERE quantity >= n` + `CHECK (quantity >= 0)` |
| Çift tıklama / yeniden gönderme | `UNIQUE(userId, idempotencyKey)` |
| İstemcinin fiyatı değiştirmesi | Fiyat ve toplam yalnızca veritabanından, transaction içinde |
| Sonradan değişen fiyat veya adres | `OrderItem` ve `shippingAddress` anlık görüntüsü |

### 2. Arama

```mermaid
flowchart LR
    Q["/search?q=…&brand=…&min=…"] --> Z["Zod<br/>sorgu ≤ 100 karakter<br/>sayfa ≤ 1000"]
    Z --> D{"Kategori ve özellik<br/>sözlükte var mı?"}
    D -- "bilinmeyen" --> X["filtre atılır"]
    D -- "geçerli" --> SQL
    X --> SQL
    subgraph SQL["Parametreli SQL ($queryRaw)"]
        direction TB
        T1["Full-text: tsvector + GIN<br/>(ön ek eşleşmesi)"]
        T2["Yazım hatası: pg_trgm<br/>word_similarity ≥ 0.5"]
        T3["Alt kategoriler:<br/>WITH RECURSIVE"]
        T4["Özellik ve fiyat filtreleri<br/>varyant düzeyinde"]
    end
    SQL --> G["Ürün düzeyinde gruplama<br/>en düşük aktif teklif fiyatı"]
    G --> R["Sıralama · sayfalama · filtre seçenekleri"]
    R --> UI["Sonuç kartları"]
```

Sonuç bulunamayan sorgularda yazım düzeltmesi önerilir. AI açıksa serbest metin ("30 bin TL altı telefon") filtrelere çevrilir. Bu filtreler de **aynı Zod şemasından ve aynı sözlük kontrolünden** geçer.

### 3. AI alışveriş asistanı (tool calling)

Model veritabanına doğrudan erişmez. Yalnızca **salt okunur araçları** çağırabilir: `search_products`, `get_product_details`, `compare_products`, `get_price_history`, `get_stock_status`. Ürün kartları modelin metninden değil, **araç sonuçlarından** çizilir. Bu sayede model ürün veya fiyat uyduramaz.

```mermaid
sequenceDiagram
    autonumber
    actor U as Kullanıcı
    participant W as Asistan widget'ı
    participant R as /api/assistant
    participant AS as runAssistant
    participant G as Gemini
    participant T as Araçlar (salt okunur)
    participant S as Servisler + DB

    U->>W: "16 GB RAM'li, 40 bin altı laptop?"
    W->>R: POST son ≤12 mesaj (+ ürün sayfası bağlamı)
    R->>R: Zod (≤2000 karakter) + token bucket (10/dk)
    R-->>W: NDJSON stream açılır
    R->>AS: runAssistant(request, emit)
    alt AI yapılandırılmış
        AS-->>W: {type: "mode", mode: "ai"}
        loop En fazla 4 tur
            AS->>G: sistem prompt'u + katalog sözlüğü + mesajlar + araç tanımları
            G-->>AS: araç çağrısı veya metin
            opt Araç çağrısı
                AS->>T: runTool(ad, girdi) → Zod doğrulaması
                T->>S: searchProducts / getPublishedProduct …
                S-->>T: yayındaki katalog verisi
                T-->>AS: sonuç (+ ürün kartları)
            end
        end
        AS-->>W: text_delta … text, products (araç sonuçlarından)
    else Anahtar yok / kota / zaman aşımı
        AS-->>W: {type: "mode", mode: "rules"}
        AS->>S: Kural tabanlı sorgu okuyucu → katalog araması
        AS-->>W: anlaşılan filtreler + ürünler + "normal aramada aç" bağlantısı
    end
    AS-->>W: {type: "done"}
```

Konuşmalar veritabanında saklanmaz. API anahtarı yalnızca sunucuda okunur (`server-only`). `npm run check:secrets` derleme çıktısında anahtar sızıntısı olup olmadığını tarar.

### 4. Kimlik doğrulama ve yetki

```mermaid
flowchart TB
    REQ["İstek"] --> PX{"proxy.ts<br/>oturum çerezi var mı?"}
    PX -- "yok (korumalı sayfa)" --> LOGIN["/login?next=…"]
    PX -- "var / herkese açık sayfa" --> GA["getCurrentUser()<br/>Better Auth oturumu DB'den doğrular"]
    GA --> CHK{"engelli mi?<br/>rol geçerli mi?"}
    CHK -- "evet / geçersiz" --> ANON["Actor = null"]
    CHK -- "geçerli" --> ACT["Actor { userId, role, isGuest }"]
    ACT --> SVC["Servis"]
    ANON --> SVC
    SVC --> R1{"assertRole(actor, 'ADMIN')"}
    SVC --> R2{"Sahiplik:<br/>where { id, userId: actor.userId }"}
    R1 -- "red" --> F403["ForbiddenError + audit_log"]
    R2 -- "başkasının kaydı" --> F404["404 (varlık bilgisi sızmaz)"]
```

`proxy.ts` yalnızca **kullanıcıyı yönlendirmek** içindir. Asıl güvenlik kontrolü servis katmanındadır.

**Misafir alışverişi (ADR-036):** Oturumu olmayan ziyaretçi "Sepete ekle"ye bastığında arka planda anonim bir `CUSTOMER` oturumu açılır. Sepet ve sipariş kodu ile yetki kuralları değişmez.

```mermaid
stateDiagram-v2
    state "Ziyaretçi" as Z
    state "Misafir" as M
    state "Üye" as U
    [*] --> Z
    Z --> M: "Sepete ekle"<br/>anonim oturum açılır
    M --> M: sepet · ödeme · kendi siparişleri
    M --> U: kayıt / giriş<br/>onLinkAccount → transferGuestData
    Z --> U: kayıt / giriş
    note right of U
        Siparişler, adresler, favoriler taşınır
        Sepet satırları birleştirilir
        guest.merge denetim kaydı yazılır
    end note
```

### 5. Özellik normalizasyonu

`16 GB RAM`, `RAM 16GB` ve `16384 MB` gibi yazımlar aynı kanonik değere (`ram = 16 GB`) dönüşür. Ham veri hiçbir zaman değiştirilmez. Emin olunamayan durumlarda değer tahmin edilmez (ADR-011, ADR-022).

```mermaid
flowchart LR
    RAW["Ham girdi<br/>'Bellek Kapasitesi' : '16384 MB'"] --> CL["Temizleme<br/>Türkçe harf katlama"]
    CL --> AT{"Özellik çözümü<br/>alias sözlüğü"}
    AT -- "bilinmiyor / belirsiz / çelişkili" --> REJ["Reddedilir<br/>(öneri yok)"]
    AT -- "ram" --> CAT{"Kategoride<br/>geçerli mi?"}
    CAT --> PV["Değer ayrıştırma<br/>sayı · enum · boolean"]
    PV --> UC["Birim dönüşümü<br/>RAM: 1024 tabanı<br/>Disk: 1 TB = 1000 GB"]
    UC --> VAL["Aralık ve tür kontrolü"]
    VAL --> CF{"Güven ≥ eşik?"}
    CF -- "evet" --> OK["AUTO_ACCEPTED<br/>ram = 16 GB"]
    CF -- "hayır" --> REV["NEEDS_REVIEW<br/>yönetici kuyruğu"]
```

150 örnekli değerlendirme kümesinde başarı oranı %100, sessiz yanlış dönüşüm sayısı 0 (`npm run eval:normalization`).

### Test katmanları

```mermaid
flowchart LR
    U["<b>Birim</b> · Vitest<br/>185 test<br/>money, izinler, normalizasyon,<br/>arama metni, AI adaptörü"]
    I["<b>Entegrasyon</b> · Vitest<br/>123 test · gerçek test DB<br/>paralel checkout, IDOR,<br/>oran sınırı, arama"]
    E["<b>E2E</b> · Playwright + axe-core<br/>17 test · üretim derlemesi<br/>alışveriş, başarısız ödeme,<br/>misafir, mobil, erişilebilirlik"]
    U --> I --> E
```

## Belgeler

| Belge                         | İçerik                                          |
| ----------------------------- | ----------------------------------------------- |
| `docs/PROJECT_OVERVIEW.md`    | Amaç, kapsam, başarı ölçütleri                  |
| `docs/ARCHITECTURE.md`        | Katmanlar, veri akışları, klasör yapısı         |
| `docs/DATABASE_DESIGN.md`     | Veri modeli, kısıtlar, eş zamanlılık            |
| `docs/SECURITY.md`            | Tehdit listesi ve doğrulama durumu, rol matrisi |
| `docs/DECISIONS.md`           | Teknik kararlar (ADR)                           |
| `docs/IMPLEMENTATION_PLAN.md` | Fazlar ve kabul kriterleri                      |
| `docs/TESTING.md`             | Test katmanları, komutlar, E2E senaryoları      |
| `docs/phases/`                | Faz raporları (PHASE_10: nihai kontrol listesi) |

## Teknoloji sürümleri

| Araç         | Sürüm                                            |
| ------------ | ------------------------------------------------ |
| Node.js      | 24 LTS (24.22.1 ile test edildi)                 |
| npm          | 11.x                                             |
| PostgreSQL   | 18 (18.6 ile test edildi)                        |
| Next.js      | 16.4.3 (App Router, Turbopack, Cache Components) |
| React        | 19.3                                             |
| Prisma       | 7.10.1 (`@prisma/adapter-pg`)                    |
| Better Auth  | 1.7                                              |
| Tailwind CSS | 4 + shadcn/ui (Radix)                            |
| next-intl    | 4.14                                             |
| Vitest       | 5                                                |
| Playwright   | 1.64 (+ axe-core)                                |

## Kurulum (Windows / PowerShell)

### 1. Ön koşullar

```powershell
winget install OpenJS.NodeJS.LTS
```

PostgreSQL 18'i kurun. **Türkçe Windows'ta** varsayılan yerel ayar adı (`Turkish_Türkiye.1254`) ASCII olmayan bir karakter içerdiği için kurulum `initdb` adımında başarısız olur. Bu yüzden yerel ayarı açıkça `tr-TR` olarak verin:

```powershell
# Parolayı kendiniz belirleyin; bu dosya yalnızca sizin hesabınızın okuyabileceği bir yerde durmalı.
winget install PostgreSQL.PostgreSQL.18 --override "--mode unattended --unattendedmodeui none --superpassword <POSTGRES_PAROLASI> --serverport 5432 --locale tr-TR --disable-components stackbuilder"
```

`scripts/db-setup.ps1`, `postgres` parolasını varsayılan olarak `%USERPROFILE%\.smartmarket\pg-superuser.txt` dosyasından okur. Dosya yoksa parolayı güvenli biçimde sorar.

### 2. Bağımlılıklar

```powershell
npm install
```

`npm install` Prisma istemcisini de üretir (`postinstall`). npm 11'in `allowScripts` listesi `package.json` içindedir.

### 3. Veritabanı ve `.env`

```powershell
Copy-Item .env.example .env
powershell -ExecutionPolicy Bypass -File scripts\db-setup.ps1
```

Betik şunları yapar:

- Süper kullanıcı olmayan `smartmarket` rolünü oluşturur (`CREATEDB` yetkisi Prisma'nın geçici gölge veritabanı için gerekir).
- `smartmarket_dev` ve `smartmarket_test` veritabanlarını oluşturur.
- Rastgele bir parola üretir ve yalnızca `.env` içindeki `DATABASE_URL` / `TEST_DATABASE_URL` satırlarına yazar.

Betik tekrar çalıştırılabilir ve mevcut parolayı korur.

Ardından `.env` içinde şunları doldurun:

- `BETTER_AUTH_SECRET`: en az 32 rastgele karakter. Uygulama bu değer olmadan oturum işlemlerini başlatmaz. Üretmek için: `-join ((48..57)+(65..90)+(97..122) | Get-Random -Count 48 | % {[char]$_})`
- `SEED_ADMIN_PASSWORD`, `SEED_SELLER_PASSWORD`, `SEED_CUSTOMER_PASSWORD`: demo hesap parolaları (en az 8 karakter). Boş bırakılan rolün demo hesabı oluşturulmaz. E2E testleri üç hesabı da kullanır.
- `AI_*`: isteğe bağlı. Boş bırakılırsa AI kapalı kalır (bkz. "AI sağlayıcı").

### 4. Migration ve seed

```powershell
npm run db:deploy        # migration'ları geliştirme veritabanına uygular
npm run db:seed          # demo katalog, satıcılar, fiyat geçmişi ve demo hesaplar (tekrar çalıştırılabilir)
npm run db:test:deploy   # migration'ları test veritabanına uygular
```

Şemada değişiklik yaparken yeni migration oluşturmak için `npm run db:migrate -- --name <aciklama>` kullanılır. Uygulanmış migration'lar düzenlenmez.

### 5. Çalıştırma

```powershell
npm run dev                      # geliştirme sunucusu
npm run build; npm run start     # üretim derlemesi
```

- Uygulama: http://localhost:3000 (`BETTER_AUTH_URL` ile aynı adres olmalı, aksi hâlde giriş isteği origin kontrolünde reddedilir)
- Sağlık kontrolü: http://localhost:3000/api/health (`{"status":"ok","checks":{"database":"ok"}}`)

### Demo hesaplar

| Rol      | E-posta (varsayılan)       | Parola                            |
| -------- | -------------------------- | --------------------------------- |
| Yönetici | `admin@smartmarket.test`   | `.env` → `SEED_ADMIN_PASSWORD`    |
| Satıcı   | `satici@smartmarket.test`  | `.env` → `SEED_SELLER_PASSWORD`   |
| Müşteri  | `musteri@smartmarket.test` | `.env` → `SEED_CUSTOMER_PASSWORD` |

`.test` alan adı gerçek bir adrese çözümlenmez. Kayıt formundan açılan her hesap **müşteri** olur. Yönetici ve satıcı rolleri yalnızca seed veya yönetici işlemiyle atanır.

**Parola sıfırlama (demo):** Gerçek e-posta gönderilmez. Sıfırlama bağlantısı `npm run dev` çalıştıran terminale `[auth][demo]` önekiyle yazılır. Üretim modunda bu akış kapalıdır.

## Kurulum (macOS / Linux / bash)

```bash
npm install
cp .env.example .env
# psql ile (postgres kullanıcısı):
#   CREATE ROLE smartmarket LOGIN CREATEDB PASSWORD '<parola>';
#   CREATE DATABASE smartmarket_dev OWNER smartmarket;
#   CREATE DATABASE smartmarket_test OWNER smartmarket;
# Ardından .env içindeki iki URL'yi, BETTER_AUTH_SECRET'ı (openssl rand -base64 36) ve
# SEED_*_PASSWORD değerlerini düzenleyin.
npm run db:deploy && npm run db:seed && npm run db:test:deploy
npm run dev
```

## Doğrulama komutları

| Komut                        | Açıklama                                                                                               |
| ---------------------------- | ------------------------------------------------------------------------------------------------------ |
| `npm run lint`               | ESLint                                                                                                 |
| `npm run typecheck`          | TypeScript (`strict`, `noUncheckedIndexedAccess`)                                                      |
| `npm test`                   | Birim testleri (veritabanı gerektirmez)                                                                |
| `npm run test:integration`   | Entegrasyon testleri (**yalnızca** `TEST_DATABASE_URL` üzerinde çalışır)                               |
| `npm run test:e2e`           | Üretim derlemesi + Playwright E2E ve erişilebilirlik testleri (test veritabanını sıfırlar ve seed'ler) |
| `npm run test:e2e:only`      | Derlemeyi atlayarak yalnızca E2E (son `npm run build` çıktısını kullanır)                              |
| `npm run eval:normalization` | Normalizasyon başarı oranı raporu (150 örnek)                                                          |
| `npm run check:secrets`      | Build çıktısında gizli değer taraması (önce `npm run build`)                                           |
| `npm run format:check`       | Prettier                                                                                               |
| `npm run check`              | lint + typecheck + birim testleri                                                                      |
| `npm run build`              | Üretim derlemesi (`.env` gerektirmez)                                                                  |

E2E için tarayıcı bir kez kurulur: `npx playwright install chromium`. Ayrıntılar ve senaryolar: `docs/TESTING.md`.

## Veritabanı yedekleme ve sıfırlama

### Yedek alma ve geri yükleme

PowerShell:

```powershell
$pg = "C:\Program Files\PostgreSQL\18\bin"
New-Item -ItemType Directory -Force backups | Out-Null
# Yedek al (smartmarket rolünün parolası sorulur; .env içindeki DATABASE_URL'de yazar)
& "$pg\pg_dump.exe" -h localhost -U smartmarket -Fc -f backups\smartmarket_dev.dump smartmarket_dev
# Yedekten geri yükle (mevcut nesneler silinip yedekteki hâliyle yeniden oluşturulur)
& "$pg\pg_restore.exe" -h localhost -U smartmarket -d smartmarket_dev --clean --if-exists backups\smartmarket_dev.dump
```

bash:

```bash
mkdir -p backups
pg_dump -h localhost -U smartmarket -Fc -f backups/smartmarket_dev.dump smartmarket_dev
pg_restore -h localhost -U smartmarket -d smartmarket_dev --clean --if-exists backups/smartmarket_dev.dump
```

`backups/` klasörü Git'e eklenmemelidir; yedekler demo hesapların parola özetlerini ve oturum kayıtlarını içerir.

### Sıfırlama

| Amaç                                       | Komut                                              | Etkisi                                                                                            |
| ------------------------------------------ | -------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Demo verisini tamamlamak / güncellemek     | `npm run db:seed`                                  | Eksik kayıtları ekler, mevcut verileri silmez (tekrar çalıştırılabilir)                           |
| Test veritabanı şemasını güncellemek       | `npm run db:test:deploy`                           | Yalnızca `smartmarket_test`                                                                       |
| Test veritabanını temizlemek               | `npm run test:e2e` veya `npm run test:integration` | Testler yalnızca adı `_test` ile biten veritabanını boşaltır                                      |
| Geliştirme veritabanını tamamen sıfırlamak | `npx prisma migrate reset`                         | ⚠️ `smartmarket_dev` içindeki **tüm verileri siler**, migration'ları ve seed'i yeniden çalıştırır |

> ⚠️ `prisma migrate reset` geri alınamaz. Çalıştırmadan önce yukarıdaki komutla yedek alın.

## AI sağlayıcı

AI katmanı `src/server/ai/` içindeki `AIProvider` arayüzü üzerinden çalışır. Desteklenen sağlayıcı: **Google Gemini** (ücretsiz katman, kredi kartı gerekmez; ADR-026).

1. https://aistudio.google.com/apikey adresinde Google hesabınızla bir API anahtarı oluşturun.
2. Anahtarı yalnızca `.env` dosyasına yazın:

   ```
   AI_PROVIDER="gemini"
   AI_MODEL="gemini-3.5-flash-lite"
   AI_API_KEY="<anahtarınız>"
   ```

3. Sunucuyu yeniden başlatın. Canlı doğrulama: `npm run test:ai` (salt okunur, yaklaşık 8 istek).

Anahtar yoksa veya sağlayıcı hata verirse (kota, zaman aşımı), asistan ve doğal dil araması kural tabanlı modda çalışır ve arayüz bunu gösterir. Ücretsiz katmanda dakika ve gün başına istek sınırı vardır (güncel değerler AI Studio'da). Google, ücretsiz katmanda gönderilen içeriği ürün geliştirmede kullanabilir; uygulama yalnızca katalog verisini ve kullanıcının sorusunu gönderir. Anahtar sunucu dışına çıkmaz; `npm run check:secrets` build çıktısını tarar. Testler (`test:integration`, `test:e2e`) AI kapalı çalışır.

## Gizli bilgiler

- `.env` Git'e eklenmez. `.env.example` yalnızca placeholder içerir.
- `NEXT_PUBLIC_` önekiyle gizli değer tanımlanmaz.
- Demo parolaları yalnızca `.env` dosyasındadır; seed, `NODE_ENV=production` iken çalışmaz.
