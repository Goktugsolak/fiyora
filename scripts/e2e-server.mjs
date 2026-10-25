// E2E server (started by playwright.config.ts → webServer). Never touches the development database:
//  1. refuses to run unless TEST_DATABASE_URL names a *_test database different from DATABASE_URL,
//  2. empties every table of the test database and runs the demo seed on it,
//  3. starts the production build (`npm run build` first) on E2E_PORT with BETTER_AUTH_URL matching
//     that port, so the Better Auth origin check stays enabled.
import "dotenv/config";
import { spawn, spawnSync } from "node:child_process";
import pg from "pg";

const testUrl = process.env.TEST_DATABASE_URL;
if (!testUrl) throw new Error("TEST_DATABASE_URL tanımlı değil (.env).");
if (testUrl === process.env.DATABASE_URL) throw new Error("TEST_DATABASE_URL, DATABASE_URL ile aynı olamaz.");
const dbName = new URL(testUrl).pathname.replace(/^\//, "");
if (!dbName.endsWith("_test"))
  throw new Error(`E2E yalnızca adı _test ile biten veritabanında çalışır (${dbName}).`);

const port = process.env.E2E_PORT ?? "3100";
const origin = `http://localhost:${port}`;

const client = new pg.Client({ connectionString: testUrl });
await client.connect();
const { rows } = await client.query(
  `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`,
);
if (rows.length > 0) {
  // Identifiers come from the catalog (not user input); quoted for safety.
  const list = rows.map((r) => `"${r.tablename.replace(/"/g, '""')}"`).join(", ");
  await client.query(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
}
await client.end();
console.log(`[e2e] ${dbName}: ${rows.length} tablo boşaltıldı, seed çalışıyor…`);

// AI is off in E2E: the assistant runs in rule mode and no provider quota is used.
const env = { ...process.env, DATABASE_URL: testUrl, BETTER_AUTH_URL: origin, AI_PROVIDER: "disabled" };
const seed = spawnSync("npx", ["prisma", "db", "seed"], {
  stdio: "inherit",
  shell: true,
  env: { ...env, NODE_ENV: "development" },
});
if (seed.status !== 0) process.exit(seed.status ?? 1);

console.log(`[e2e] Sunucu başlatılıyor: ${origin}`);
const server = spawn("npx", ["next", "start", "-p", port], { stdio: "inherit", shell: true, env });
const stop = () => server.kill();
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
server.on("exit", (code) => process.exit(code ?? 0));
