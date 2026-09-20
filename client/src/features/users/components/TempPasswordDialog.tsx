import type { User } from "@inventory/shared";
import { Check, Copy } from "lucide-react";
import { useState } from "react";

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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface TempPasswordDialogProps {
  target: User;
  isSelf: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  isPending: boolean;
  /** The plaintext, once the server has issued it. Its presence switches to the reveal step. */
  password?: string;
  errorMessage?: string;
}

/**
 * Two steps: name every consequence, then show the password once. The plaintext lives only in
 * this component's props — it is never toasted, stored, or written to a query cache, and closing
 * the reveal is final (root rule 4).
 */
export function TempPasswordDialog({
  target,
  isSelf,
  onOpenChange,
  onConfirm,
  isPending,
  password,
  errorMessage,
}: TempPasswordDialogProps) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(password ?? "");
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  if (password !== undefined) {
    return (
      <Dialog open onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Temporary password for {target.displayName}</DialogTitle>
            <DialogDescription>
              This is the only time it's shown. Copy it now and pass it on yourself — closing this
              dialog is final.
              {isSelf && " You'll be asked to change it the next time you go anywhere in the app."}
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-2 rounded-lg border bg-muted/40 p-3">
            <code className="flex-1 font-mono text-sm break-all">{password}</code>
            <Button variant="outline" size="sm" onClick={() => void copy()}>
              {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
          <DialogFooter>
            <Button type="button" onClick={() => onOpenChange(false)}>
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <AlertDialog open onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Issue a temporary password to {target.displayName}?</AlertDialogTitle>
          <AlertDialogDescription>
            This overwrites their current password, forces them to change it at their next sign-in,
            and ends every session they have open.
            {isSelf && " That includes this one — you'll be sent to change your password."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {errorMessage && (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button type="button" variant="destructive" disabled={isPending} onClick={onConfirm}>
            {isPending ? "Issuing…" : "Issue password"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
