import type { Metadata } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import Script from "next/script";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { PALETTE_SCRIPT } from "@/components/theme/palette-config";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { SkipLink } from "@/components/ui/skip-link";
import { Toaster } from "@/components/ui/sonner";
import { defaultLocale } from "@/i18n/config";
import "./globals.css";

// latin-ext is required for Turkish characters (ğ, ş, ı, İ).
const sans = Plus_Jakarta_Sans({
  variable: "--font-sans",
  subsets: ["latin", "latin-ext"],
});

const mono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin", "latin-ext"],
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("metadata");
  return {
    title: { default: t("title"), template: `%s · ${t("title")}` },
    description: t("description"),
  };
}

// Namespaces used by client components serialized to the browser;
// everything else stays in server components.
const CLIENT_NAMESPACES = [
  "shop",
  "brand",
  "demo",
  "nav",
  "auth",
  "account",
  "validation",
  "errors",
  "states",
  "priceHistory",
  "listing",
  "sellerPanel",
  "assistant",
] as const;

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const all = await getMessages();
  const clientMessages = Object.fromEntries(CLIENT_NAMESPACES.map((ns) => [ns, all[ns]]));

  return (
    // next-themes sets the theme class on <html> before hydration (suppressHydrationWarning).
    <html
      lang={defaultLocale}
      className={`${sans.variable} ${mono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="flex min-h-full flex-col">
        {/* Applies the saved color palette before hydration (static script, no user input). */}
        <Script id="palette" strategy="beforeInteractive">
          {PALETTE_SCRIPT}
        </Script>
        <ThemeProvider>
          <SkipLink />
          <NextIntlClientProvider messages={clientMessages}>
            {children}
            <Toaster />
          </NextIntlClientProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
