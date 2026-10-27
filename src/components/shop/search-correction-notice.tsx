import { getTranslations } from "next-intl/server";
import { SparklesIcon } from "lucide-react";
import type { SearchCorrection } from "@/server/services/search-correction";

/** Tells the user that a zero-result query was corrected or interpreted before showing results. */
export async function SearchCorrectionNotice({ correction }: { correction: SearchCorrection }) {
  const t = await getTranslations("shop.searchCorrection");
  return (
    <div className="mx-auto w-full max-w-7xl px-4 pt-4 sm:px-6">
      <p
        role="status"
        className="flex flex-wrap items-center gap-2 rounded-xl border border-primary/30 bg-primary/5 p-3 text-sm"
      >
        <SparklesIcon className="size-4 text-primary" aria-hidden="true" />
        {correction.kind === "spelling"
          ? t("spelling", { from: correction.from, to: correction.to })
          : t(correction.source === "ai" ? "interpretedAi" : "interpretedRules", { from: correction.from })}
      </p>
    </div>
  );
}
