import { zodResolver } from "@hookform/resolvers/zod";
import { userSchemas } from "@inventory/shared";
import type { User, UserPatchInput } from "@inventory/shared";
import { useForm } from "react-hook-form";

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
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

interface RejectDialogProps {
  target: User;
  onOpenChange: (open: boolean) => void;
  onConfirm: (input: UserPatchInput) => void;
  isPending: boolean;
  /** A refusal from the server, already turned into friendly copy. */
  errorMessage?: string;
}

/**
 * Rejection needs a reason: it's the only thing `/rejected` can show the person it shut out.
 * The requirement lives in `userPatchSchema`'s refinement, so this form validates with the very
 * schema the server uses rather than a second rule that could drift from it (root rule 5).
 */
export function RejectDialog({
  target,
  onOpenChange,
  onConfirm,
  isPending,
  errorMessage,
}: RejectDialogProps) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<UserPatchInput>({
    resolver: zodResolver(userSchemas.userPatchSchema),
    defaultValues: { status: "REJECTED", statusReason: "" },
    mode: "onSubmit",
  });

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reject {target.displayName}?</DialogTitle>
          <DialogDescription>
            They'll be signed out everywhere and shown this reason. You can reinstate them later.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onConfirm)} className="flex flex-col gap-4" noValidate>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="reject-reason">Reason</Label>
            <Textarea
              id="reject-reason"
              rows={3}
              aria-invalid={errors.statusReason ? true : undefined}
              aria-describedby={errors.statusReason ? "reject-reason-error" : undefined}
              {...register("statusReason")}
            />
            {errors.statusReason && (
              <p id="reject-reason-error" className="text-sm text-destructive">
                {errors.statusReason.message}
              </p>
            )}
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
            <Button type="submit" variant="destructive" disabled={isPending}>
              {isPending ? "Rejecting…" : "Reject"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
