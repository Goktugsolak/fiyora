import { Suspense } from "react";
import { AssistantWidget } from "@/components/assistant/assistant-widget";
import { SiteFooter } from "@/components/shop/site-footer";
import { SiteHeader } from "@/components/shop/site-header";

export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <SiteHeader />
      <main id="main" className="flex flex-1 flex-col">
        {children}
      </main>
      <SiteFooter />
      {/* usePathname() is request data under cacheComponents: keep it out of the static shell. */}
      <Suspense fallback={null}>
        <AssistantWidget />
      </Suspense>
    </>
  );
}
