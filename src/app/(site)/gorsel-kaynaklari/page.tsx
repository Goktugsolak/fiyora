import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/ui/empty-state";
import manifest from "../../../../prisma/seed/product-images.json";

// Credits for the representative product photos (ADR-033). The licenses (CC0, Public Domain Mark)
// need no attribution; the sources are listed anyway so every photo can be traced back.

type Entry = {
  file: string;
  title: string;
  creator: string | null;
  source: string;
  license: string;
  landingUrl: string;
};

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("imageCredits");
  return { title: t("title") };
}

export default async function ImageCreditsPage() {
  const t = await getTranslations("imageCredits");
  const entries = [
    ...new Map(
      Object.values(manifest as Record<string, Entry[]>)
        .flat()
        .map((e) => [e.file, e]),
    ).values(),
  ].sort((a, b) => a.file.localeCompare(b.file));

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold tracking-tight">{t("title")}</h1>
      <p className="mt-2 max-w-3xl text-sm text-muted-foreground">{t("intro")}</p>
      {entries.length === 0 ? (
        <div className="mt-6">
          <EmptyState description={t("empty")} />
        </div>
      ) : (
        <ul className="mt-6 grid gap-3 sm:grid-cols-2">
          {entries.map((e) => (
            <li key={e.file} className="flex gap-3 rounded-xl border bg-card p-3 shadow-card">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/products/${e.file}`}
                alt=""
                loading="lazy"
                className="size-16 shrink-0 rounded-lg object-cover"
              />
              <div className="min-w-0 text-sm">
                <p className="line-clamp-1 font-medium">{e.title}</p>
                <p className="text-muted-foreground">
                  {t("by", { creator: e.creator ?? t("unknownCreator"), source: e.source })}
                </p>
                <p className="text-muted-foreground">
                  <License code={e.license} labels={{ cc0: t("licenseCc0"), pdm: t("licensePdm") }} /> ·{" "}
                  <a
                    href={e.landingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary underline-offset-4 hover:underline"
                  >
                    {t("source")}
                  </a>
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** "cc0", "pdm" or "by-<version>"; CC BY requires naming the license, so it links to its deed. */
function License({ code, labels }: { code: string; labels: { cc0: string; pdm: string } }) {
  const by = /^by-(\d\.\d)$/.exec(code);
  if (!by) return <>{code === "cc0" ? labels.cc0 : labels.pdm}</>;
  return (
    <a
      href={`https://creativecommons.org/licenses/by/${by[1]}/`}
      target="_blank"
      rel="noopener noreferrer license"
      className="underline-offset-4 hover:underline"
    >
      CC BY {by[1]}
    </a>
  );
}
