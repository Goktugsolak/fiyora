// Guard for integration tests: refuse to run against anything but a *_test database.
// Integration tests are started through scripts/with-test-db.mjs, which points DATABASE_URL
// (used by the app's getDb()) at TEST_DATABASE_URL.
export function requireTestDatabaseUrl(): string {
  const testUrl = process.env.TEST_DATABASE_URL;
  if (!testUrl) throw new Error("TEST_DATABASE_URL tanımlı değil (.env).");

  const dbName = new URL(testUrl).pathname.replace(/^\//, "");
  if (!dbName.endsWith("_test")) {
    throw new Error(
      `Entegrasyon testleri yalnızca adı _test ile biten veritabanında çalışır (bulunan: ${dbName}).`,
    );
  }
  if (process.env.DATABASE_URL !== testUrl) {
    throw new Error(
      "DATABASE_URL test veritabanını göstermiyor. Testleri `npm run test:integration` ile çalıştırın.",
    );
  }
  return testUrl;
}
