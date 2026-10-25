import { getTranslations } from "next-intl/server";

/** First focusable element on every page: jumps keyboard users past the header to <main id="main">. */
export async function SkipLink() {
  const t = await getTranslations("nav");
  return (
    <a
      href="#main"
      className="sr-only rounded-md bg-primary px-4 py-2 font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:ring-3 focus:ring-ring/50 focus:outline-none"
    >
      {t("skipToContent")}
    </a>
  );
}
