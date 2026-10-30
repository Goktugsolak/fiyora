import Link from "next/link";
import { useTranslations } from "next-intl";

export function SiteFooter() {
  const t = useTranslations();
  return (
    <footer className="mt-auto border-t bg-surface">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>{t("footer.rights")}</p>
        <Link href="/gorsel-kaynaklari" className="hover:text-foreground">
          {t("footer.imageCredits")}
        </Link>
      </div>
    </footer>
  );
}
