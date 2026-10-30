// One-click start for presentations (SITEYI-BASLAT.bat / siteyi-baslat.sh).
// Runs the production build against the development database:
//   1. checks Node.js, .env and dependencies (installs them if missing),
//   2. checks that PostgreSQL answers (on Windows tries to start the service),
//   3. applies pending migrations and seeds the catalog if the database is empty,
//   4. builds only when sources changed since the last build (or with --rebuild),
//   5. starts `next start` on the first free port from 3000, waits for /api/health and opens the
//      browser. Ctrl+C stops the server.
// Secrets from .env are never printed.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
process.chdir(root);
const isWindows = process.platform === "win32";
const args = new Set(process.argv.slice(2));

const c = {
  green: "\x1b[32m",
  red: "\x1b[31m",
  yellow: "\x1b[33m",
  cyan: "\x1b[36m",
  bold: "\x1b[1m",
  reset: "\x1b[0m",
};
const step = (msg) => console.log(`\n${c.cyan}›${c.reset} ${msg}`);
const ok = (msg) => console.log(`  ${c.green}✓${c.reset} ${msg}`);
const warn = (msg) => console.log(`  ${c.yellow}!${c.reset} ${msg}`);
function fail(msg, hint) {
  console.error(`\n  ${c.red}✗ ${msg}${c.reset}`);
  if (hint) console.error(`    ${hint}`);
  process.exit(1);
}
function run(cmd, cmdArgs, extraEnv = {}) {
  // One command string: npm/npx need a shell on Windows; every argument here is a fixed literal.
  const r = spawnSync([cmd, ...cmdArgs].join(" "), {
    stdio: "inherit",
    shell: true,
    env: { ...process.env, ...extraEnv },
  });
  return r.status === 0;
}

console.log(`${c.bold}Fiyora · sunum başlatıcı${c.reset}`);

// 1. Node.js, .env, dependencies ------------------------------------------------------------------
step("Ortam kontrol ediliyor");
const [major] = process.versions.node.split(".").map(Number);
if (major < 20)
  fail(`Node.js ${process.versions.node} çok eski.`, "Node.js 20 veya üstünü kurun: https://nodejs.org");
ok(`Node.js ${process.versions.node}`);

if (!existsSync(".env")) {
  fail(".env dosyası yok.", "`.env.example` dosyasını `.env` olarak kopyalayıp değerleri doldurun (README).");
}
// Minimal .env reader (dotenv may not be installed yet on a fresh checkout).
for (const line of readFileSync(".env", "utf8").split(/\r?\n/)) {
  const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
  if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
}
if (!process.env.DATABASE_URL) fail("DATABASE_URL .env içinde tanımlı değil.");
ok(".env bulundu");

if (!existsSync("node_modules")) {
  warn("Bağımlılıklar yüklü değil, `npm install` çalışıyor (ilk seferde birkaç dakika sürer)…");
  if (!run("npm", ["install"])) fail("npm install başarısız oldu.");
} else if (!existsSync("src/generated/prisma")) {
  if (!run("npx", ["prisma", "generate"])) fail("Prisma istemcisi üretilemedi.");
}
ok("Bağımlılıklar hazır");

// 2. PostgreSQL -----------------------------------------------------------------------------------
step("Veritabanı kontrol ediliyor");
const { default: pg } = await import("pg");
async function dbQuery(sql) {
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000 });
  await client.connect();
  try {
    return (await client.query(sql)).rows;
  } finally {
    await client.end();
  }
}
async function dbReachable() {
  try {
    await dbQuery("SELECT 1");
    return true;
  } catch {
    return false;
  }
}
if (!(await dbReachable())) {
  if (isWindows) {
    warn("PostgreSQL yanıt vermiyor, Windows hizmeti başlatılmaya çalışılıyor…");
    const services = spawnSync(
      "powershell",
      ["-NoProfile", "-Command", "(Get-Service postgresql* | Select-Object -First 1).Name"],
      {
        encoding: "utf8",
      },
    ).stdout.trim();
    if (services) spawnSync("net", ["start", services], { stdio: "inherit" });
  }
  if (!(await dbReachable())) {
    fail(
      "PostgreSQL'e bağlanılamadı.",
      isWindows
        ? "Hizmetler (services.msc) → postgresql-x64-18 → Başlat. Yönetici izni gerekebilir."
        : "PostgreSQL sunucusunu başlatın (ör. `sudo service postgresql start`).",
    );
  }
}
ok(`PostgreSQL bağlantısı (${new URL(process.env.DATABASE_URL).pathname.slice(1)})`);

if (!run("npx", ["prisma", "migrate", "deploy"])) fail("Migration'lar uygulanamadı.");
ok("Veritabanı şeması güncel");

