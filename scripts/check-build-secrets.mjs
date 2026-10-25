// SECURITY.md S13: after `npm run build`, make sure no secret ended up in the build output.
// Looks for the literal values of secret variables from .env (without ever printing them) and for
// common API-key shapes, in the browser bundles (.next/static) and the server output (.next/server).
// Usage: npm run check:secrets
import "dotenv/config";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const SECRET_VARS = [
  "BETTER_AUTH_SECRET",
  "AI_API_KEY",
  "SEED_ADMIN_PASSWORD",
  "SEED_SELLER_PASSWORD",
  "SEED_CUSTOMER_PASSWORD",
];
const URL_VARS = ["DATABASE_URL", "TEST_DATABASE_URL"];
const PATTERNS = [
  ["anthropic-style key", /sk-ant-[A-Za-z0-9_-]{20,}/],
  ["openai-style key", /\bsk-(?:proj-)?[A-Za-z0-9]{32,}/],
  // Header followed by key material; libraries (e.g. jose) contain the bare header as a constant.
  ["private key block", /-----BEGIN [A-Z ]*PRIVATE KEY-----(?:\\n|\s)*[A-Za-z0-9+/]{40}/],
  ["postgres url with password", /postgres(?:ql)?:\/\/[^:\s"'/]+:[^@\s"']+@/],
];

const needles = [];
for (const name of SECRET_VARS) {
  const v = process.env[name];
  if (v && v.length >= 8) needles.push([name, v]);
}
for (const name of URL_VARS) {
  const v = process.env[name];
  const password = v ? safeUrlPassword(v) : null;
  if (password && password.length >= 6) needles.push([`${name} (password)`, password]);
}

function safeUrlPassword(url) {
  try {
    return decodeURIComponent(new URL(url).password);
  } catch {
    return null;
  }
}

function* files(dir) {
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    const s = statSync(p);
    if (s.isDirectory()) yield* files(p);
    else if (s.size < 20 * 1024 * 1024 && /\.(js|mjs|cjs|json|html|rsc|txt|map|css|body|meta)$/.test(p))
      yield p;
  }
}

const roots = [".next/static", ".next/server"].filter((d) => existsSync(d));
if (roots.length === 0) {
  console.error("Build çıktısı bulunamadı. Önce `npm run build` çalıştırın.");
  process.exit(1);
}

let scanned = 0;
const hits = [];
for (const root of roots) {
  for (const file of files(root)) {
    scanned += 1;
    const text = readFileSync(file, "utf8");
    for (const [name, value] of needles) if (text.includes(value)) hits.push([file, name]);
    for (const [name, re] of PATTERNS) if (re.test(text)) hits.push([file, name]);
  }
}

console.log(
  `Taranan dosya: ${scanned} (${roots.join(", ")}), aranan gizli değer: ${needles.length}, desen: ${PATTERNS.length}`,
);
if (hits.length) {
  // Only file names and the kind of secret are printed, never the value.
  for (const [file, name] of hits) console.error(`SIZINTI: ${name} → ${file}`);
  process.exit(1);
}
console.log("Sızıntı bulunmadı.");
