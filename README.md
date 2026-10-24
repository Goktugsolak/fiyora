# SmartMarket AI

Yapay zekâ destekli e-ticaret ve ürün karşılaştırma platformu (bitirme projesi).

> **Durum:** Faz 3 tamamlandı (ürün kataloğu, satıcılar ve admin yönetimi). Özelliklerin hangi fazda geldiği `docs/IMPLEMENTATION_PLAN.md` dosyasında yazıyor. Tüm ürün, satıcı ve fiyat verileri **demo** verisidir ve gerçek ödeme alınmaz.

## Belgeler

| Belge                         | İçerik                                  |
| ----------------------------- | --------------------------------------- |
| `docs/PROJECT_OVERVIEW.md`    | Amaç, kapsam, başarı ölçütleri          |
| `docs/ARCHITECTURE.md`        | Katmanlar, veri akışları, klasör yapısı |
| `docs/DATABASE_DESIGN.md`     | Veri modeli, kısıtlar, eş zamanlılık    |
| `docs/SECURITY.md`            | Tehdit listesi, rol-yetki matrisi       |
| `docs/DECISIONS.md`           | Teknik kararlar (ADR)                   |
| `docs/IMPLEMENTATION_PLAN.md` | Fazlar ve kabul kriterleri              |
| `docs/phases/`                | Faz raporları                           |

## Teknoloji sürümleri

| Araç         | Sürüm                                            |
| ------------ | ------------------------------------------------ |
| Node.js      | 24 LTS (24.22.1 ile test edildi)                 |
| npm          | 11.x                                             |
| PostgreSQL   | 18 (18.6 ile test edildi)                        |
| Next.js      | 16.4.3 (App Router, Turbopack, Cache Components) |
| React        | 19.3                                             |
| Prisma       | 7.10.1 (`@prisma/adapter-pg`)                    |
| Tailwind CSS | 4 + shadcn/ui (Radix)                            |
| next-intl    | 4.14                                             |
| Vitest       | 5                                                |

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

- `BETTER_AUTH_SECRET`: en az 32 rastgele karakter. Uygulama bu değer olmadan oturum işlemlerini başlatmaz.
- `SEED_ADMIN_PASSWORD`, `SEED_SELLER_PASSWORD`, `SEED_CUSTOMER_PASSWORD`: demo hesap parolaları (en az 8 karakter). Boş bırakılan rolün demo hesabı oluşturulmaz.

### 4. Migration ve seed

```powershell
npm run db:deploy        # migration'ları geliştirme veritabanına uygular
npm run db:seed          # demo kategoriler, markalar ve demo hesaplar (tekrar çalıştırılabilir)
npm run db:test:deploy   # migration'ları test veritabanına uygular
```

Şemada değişiklik yaparken yeni migration oluşturmak için `npm run db:migrate -- --name <aciklama>` kullanılır.

### 5. Çalıştırma

```powershell
npm run dev
```

- Uygulama: http://localhost:3000
- Sağlık kontrolü: http://localhost:3000/api/health (`{"status":"ok","checks":{"database":"ok"}}`)

### Demo hesaplar

| Rol      | E-posta (varsayılan)       | Parola                            |
| -------- | -------------------------- | --------------------------------- |
| Yönetici | `admin@smartmarket.test`   | `.env` → `SEED_ADMIN_PASSWORD`    |
| Satıcı   | `satici@smartmarket.test`  | `.env` → `SEED_SELLER_PASSWORD`   |
| Müşteri  | `musteri@smartmarket.test` | `.env` → `SEED_CUSTOMER_PASSWORD` |

`.test` alan adı gerçek bir adrese çözümlenmez. Kayıt formundan açılan her hesap **müşteri** olur. Yönetici ve satıcı rolleri yalnızca seed veya yönetici işlemiyle atanır.

**Parola sıfırlama (demo):** Gerçek e-posta gönderilmez. Sıfırlama bağlantısı `npm run dev` çalıştıran terminale `[auth][demo]` önekiyle yazılır.

## Kurulum (macOS / Linux / bash)

```bash
npm install
cp .env.example .env
# psql ile: CREATE ROLE smartmarket LOGIN CREATEDB PASSWORD '<parola>';
#           CREATE DATABASE smartmarket_dev OWNER smartmarket;
#           CREATE DATABASE smartmarket_test OWNER smartmarket;
# Ardından .env içindeki iki URL'yi düzenleyin.
npm run db:deploy && npm run db:seed && npm run db:test:deploy
npm run dev
```

## Doğrulama komutları

| Komut                      | Açıklama                                                                 |
| -------------------------- | ------------------------------------------------------------------------ |
| `npm run lint`             | ESLint                                                                   |
| `npm run typecheck`        | TypeScript (`strict`, `noUncheckedIndexedAccess`)                        |
| `npm test`                 | Birim testleri (veritabanı gerektirmez)                                  |
| `npm run test:integration` | Entegrasyon testleri (**yalnızca** `TEST_DATABASE_URL` üzerinde çalışır) |
| `npm run check`            | lint + typecheck + birim testleri                                        |
| `npm run build`            | Üretim derlemesi (`.env` gerektirmez)                                    |

## Veritabanı yedekleme ve sıfırlama

```powershell
$pg = "C:\Program Files\PostgreSQL\18\bin"
# Yedek al (parola sorulur)
& "$pg\pg_dump.exe" -h localhost -U smartmarket -Fc -f backups\smartmarket_dev.dump smartmarket_dev
# Yedekten geri yükle
& "$pg\pg_restore.exe" -h localhost -U smartmarket -d smartmarket_dev --clean --if-exists backups\smartmarket_dev.dump
```

> ⚠️ `npx prisma migrate reset` geliştirme veritabanındaki **tüm verileri siler**, migration'ları yeniden uygular ve seed'i çalıştırır. Yalnızca bilerek kullanın.

## Gizli bilgiler

- `.env` Git'e eklenmez. `.env.example` yalnızca placeholder içerir.
- AI anahtarı Faz 8'de gerekecek. Anahtar olmadan da uygulamanın temel özellikleri çalışır.
