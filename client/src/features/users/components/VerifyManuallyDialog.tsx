import type { User } from "@inventory/shared";
import { useState } from "react";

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

interface VerifyManuallyDialogProps {
  target: User;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  isPending: boolean;
  errorMessage?: string;
}

/**
 * Vouching for an address the email pipeline couldn't confirm. Sub-PRD 02 §4 requires a typed
 * confirmation: the admin retypes the address, so the escape hatch can't be taken by a stray
 * click on the wrong row.
 */
export function VerifyManuallyDialog({
  target,
  onOpenChange,
  onConfirm,
  isPending,
  errorMessage,
}: VerifyManuallyDialogProps) {
  const [typed, setTyped] = useState("");
  const matches = typed.trim().toLowerCase() === target.email.toLowerCase();

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Verify {target.displayName}'s email manually?</DialogTitle>
          <DialogDescription>
            This marks the address as verified without an email being confirmed, and records that
            you vouched for it. Type <strong>{target.email}</strong> to confirm.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="verify-email-confirm">Email address</Label>
          <Input
            id="verify-email-confirm"
            type="email"
            autoComplete="off"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
          />
        </div>
        {errorMessage && (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage}
          </p>
        )}
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Cancel
            </Button>
          </DialogClose>
          <Button type="button" disabled={!matches} loading={isPending} onClick={onConfirm}>
            {isPending ? "Verifying…" : "Verify email"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
