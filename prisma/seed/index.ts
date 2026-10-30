// Development seed. Idempotent: safe to run repeatedly (upserts; existing listings are not duplicated).
// All data here is DEMO data and must never be presented as a real catalog.
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/prisma/client";
import { seedCatalog } from "./catalog";
import { seedProductImages } from "./images";
import { seedNormalization } from "./normalization";
import { seedTechCatalog } from "./tech-catalog";
import { seedDemoUser, type SeededUser } from "./users";

function report(role: string, result: SeededUser) {
  if ("skipped" in result) console.warn(`Demo kullanıcı atlandı: ${result.skipped}`);
  else console.log(`Demo kullanıcı hazır: ${role} <${result.email}>`);
}

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Demo seed production ortamında çalıştırılamaz.");
  }
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL tanımlı değil.");

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString, options: "-c TimeZone=UTC" }),
  });
  try {
    const admin = await seedDemoUser(prisma, "ADMIN");
    report("ADMIN", admin);
    report("CUSTOMER", await seedDemoUser(prisma, "CUSTOMER"));

    const catalog = await seedCatalog(prisma, { actorId: "id" in admin ? admin.id : null });
    console.log(
      `Katalog: ${catalog.categories} kategori, ${catalog.brands} marka, ${catalog.attributes} özellik, ` +
        `${catalog.sellers} satıcı, ${catalog.products} ürün, ${catalog.variants} varyant, ` +
        `${catalog.listingsCreated} yeni teklif.`,
    );

    const tech = await seedTechCatalog(prisma, { actorId: "id" in admin ? admin.id : null });
    console.log(
      `Teknoloji kataloğu: ${tech.groups} ana grup, ${tech.categories} yeni/güncel kategori, ` +
        `${tech.products} ürün, ${tech.variants} varyant, ${tech.listingsCreated} yeni teklif, ` +
        `${tech.moved} ürün alt kategoriye taşındı.`,
    );

    const images = await seedProductImages(prisma);
    console.log(
      `Görseller: ${images.photos} ürüne temsilî fotoğraf, ${images.placeholders} ürün temsilî çizimde.`,
    );

    const norm = await seedNormalization(prisma, { actorId: "id" in admin ? admin.id : null });
    console.log(
      `Normalizasyon: ${norm.aliasesCreated} yeni eş anlamlı, ${norm.demoInputs} demo inceleme kaydı.`,
    );

    report("SELLER", await seedDemoUser(prisma, "SELLER", { sellerId: catalog.firstSellerId }));
    console.log("Seed tamamlandı. Demo parolaları yalnızca .env dosyasındadır.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error("Seed başarısız:", error instanceof Error ? error.message : error);
  process.exit(1);
});
