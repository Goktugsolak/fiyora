// Normalization success-rate report (requirements §9.4): `npm run eval:normalization`.
// Exits with 1 when the rate is below the target or any input was silently auto-accepted wrong.
import { readFileSync } from "node:fs";
import { evaluateDataset, type DatasetCase } from "../tests/support/normalization";

const TARGET = 0.95;
const { cases } = JSON.parse(readFileSync("tests/fixtures/normalization-dataset.json", "utf8")) as {
  cases: DatasetCase[];
};
const report = evaluateDataset(cases);

const byOutcome = new Map<string, { total: number; passed: number }>();
for (const r of report.results) {
  const k = r.case.expect.outcome;
  const row = byOutcome.get(k) ?? { total: 0, passed: 0 };
  row.total += 1;
  if (r.pass) row.passed += 1;
  byOutcome.set(k, row);
}

console.log(`Normalizasyon değerlendirmesi — ${report.total} örnek`);
for (const [k, v] of byOutcome) console.log(`  beklenen ${k.padEnd(8)}: ${v.passed}/${v.total}`);
console.log(`Başarı oranı: ${(report.successRate * 100).toFixed(1)}% (hedef ≥ ${TARGET * 100}%)`);
console.log(`Sessiz yanlış dönüşüm (yanlış ama otomatik kabul): ${report.silentWrong.length}`);

const failures = report.results.filter((r) => !r.pass);
if (failures.length) {
  console.log("\nBaşarısız örnekler:");
  for (const f of failures) {
    console.log(`  ${f.case.id}  [${f.case.name}] "${f.case.value}" → ${f.problems.join("; ")}`);
  }
}
process.exit(report.successRate >= TARGET && report.silentWrong.length === 0 ? 0 : 1);
