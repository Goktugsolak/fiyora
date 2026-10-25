// Runs a command with DATABASE_URL pointed at TEST_DATABASE_URL (cross-platform).
// Usage: node scripts/with-test-db.mjs prisma migrate deploy
import "dotenv/config";
import { spawnSync } from "node:child_process";

const testUrl = process.env.TEST_DATABASE_URL;
if (!testUrl) {
  console.error("TEST_DATABASE_URL tanımlı değil (.env dosyasını kontrol edin).");
  process.exit(1);
}
if (testUrl === process.env.DATABASE_URL) {
  console.error("TEST_DATABASE_URL, DATABASE_URL ile aynı olamaz.");
  process.exit(1);
}

const [cmd, ...args] = process.argv.slice(2);
if (!cmd) {
  console.error("Çalıştırılacak komut belirtilmedi.");
  process.exit(1);
}

const result = spawnSync(cmd, args, {
  stdio: "inherit",
  shell: true,
  // AI is off in tests: results stay deterministic and no provider quota is used.
  env: { ...process.env, DATABASE_URL: testUrl, NODE_ENV: "test", AI_PROVIDER: "disabled" },
});
process.exit(result.status ?? 1);
