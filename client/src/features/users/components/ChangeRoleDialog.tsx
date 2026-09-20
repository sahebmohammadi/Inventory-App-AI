import type { User } from "@inventory/shared";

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

interface ChangeRoleDialogProps {
  target: User;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  isPending: boolean;
  errorMessage?: string;
}

/**
 * Promote or demote. Demotion can be refused by the server when nobody else is left to approve
 * anyone, so the dialog stays open to say so rather than closing on a failure.
 */
export function ChangeRoleDialog({
  target,
  onOpenChange,
  onConfirm,
  isPending,
  errorMessage,
}: ChangeRoleDialogProps) {
  const promoting = target.role !== "ADMIN";

  return (
    <AlertDialog open onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {promoting ? `Make ${target.displayName} an admin?` : `Make ${target.displayName} staff?`}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {promoting
              ? "They'll be able to approve accounts, manage credentials, and change settings."
              : "They'll keep access to products, categories, suppliers and movements, and lose everything admin-only."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {errorMessage && (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button
            type="button"
            variant={promoting ? "default" : "destructive"}
            disabled={isPending}
            onClick={onConfirm}
          >
            {isPending ? "Saving…" : promoting ? "Make admin" : "Make staff"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
