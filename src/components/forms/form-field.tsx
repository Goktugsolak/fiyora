"use client";

import type * as React from "react";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { useTranslateKey } from "./use-translate-key";

type FormFieldProps = {
  id: string;
  label: string;
  /** i18n key of the validation error, if any. */
  error?: string;
  hint?: string;
  className?: string;
  children: React.ReactNode;
};

/** Label + control + accessible error/hint. The control must set id, aria-invalid and aria-describedby. */
export function FormField({ id, label, error, hint, className, children }: FormFieldProps) {
  const translate = useTranslateKey();
  return (
    <div className={cn("grid gap-1.5", className)}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-sm text-destructive" role="alert">
          {translate(error, "validation.required")}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** Props to spread on the input that belongs to a FormField. */
export function fieldAria(id: string, error?: string, hint?: string) {
  return {
    id,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? `${id}-error` : hint ? `${id}-hint` : undefined,
  } as const;
}
