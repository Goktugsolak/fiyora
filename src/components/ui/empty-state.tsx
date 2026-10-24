import type * as React from "react";
import { cn } from "@/lib/utils";

type EmptyStateProps = {
  icon?: React.ReactNode;
  title?: string;
  description: string;
  action?: React.ReactNode;
  tone?: "neutral" | "error";
  className?: string;
};

/** Shared empty / error placeholder so every data view handles "no data" the same way. */
export function EmptyState({
  icon,
  title,
  description,
  action,
  tone = "neutral",
  className,
}: EmptyStateProps) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed px-6 py-10 text-center",
        tone === "error" ? "border-destructive/40 bg-destructive/5" : "bg-surface",
        className,
      )}
    >
      {icon ? (
        <div className={cn("text-muted-foreground [&>svg]:size-8", tone === "error" && "text-destructive")}>
          {icon}
        </div>
      ) : null}
      {title ? <p className="font-semibold">{title}</p> : null}
      <p className="max-w-md text-sm text-muted-foreground">{description}</p>
      {action}
    </div>
  );
}