const [{ count }] = await dbQuery("SELECT count(*)::int AS count FROM product");
if (count === 0) {
  warn("Katalog boş, örnek veriler yükleniyor…");
  if (!run("npx", ["prisma", "db", "seed"], { NODE_ENV: "development" })) fail("Seed başarısız oldu.");
}
const [stats] = await dbQuery(
  "SELECT (SELECT count(*) FROM product WHERE status = 'PUBLISHED')::int AS products, (SELECT count(*) FROM category)::int AS categories",
);
ok(`${stats.products} ürün, ${stats.categories} kategori`);

// 3. Production build -----------------------------------------------------------------------------
step("Üretim derlemesi kontrol ediliyor");
const MARKER = path.join(".next", "fiyora-build.json");
const WATCH = [
  "src",
  "messages",
  "public",
  "prisma/schema.prisma",
  "next.config.ts",
  "package-lock.json",
  "tsconfig.json",
];
function newestMtime(p) {
  if (!existsSync(p)) return 0;
  const st = statSync(p);
  if (!st.isDirectory()) return st.mtimeMs;
  let max = st.mtimeMs;
  for (const name of readdirSync(p)) {
    if (name === "generated" || name === "node_modules") continue;
    max = Math.max(max, newestMtime(path.join(p, name)));
  }
  return max;
}
const sourceTime = Math.max(...WATCH.map(newestMtime));
let builtAt = 0;
try {
  builtAt = JSON.parse(readFileSync(MARKER, "utf8")).builtAt;
} catch {
  // no previous build by this script
}
if (args.has("--rebuild") || !existsSync(path.join(".next", "BUILD_ID")) || sourceTime > builtAt) {
  warn("Derleme gerekiyor (`next build`, 1–3 dakika)…");
  if (!run("npm", ["run", "build"]))
    fail("Derleme başarısız oldu.", "Hata çıktısını yukarıda görebilirsiniz.");
  writeFileSync(MARKER, JSON.stringify({ builtAt: Date.now() }));
  ok("Derleme tamamlandı");
} else {
  ok("Mevcut derleme güncel (yeniden derlemek için: --rebuild)");
}

// 4. Start ------------------------------------------------------------------------------------------
step("Site başlatılıyor");
function portFree(port) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.once("error", () => resolve(false));
    srv.once("listening", () => srv.close(() => resolve(true)));
    srv.listen(port);
  });
}
let port = Number(process.env.PORT ?? 3000);
while (!(await portFree(port))) {
  warn(`${port} portu kullanımda (açık bir geliştirme sunucusu olabilir), ${port + 1} deneniyor.`);
  port++;
  if (port > 3020) fail("3000–3020 arasında boş port bulunamadı.");
}
const origin = `http://localhost:${port}`;

// BETTER_AUTH_URL must match the address in the browser, or sign-in is rejected (origin check).
const server = spawn(`npx next start -p ${port}`, {
  stdio: ["inherit", "pipe", "inherit"],
  shell: true,
  env: { ...process.env, BETTER_AUTH_URL: origin, NODE_ENV: "production" },
});
server.stdout.on("data", (d) => process.stdout.write(d));
const stop = () => {
  if (isWindows && server.pid)
    spawnSync("taskkill", ["/pid", String(server.pid), "/T", "/F"], { stdio: "ignore" });
  else server.kill("SIGINT");
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
server.on("exit", (code) => {
  if (code) fail(`Sunucu kapandı (çıkış kodu ${code}).`);
  process.exit(0);
});

let ready = false;
for (let i = 0; i < 60 && !ready; i++) {
  await new Promise((r) => setTimeout(r, 1000));
  ready = await fetch(`${origin}/api/health`).then(
    (r) => r.ok,
    () => false,
  );
}
if (!ready) warn("Sağlık kontrolü 60 saniyede yanıt vermedi; tarayıcı yine de açılıyor.");

const opener = isWindows
  ? ["cmd", ["/c", "start", "", origin]]
  : process.platform === "darwin"
    ? ["open", [origin]]
    : ["xdg-open", [origin]];
spawn(opener[0], opener[1], { stdio: "ignore", detached: true }).unref();

console.log(`
${c.green}${c.bold}  Fiyora çalışıyor: ${origin}${c.reset}

  Örnek hesaplar (parolalar .env dosyasında):
    Yönetici : ${process.env.SEED_ADMIN_EMAIL ?? "-"}
    Satıcı   : ${process.env.SEED_SELLER_EMAIL ?? "-"}
    Müşteri  : ${process.env.SEED_CUSTOMER_EMAIL ?? "-"}

  Durdurmak için bu pencerede ${c.bold}Ctrl+C${c.reset} tuşlarına basın.
`);
