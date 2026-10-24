import type * as React from "react";
import { CircleAlertIcon, CircleCheckIcon, InfoIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const tones = {
  error: { Icon: CircleAlertIcon, className: "border-destructive/30 bg-destructive/5 text-destructive" },
  success: { Icon: CircleCheckIcon, className: "border-success/30 bg-success/8 text-success" },
  info: { Icon: InfoIcon, className: "border-info/30 bg-info/8 text-info" },
} as const;

export function FormAlert({
  tone,
  children,
  className,
}: {
  tone: keyof typeof tones;
  children: React.ReactNode;
  className?: string;
}) {
  const { Icon, className: toneClass } = tones[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn("flex items-start gap-2 rounded-lg border px-3 py-2.5 text-sm", toneClass, className)}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div>{children}</div>
    </div>
  );
}
