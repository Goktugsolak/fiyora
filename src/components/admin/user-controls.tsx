"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { changeUserRoleAction, setUserBannedAction } from "@/app/admin/actions";
import { useServerAction } from "@/components/forms/use-server-action";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";

type Props = {
  userId: string;
  role: "CUSTOMER" | "SELLER" | "ADMIN";
  banned: boolean;
  isSelf: boolean;
};

/**
 * Role (customer ↔ admin) and block toggle. SELLER is managed on the seller page (ADR-018), so it is
 * not offered here. The services enforce every rule again (last admin, self-block…).
 */
export function UserControls({ userId, role, banned, isSelf }: Props) {
  const t = useTranslations("admin.users");
  const tRole = useTranslations("roles");
  const run = useServerAction();
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex flex-wrap items-center gap-2">
      {role === "SELLER" ? (
        <span className="text-xs text-muted-foreground">{t("sellerManaged")}</span>
      ) : (
        <NativeSelect
          aria-label={t("role")}
          value={role}
          disabled={pending}
          className="h-8 w-36"
          onChange={(e) => {
            const next = e.target.value;
            startTransition(async () => {
              await run(() => changeUserRoleAction(userId, next), { success: t("roleChanged") });
            });
          }}
        >
          <option value="CUSTOMER">{tRole("CUSTOMER")}</option>
          <option value="ADMIN">{tRole("ADMIN")}</option>
        </NativeSelect>
      )}
      {isSelf ? null : (
        <Button
          size="sm"
          variant={banned ? "outline" : "ghost"}
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              await run(() => setUserBannedAction(userId, { banned: !banned }), {
                success: banned ? t("unbanned") : t("banned"),
              });
            })
          }
        >
          {banned ? t("unban") : t("ban")}
        </Button>
      )}
    </div>
  );
}
