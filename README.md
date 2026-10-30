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

## Tek tıkla çalıştırma (sunum)

Kurulum bir kez yapıldıysa (PostgreSQL ve `.env` hazır) siteyi tek adımda açmak için:

- **Windows:** proje klasöründeki `SITEYI-BASLAT.bat` dosyasına çift tıklayın.
- **PowerShell:** `.\SITEYI-BASLAT.bat`
- **macOS / Linux / bash:** `./siteyi-baslat.sh`

Betik (`scripts/start-presentation.mjs`) sırasıyla Node.js ve `.env` dosyasını kontrol eder, eksikse bağımlılıkları yükler, PostgreSQL'e bağlanır (Windows'ta hizmet kapalıysa başlatmayı dener), bekleyen migration'ları uygular, veritabanı boşsa örnek verileri yükler, kaynak kod değiştiyse üretim derlemesi alır (ilk seferde 1–3 dakika, sonrasında birkaç saniye) ve siteyi 3000'den başlayarak ilk boş portta açıp tarayıcıyı başlatır. Durdurmak için pencerede `Ctrl+C`. Derlemeyi zorlamak için `--rebuild` ekleyin. Parolalar ekrana yazılmaz, `.env` dosyasındadır.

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
