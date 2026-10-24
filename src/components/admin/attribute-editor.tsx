"use client";

import type * as React from "react";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { saveVariantAttributesAction } from "@/app/admin/actions";
import { useTranslateKey } from "@/components/forms/use-translate-key";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import type { ActionResult } from "@/server/actions/result";
import { useServerAction } from "@/components/forms/use-server-action";
import type { VariantView } from "./variant-manager";

export type AttributeDefView = {
  id: string;
  label: string;
  dataType: "NUMBER" | "TEXT" | "BOOLEAN" | "ENUM";
  unit: string | null;
  allowedValues: string[];
  isRequired: boolean;
};

export function AttributeEditor({
  attributes,
  variants,
}: {
  attributes: AttributeDefView[];
  variants: VariantView[];
}) {
  const t = useTranslations("admin");
  const [variantId, setVariantId] = useState(variants[0]?.id ?? "");
  const variant = variants.find((v) => v.id === variantId);

  if (attributes.length === 0) return <EmptyState description={t("attributes.noAttributes")} />;
  if (!variant) return null;

  return (
    <div className="grid gap-4">
      <div className="grid max-w-sm gap-1.5">
        <Label htmlFor="attr-variant">{t("attributes.variant")}</Label>
        <NativeSelect id="attr-variant" value={variantId} onChange={(e) => setVariantId(e.target.value)}>
          {variants.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name} ({v.sku})
            </option>
          ))}
        </NativeSelect>
      </div>
      {/* Remount per variant so field state never leaks between variants. */}
      <AttributeForm key={variant.id} attributes={attributes} variant={variant} />
    </div>
  );
}

function AttributeForm({ attributes, variant }: { attributes: AttributeDefView[]; variant: VariantView }) {
  const t = useTranslations("admin");
  const translate = useTranslateKey();
  const runAction = useServerAction();
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(attributes.map((a) => [a.id, variant.values[a.id] ?? ""])),
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [pending, startTransition] = useTransition();

  function save() {
    startTransition(async () => {
      setFieldErrors({});
      const payload = { values: attributes.map((a) => ({ attributeId: a.id, value: values[a.id] ?? "" })) };
      const result = await saveVariantAttributesAction(variant.id, payload);
      if (!result.ok) setFieldErrors(result.fieldErrors ?? {});
      await runAction(async () => result as ActionResult<undefined>, { success: t("attributes.saved") });
    });
  }

  return (
    <div className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {attributes.map((a) => {
          const id = `attr-${a.id}`;
          const error = fieldErrors[a.id]?.[0];
          const common = {
            id,
            "aria-invalid": error ? true : undefined,
            "aria-describedby": error ? `${id}-error` : undefined,
            value: values[a.id] ?? "",
            onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
              setValues((prev) => ({ ...prev, [a.id]: e.target.value })),
          };
          return (
            <div key={a.id} className="grid gap-1.5">
              <Label htmlFor={id}>
                {a.label}
                {a.unit ? <span className="text-muted-foreground"> ({a.unit})</span> : null}
                {a.isRequired ? (
                  <span className="text-xs text-muted-foreground"> · {t("attributes.required")}</span>
                ) : null}
              </Label>
              {a.dataType === "ENUM" ? (
                <NativeSelect {...common}>
                  <option value="">{t("attributes.notSet")}</option>
                  {a.allowedValues.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </NativeSelect>
              ) : a.dataType === "BOOLEAN" ? (
                <NativeSelect {...common}>
                  <option value="">{t("attributes.notSet")}</option>
                  <option value="true">{t("attributes.true")}</option>
                  <option value="false">{t("attributes.false")}</option>
                </NativeSelect>
              ) : (
                <Input inputMode={a.dataType === "NUMBER" ? "decimal" : undefined} {...common} />
              )}
              {error ? (
                <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
                  {translate(error, "validation.required")}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>
      <div>
        <Button onClick={save} disabled={pending}>
          {t("attributes.save")}
        </Button>
      </div>
    </div>
  );
}
