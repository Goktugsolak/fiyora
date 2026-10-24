import { getRequestConfig } from "next-intl/server";
import { defaultLocale } from "./config";

// Single locale for the MVP, no locale segment in URLs (docs/DECISIONS.md ADR-014).
export default getRequestConfig(async () => {
  const locale = defaultLocale;
  return {
    locale,
    messages: (await import(`../../messages/${locale}.json`)).default,
    timeZone: "Europe/Istanbul",
  };
});
