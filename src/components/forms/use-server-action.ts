"use client";

import { useRouter } from "next/navigation";
import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import { toast } from "sonner";
import { useTranslateKey } from "@/components/forms/use-translate-key";
import type { ActionResult } from "@/server/actions/result";

type RunOptions<F extends FieldValues> = {
  success?: string;
  setError?: UseFormSetError<F>;
  onSuccess?: () => void;
  refresh?: boolean;
};

/** Runs a server action: maps field errors onto the form, toasts the outcome, refreshes data. */
export function useServerAction() {
  const translate = useTranslateKey();
  const router = useRouter();

  return async function runAction<T, F extends FieldValues = FieldValues>(
    action: () => Promise<ActionResult<T>>,
    { success, setError, onSuccess, refresh = true }: RunOptions<F> = {},
  ): Promise<T | undefined> {
    const result = await action();
    if (!result.ok) {
      if (setError) {
        for (const [field, messages] of Object.entries(result.fieldErrors ?? {})) {
          setError(field as Path<F>, { message: messages[0] });
        }
      }
      toast.error(translate(`errors.${result.messageKey}`));
      return undefined;
    }
    if (success) toast.success(success);
    onSuccess?.();
    if (refresh) router.refresh();
    return result.data;
  };
}
