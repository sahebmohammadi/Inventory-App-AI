import { useState } from "react";
import type { CredentialMethod, User } from "@inventory/shared";
import { Link } from "react-router";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { errorCodeOf } from "@/lib/api";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

import { useRemoveCredential } from "../hooks";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { SetPasswordForm } from "./SetPasswordForm";
import { TelegramLinkPanel } from "./TelegramLinkPanel";

const ONLY_CREDENTIAL_HINT = "Your only way to sign in — add another before removing it.";

/** The ways this Account can sign in. It always keeps at least one (the Credential invariant). */
export function CredentialPanel({ user }: { user: User }) {
  const [addingPassword, setAddingPassword] = useState(false);
  const removeCredential = useRemoveCredential();
  const hasTelegram = user.telegramId != null;
  const credentialCount = Number(user.hasPassword) + Number(hasTelegram);

  function remove(method: CredentialMethod) {
    removeCredential.mutate(method, {
      onSuccess: () =>
        toast.success(method === "password" ? "Password removed." : "Telegram unlinked."),
      onError: (error) =>
        toast.error(
          errorCodeOf(error) === "LAST_CREDENTIAL"
            ? "You can't remove your only way to sign in."
            : "Could not remove it. Please try again.",
        ),
    });
  }

  function removeButton(method: CredentialMethod, label: string, description: string) {
    const isOnly = credentialCount === 1;
    return (
      <div className="flex flex-col items-end gap-1">
        <ConfirmDialog
          trigger={
            <Button
              variant="outline"
              size="sm"
              disabled={isOnly}
              loading={removeCredential.isPending}
            >
              {label}
            </Button>
          }
          title={`${label}?`}
          description={description}
          confirmLabel={label}
          onConfirm={() => remove(method)}
        />
        {isOnly && <p className="text-xs text-muted-foreground">{ONLY_CREDENTIAL_HINT}</p>}
      </div>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Sign-in methods</CardTitle>
        <CardDescription>Both reach this same account.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col divide-y">
        <section aria-label="Password" className="flex flex-col gap-3 pb-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex flex-col gap-1">
              <p className="font-medium">Password</p>
              <Badge variant={user.hasPassword ? "secondary" : "outline"}>
                {user.hasPassword ? "Set" : "Not set"}
              </Badge>
            </div>
            {user.hasPassword ? (
              <div className="flex flex-wrap items-start gap-2">
                <Button variant="ghost" size="sm" asChild>
                  <Link to="/change-password">Change password</Link>
                </Button>
                {removeButton(
                  "password",
                  "Remove password",
                  "You'll only be able to sign in with Telegram. You can add a password again later.",
                )}
              </div>
            ) : (
              !addingPassword && (
                <Button size="sm" onClick={() => setAddingPassword(true)}>
                  Add password
                </Button>
              )
            )}
          </div>
          {addingPassword && <SetPasswordForm onDone={() => setAddingPassword(false)} />}
        </section>

        <section aria-label="Telegram" className="flex flex-col gap-3 pt-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex flex-col gap-1">
              <p className="font-medium">Telegram</p>
              <Badge variant={hasTelegram ? "secondary" : "outline"}>
                {hasTelegram ? `Linked${user.telegramUsername ? ` as @${user.telegramUsername}` : ""}` : "Not linked"}
              </Badge>
            </div>
            {hasTelegram
              ? removeButton(
                  "telegram",
                  "Unlink Telegram",
                  "You'll only be able to sign in with your email and password. You can link Telegram again later.",
                )
              : null}
          </div>
          {!hasTelegram && <TelegramLinkPanel />}
        </section>
      </CardContent>
    </Card>
  );
}
