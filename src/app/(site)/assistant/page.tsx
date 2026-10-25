import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { InfoIcon } from "lucide-react";
import { AssistantChat } from "@/components/assistant/assistant-chat";
import { Skeleton } from "@/components/ui/skeleton";
import { isAIEnabled } from "@/server/ai";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("assistant");
  return { title: t("title") };
}

export default function AssistantPage() {
  const t = useTranslations("assistant");
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 lg:py-8">
      <h1 className="text-2xl font-bold tracking-tight">{t("title")}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{t("lead")}</p>
      <Suspense fallback={<Skeleton className="mt-4 h-12 w-full rounded-lg" />}>
        <ModeNotice />
      </Suspense>
      <div className="mt-6">
        <AssistantChat />
      </div>
    </div>
  );
}

/** Says up front whether answers come from a model or from the rule-based search. */
async function ModeNotice() {
  await connection();
  const t = await getTranslations("assistant");
  const enabled = isAIEnabled();
  return (
    <p className="mt-4 flex items-start gap-2 rounded-lg border bg-surface p-3 text-sm text-muted-foreground">
      <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      {enabled ? t("noticeAi") : t("noticeRules")}
    </p>
  );
}
