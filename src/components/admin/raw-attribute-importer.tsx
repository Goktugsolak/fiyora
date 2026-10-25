"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { previewRawAttributesAction, submitRawAttributesAction } from "@/app/admin/actions";
import { useServerAction } from "@/components/forms/use-server-action";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import type { OutcomeView } from "@/server/services/normalization";
import { NormalizationKindBadge } from "./normalization-badges";
import type { VariantView } from "./variant-manager";

/** Paste raw supplier attributes → preview the rule engine's result → store and apply (ADR-011). */
export function RawAttributeImporter({ variants }: { variants: Pick<VariantView, "id" | "name" | "sku">[] }) {
  const t = useTranslations("admin.rawAttributes");
  const tReason = useTranslations("normalization.reasons");
  const run = useServerAction();
  const [variantId, setVariantId] = useState(variants[0]?.id ?? "");
  const [text, setText] = useState("");
  const [preview, setPreview] = useState<OutcomeView[] | null>(null);
  const [pending, startTransition] = useTransition();

  if (variants.length === 0) return null;

  const doPreview = () =>
    startTransition(async () => {
      const rows = await run(() => previewRawAttributesAction(variantId, { text }), { refresh: false });
      if (rows) setPreview(rows);
    });

  const doSubmit = () =>
    startTransition(async () => {
      const r = await run(() => submitRawAttributesAction(variantId, { text }));
      if (!r) return;
      toast.success(t("submitted", { accepted: r.accepted, pending: r.review + r.rejected }));
      setPreview(r.results);
      setText("");
    });

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 md:grid-cols-[240px_1fr]">
        <div className="grid content-start gap-1.5">
          <Label htmlFor="raw-variant">{t("variant")}</Label>
          <NativeSelect
            id="raw-variant"
            value={variantId}
            onChange={(e) => {
              setVariantId(e.target.value);
              setPreview(null);
            }}
          >
            {variants.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name} ({v.sku})
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="raw-text">{t("text")}</Label>
          <Textarea
            id="raw-text"
            rows={5}
            value={text}
            placeholder={t("placeholder")}
            className="font-mono text-sm"
            onChange={(e) => {
              setText(e.target.value);
              setPreview(null);
            }}
          />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={doPreview} disabled={pending || !text.trim()}>
          {t("preview")}
        </Button>
        <Button onClick={doSubmit} disabled={pending || !text.trim() || preview === null}>
          {t("submit")}
        </Button>
        <Button variant="link" asChild>
          <Link href="/admin/normalization">{t("queueLink")}</Link>
        </Button>
      </div>

      {preview === null ? (
        <p className="text-sm text-muted-foreground">{t("previewEmpty")}</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("rawInput")}</TableHead>
                <TableHead>{t("attribute")}</TableHead>
                <TableHead>{t("result")}</TableHead>
                <TableHead className="text-right">{t("confidence")}</TableHead>
                <TableHead>{t("reason")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {preview.map((row, i) => (
                <TableRow key={i}>
                  <TableCell className="font-mono text-xs">
                    {row.name ? `${row.name}: ` : ""}
                    {row.value}
                  </TableCell>
                  <TableCell>{row.attributeLabel ?? "—"}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-2">
                      <NormalizationKindBadge kind={row.kind} />
                      {row.displayValue ? <span className="font-medium">{row.displayValue}</span> : null}
                    </div>
                    <p className="mt-0.5 font-mono text-xs text-muted-foreground">{row.ruleId}</p>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {Math.round(row.confidence * 100)}%
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {row.reason ? tReason(row.reason as Parameters<typeof tReason>[0]) : "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
