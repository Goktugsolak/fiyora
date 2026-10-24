"use client";

import type * as React from "react";
import { NativeSelect } from "@/components/ui/native-select";

/** A select inside a GET form that submits on change. Without JS the form's button still works. */
export function AutoSubmitSelect(props: React.ComponentProps<typeof NativeSelect>) {
  return <NativeSelect {...props} onChange={(e) => e.currentTarget.form?.requestSubmit()} />;
}
