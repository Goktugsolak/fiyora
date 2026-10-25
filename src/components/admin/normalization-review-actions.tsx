"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  approveNormalizationAction,
  correctNormalizationAction,
  rejectNormalizationAction,
  requestAISuggestionAction,
} from "@/app/admin/actions";
import { useServerAction } from "@/components/forms/use-server-action";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";

export type CorrectionAttribute = {
  id: string;
  label: string;
  dataType: "NUMBER" | "TEXT" | "BOOLEAN" | "ENUM";
  unit: string | null;
  allowedValues: string[];
};

type Props = {
  resultId: string;
  /** false when the engine made no suggestion (rejected kind): only reject/correct are possible. */
  canApprove: boolean;
  attributes: CorrectionAttribute[];
  suggestedAttributeId: string | null;
  /** Shown only when an AI provider is configured. */
  aiEnabled: boolean;
};

export function NormalizationReviewActions({
  resultId,
  canApprove,
  attributes,
  suggestedAttributeId,
  aiEnabled,
}: Props) {
  const t = useTranslations("admin.normalization");
  const run = useServerAction();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState<"reject" | "correct" | null>(null);

  return (
    <div className="flex flex-wrap gap-1.5">
      {canApprove ? (
        <Button
          size="sm"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const r = await run(() => approveNormalizationAction(resultId, {}));
              if (r) toast.success(r.applied ? t("approved") : t("approvedNotApplied"));
            })
          }
        >
          {t("approve")}
        </Button>
      ) : null}
      <Button size="sm" variant="outline" disabled={pending} onClick={() => setOpen("correct")}>
        {t("correct")}
      </Button>
      {aiEnabled ? (
        <Button
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const r = await run(() => requestAISuggestionAction(resultId));
              if (!r) return;
              if (r.ok) toast.success(t("aiSuggested"));
              else toast.error(t("aiInvalid"));
            })
          }
        >
          {t("askAi")}
        </Button>
      ) : null}
      <Button size="sm" variant="ghost" disabled={pending} onClick={() => setOpen("reject")}>
        {t("reject")}
      </Button>
      {open === "reject" ? <RejectDialog resultId={resultId} onClose={() => setOpen(null)} /> : null}
      {open === "correct" ? (
        <CorrectDialog
          resultId={resultId}
          attributes={attributes}
          initialAttributeId={suggestedAttributeId ?? attributes[0]?.id ?? ""}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </div>
  );
}

function RejectDialog({ resultId, onClose }: { resultId: string; onClose: () => void }) {
  const t = useTranslations("admin.normalization");
  const run = useServerAction();
  const [note, setNote] = useState("");
  const [pending, startTransition] = useTransition();

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            startTransition(async () => {
              await run(() => rejectNormalizationAction(resultId, { note }), {
                success: t("rejected"),
                onSuccess: onClose,
              });
            });
          }}
        >
          <DialogHeader>
            <DialogTitle>{t("rejectTitle")}</DialogTitle>
            <DialogDescription>{t("rejectBody")}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="reject-note">{t("note")}</Label>
            <Input
              id="reject-note"
              value={note}
              maxLength={200}
              required
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                {t("cancel")}
              </Button>
            </DialogClose>
            <Button type="submit" variant="destructive" disabled={pending || !note.trim()}>
              {t("reject")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CorrectDialog({
  resultId,
  attributes,
  initialAttributeId,
  onClose,
}: {
  resultId: string;
  attributes: CorrectionAttribute[];
  initialAttributeId: string;
  onClose: () => void;
}) {
  const t = useTranslations("admin.normalization");
  const tAttr = useTranslations("admin.attributes");
  const run = useServerAction();
  const [attributeId, setAttributeId] = useState(initialAttributeId);
  const [value, setValue] = useState("");
  const [note, setNote] = useState("");
  const [pending, startTransition] = useTransition();
  const attribute = attributes.find((a) => a.id === attributeId);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!attribute) return;
            const typed = attribute.dataType === "BOOLEAN" ? value === "true" : value;
            startTransition(async () => {
              await run(
                () =>
                  correctNormalizationAction(resultId, {
                    attributeId,
                    value: typed,
                    note: note || undefined,
                  }),
                { success: t("corrected"), onSuccess: onClose },
              );
            });
          }}
        >
          <DialogHeader>
            <DialogTitle>{t("correctTitle")}</DialogTitle>
            <DialogDescription>{t("correctBody")}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="correct-attribute">{t("attribute")}</Label>
            <NativeSelect
              id="correct-attribute"
              value={attributeId}
              onChange={(e) => {
                setAttributeId(e.target.value);
                setValue("");
              }}
            >
              {attributes.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </NativeSelect>
          </div>
          {attribute ? (
            <div className="grid gap-1.5">
              <Label htmlFor="correct-value">
                {attribute.unit ? t("valueIn", { unit: attribute.unit }) : t("value")}
              </Label>
              {attribute.dataType === "ENUM" || attribute.dataType === "BOOLEAN" ? (
                <NativeSelect id="correct-value" value={value} onChange={(e) => setValue(e.target.value)}>
                  <option value="">{tAttr("notSet")}</option>
                  {attribute.dataType === "BOOLEAN" ? (
                    <>
                      <option value="true">{tAttr("true")}</option>
                      <option value="false">{tAttr("false")}</option>
                    </>
                  ) : (
                    attribute.allowedValues.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))
                  )}
                </NativeSelect>
              ) : (
                <Input
                  id="correct-value"
                  value={value}
                  inputMode={attribute.dataType === "NUMBER" ? "decimal" : undefined}
                  maxLength={200}
                  onChange={(e) => setValue(e.target.value)}
                />
              )}
            </div>
          ) : null}
          <div className="grid gap-1.5">
            <Label htmlFor="correct-note">{t("note")}</Label>
            <Input id="correct-note" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                {t("cancel")}
              </Button>
            </DialogClose>
            <Button type="submit" disabled={pending || !attribute || !value}>
              {t("save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
