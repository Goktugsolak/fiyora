import { useTranslations } from "next-intl";

export function SiteFooter() {
  const t = useTranslations();
  return (
    <footer className="mt-auto border-t bg-surface">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>{t("footer.rights")}</p>
        <p className="max-w-xl sm:text-right">{t("demo.notice")}</p>
      </div>
    </footer>
  );
}
