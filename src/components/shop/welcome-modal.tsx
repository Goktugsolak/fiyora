"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  ArrowRightIcon,
  BotIcon,
  CheckIcon,
  CopyIcon,
  FlameIcon,
  LineChartIcon,
  ShieldCheckIcon,
  SparklesIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const STORAGE_KEY = "smartmarket_welcome_dismissed_v1";

export function WelcomeModal({
  forceOpen,
  onCloseForce,
}: {
  forceOpen?: boolean;
  onCloseForce?: () => void;
}) {
  const t = useTranslations("home.welcomeModal");
  const [isOpen, setIsOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const handleOpenEvent = () => setIsOpen(true);
    window.addEventListener("open-welcome-modal", handleOpenEvent);
    return () => window.removeEventListener("open-welcome-modal", handleOpenEvent);
  }, []);

  useEffect(() => {
    try {
      const dismissed = sessionStorage.getItem(STORAGE_KEY);
      if (!dismissed || forceOpen) {
        // Delay popup slightly for a silky smooth entrance after initial page load
        const timer = setTimeout(() => {
          setIsOpen(true);
        }, forceOpen ? 50 : 600);
        return () => clearTimeout(timer);
      }
    } catch {
      // Ignore storage access errors
    }
  }, [forceOpen]);

  const handleClose = (dontShowAgain = false) => {
    setIsOpen(false);
    onCloseForce?.();
    if (dontShowAgain) {
      try {
        sessionStorage.setItem(STORAGE_KEY, "true");
      } catch {
        // Ignore
      }
    }
  };

  const handleExplore = () => {
    handleClose(true);
    const el = document.getElementById("catalog-section");
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  const handleCopyCode = () => {
    navigator.clipboard.writeText("SMARTAI100");
    setCopied(true);
    toast.success("Kupon kodu kopyalandı: SMARTAI100", {
      description: "Demo sipariş simülasyonunda 100 TL indirim uygulanacaktır.",
    });
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && handleClose(false)}>
      <DialogContent className="max-w-2xl overflow-hidden p-0 sm:rounded-3xl border border-primary/20 shadow-2xl bg-card">
        {/* Banner with 3D Imagery & Gradient */}
        <div className="relative h-48 w-full overflow-hidden bg-linear-to-r from-primary/90 via-slate-900 to-primary/80 sm:h-56">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/hero-3d.jpg"
            alt="SmartMarket AI 3D Alışveriş"
            className="size-full object-cover opacity-60 mix-blend-luminosity brightness-110"
          />
          <div className="absolute inset-0 bg-linear-to-t from-card via-card/40 to-transparent" />

          {/* Floating Badges */}
          <div className="absolute top-4 left-4 z-10">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-deal/40 bg-deal/20 px-3 py-1 text-xs font-bold text-deal-foreground shadow-lg backdrop-blur-md">
              <SparklesIcon className="size-3.5 text-deal" />
              <span>{t("badge")}</span>
            </div>
          </div>
        </div>

        {/* Content Body */}
        <div className="relative px-6 pb-6 pt-2 space-y-5">
          <DialogHeader className="text-left">
            <DialogTitle className="text-2xl font-black tracking-tight text-foreground sm:text-3xl">
              {t("title")}
            </DialogTitle>
            <DialogDescription className="mt-1 text-xs text-muted-foreground sm:text-sm">
              {t("subtitle")}
            </DialogDescription>
          </DialogHeader>

          {/* 3 Pillars / Benefits Grid */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div className="rounded-xl border border-border/80 bg-surface/60 p-3 shadow-2xs">
              <div className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary mb-2">
                <ShieldCheckIcon className="size-4" />
              </div>
              <h4 className="text-xs font-bold text-foreground">{t("benefit1Title")}</h4>
              <p className="mt-1 text-[11px] text-muted-foreground leading-snug">
                {t("benefit1Desc")}
              </p>
            </div>

            <div className="rounded-xl border border-border/80 bg-surface/60 p-3 shadow-2xs">
              <div className="flex size-7 items-center justify-center rounded-lg bg-success/10 text-success mb-2">
                <LineChartIcon className="size-4" />
              </div>
              <h4 className="text-xs font-bold text-foreground">{t("benefit2Title")}</h4>
              <p className="mt-1 text-[11px] text-muted-foreground leading-snug">
                {t("benefit2Desc")}
              </p>
            </div>

            <div className="rounded-xl border border-border/80 bg-surface/60 p-3 shadow-2xs">
              <div className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary mb-2">
                <BotIcon className="size-4" />
              </div>
              <h4 className="text-xs font-bold text-foreground">{t("benefit3Title")}</h4>
              <p className="mt-1 text-[11px] text-muted-foreground leading-snug">
                {t("benefit3Desc")}
              </p>
            </div>
          </div>

          {/* Trendyol-style Welcome Coupon Card */}
          <div className="flex items-center justify-between rounded-2xl border border-deal/30 bg-linear-to-r from-deal/15 via-deal/5 to-transparent p-3.5">
            <div className="flex items-center gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-deal/25 text-deal-foreground">
                <FlameIcon className="size-5 text-deal fill-deal" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-extrabold text-foreground">
                    {t("couponTitle")}
                  </span>
                  <Badge variant="deal" className="text-[10px] font-black">
                    100 TL
                  </Badge>
                </div>
                <div className="text-[11px] text-muted-foreground">{t("couponDesc")}</div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-deal/40 bg-background/90 px-3 text-xs font-bold text-foreground shadow-2xs transition-colors hover:bg-deal/20"
            >
              {copied ? (
                <>
                  <CheckIcon className="size-3.5 text-success" />
                  <span className="text-success">Kopyalandı</span>
                </>
              ) : (
                <>
                  <CopyIcon className="size-3.5 text-muted-foreground" />
                  <span>{t("couponCode")}</span>
                </>
              )}
            </button>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between pt-2">
            <button
              type="button"
              onClick={() => handleClose(true)}
              className="text-xs font-medium text-muted-foreground hover:text-foreground text-center sm:text-left py-1"
            >
              {t("dontShowAgain")}
            </button>

            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleClose(false)}
                className="text-xs font-semibold"
              >
                {t("secondary")}
              </Button>
              <Button
                size="sm"
                onClick={handleExplore}
                className="gap-1.5 text-xs font-bold rounded-xl shadow-md h-9 px-4"
              >
                <span>{t("cta")}</span>
                <ArrowRightIcon className="size-3.5" />
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
