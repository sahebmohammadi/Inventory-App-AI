import type { User, UserPatchInput } from "@inventory/shared";
import { useState } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useMe } from "@/features/auth/hooks";

import {
  useIssueTempPassword,
  usePatchUser,
  useResendVerification,
  useUnlinkTelegram,
  useVerifyManually,
} from "../hooks";
import type { UserActionKind } from "../lib/userActions";
import { userErrorMessage } from "../lib/userErrorMessage";
import { ChangeRoleDialog } from "./ChangeRoleDialog";
import { RejectDialog } from "./RejectDialog";
import { TempPasswordDialog } from "./TempPasswordDialog";
import { UserRowMenu } from "./UserRowMenu";
import { VerifyManuallyDialog } from "./VerifyManuallyDialog";

type DialogKind = Extract<
  UserActionKind,
  "reject" | "changeRole" | "verifyManually" | "tempPassword" | "unlinkTelegram"
>;

const DIALOG_KINDS: ReadonlySet<string> = new Set<DialogKind>([
  "reject",
  "changeRole",
  "verifyManually",
  "tempPassword",
  "unlinkTelegram",
]);

/**
 * Every admin action for one row: the menu, the confirmations the destructive ones need, and
 * the mutations behind them. A refusal stays inside its dialog so the admin can read it and try
 * something else; actions that take no confirmation report through a toast.
 */
export function UserRowActions({ target }: { target: User }) {
  const me = useMe();
  const isSelf = me.data?._id === target._id;
  const [dialog, setDialog] = useState<DialogKind | null>(null);
  const [tempPassword, setTempPassword] = useState<string>();

  const patchUser = usePatchUser();
  const resendVerification = useResendVerification();
  const verifyManually = useVerifyManually();
  const issueTempPassword = useIssueTempPassword();
  const unlinkTelegram = useUnlinkTelegram();

  function closeDialog() {
    setDialog(null);
    setTempPassword(undefined);
  }

  function patch(input: UserPatchInput, successMessage: string, onDone?: () => void) {
    patchUser.mutate(
      { id: target._id, input },
      {
        onSuccess: () => {
          toast.success(successMessage);
          onDone?.();
        },
        onError: (error) => {
          if (!onDone) toast.error(userErrorMessage(error));
        },
      },
    );
  }

  function select(kind: UserActionKind) {
    if (DIALOG_KINDS.has(kind)) {
      patchUser.reset();
      verifyManually.reset();
      issueTempPassword.reset();
      unlinkTelegram.reset();
      setDialog(kind as DialogKind);
      return;
    }
    if (kind === "approve") {
      patch({ status: "ACTIVE" }, `${target.displayName} approved.`);
    } else if (kind === "reinstate") {
      patch({ status: "ACTIVE" }, `${target.displayName} reinstated.`);
    } else if (kind === "resendVerification") {
      resendVerification.mutate(target._id, {
        onSuccess: () => toast.success(`Verification email sent to ${target.email}.`),
        onError: (error) => toast.error(userErrorMessage(error)),
      });
    }
  }

  return (
    <>
      <UserRowMenu target={target} signedInId={me.data?._id} onSelect={select} />

      {dialog === "reject" && (
        <RejectDialog
          target={target}
          onOpenChange={(open) => !open && closeDialog()}
          isPending={patchUser.isPending}
          errorMessage={patchUser.error ? userErrorMessage(patchUser.error) : undefined}
          onConfirm={(input) =>
            patch(input, `${target.displayName} rejected.`, closeDialog)
          }
        />
      )}

      {dialog === "changeRole" && (
        <ChangeRoleDialog
          target={target}
          onOpenChange={(open) => !open && closeDialog()}
          isPending={patchUser.isPending}
          errorMessage={patchUser.error ? userErrorMessage(patchUser.error) : undefined}
          onConfirm={() =>
            patch(
              { role: target.role === "ADMIN" ? "STAFF" : "ADMIN" },
              target.role === "ADMIN"
                ? `${target.displayName} is now staff.`
                : `${target.displayName} is now an admin.`,
              closeDialog,
            )
          }
        />
      )}

      {dialog === "verifyManually" && (
        <VerifyManuallyDialog
          target={target}
          onOpenChange={(open) => !open && closeDialog()}
          isPending={verifyManually.isPending}
          errorMessage={verifyManually.error ? userErrorMessage(verifyManually.error) : undefined}
          onConfirm={() =>
            verifyManually.mutate(target._id, {
              onSuccess: () => {
                toast.success(`${target.email} marked as verified.`);
                closeDialog();
              },
            })
          }
        />
      )}

      {dialog === "tempPassword" && (
        <TempPasswordDialog
          target={target}
          isSelf={isSelf}
          password={tempPassword}
          onOpenChange={(open) => !open && closeDialog()}
          isPending={issueTempPassword.isPending}
          errorMessage={
            issueTempPassword.error ? userErrorMessage(issueTempPassword.error) : undefined
          }
          onConfirm={() =>
            issueTempPassword.mutate(target._id, {
              onSuccess: ({ temporaryPassword }) => setTempPassword(temporaryPassword),
            })
          }
        />
      )}

      {dialog === "unlinkTelegram" && (
        <AlertDialog open onOpenChange={(open) => !open && closeDialog()}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Unlink Telegram from {target.displayName}?</AlertDialogTitle>
              <AlertDialogDescription>
                They'll sign in with their password only, and the bot will stop reaching them.
                They can link Telegram again from their profile.
              </AlertDialogDescription>
            </AlertDialogHeader>
            {unlinkTelegram.error && (
              <p role="alert" className="text-sm text-destructive">
                {userErrorMessage(unlinkTelegram.error)}
              </p>
            )}
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <Button
                type="button"
                variant="destructive"
                disabled={unlinkTelegram.isPending}
                onClick={() =>
                  unlinkTelegram.mutate(target._id, {
                    onSuccess: () => {
                      toast.success(`Telegram unlinked from ${target.displayName}.`);
                      closeDialog();
                    },
                  })
                }
              >
                {unlinkTelegram.isPending ? "Unlinking…" : "Unlink Telegram"}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </>
  );
}
