import { zodResolver } from "@hookform/resolvers/zod";
import { authSchemas } from "@inventory/shared";
import type { SetPasswordInput } from "@inventory/shared";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { errorCodeOf } from "@/lib/api";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";

import { useSetPassword } from "../hooks";

/** Adds a password Credential to an Account that signs in with Telegram only. */
export function SetPasswordForm({ onDone }: { onDone: () => void }) {
  const setPassword = useSetPassword();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SetPasswordInput>({
    resolver: zodResolver(authSchemas.setPasswordSchema),
    mode: "onTouched",
  });

  const onSubmit = handleSubmit((input) => {
    setPassword.mutate(input, {
      onSuccess: () => {
        toast.success("Password added. You can now sign in with your email and password.");
        onDone();
      },
      onError: (error) => {
        if (errorCodeOf(error) === "PASSWORD_ALREADY_SET") {
          toast.error("This account already has a password.");
          onDone();
          return;
        }
        toast.error("Could not add a password. Please try again.");
      },
    });
  });

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2" noValidate>
      <Label htmlFor="newAccountPassword">New password</Label>
      <PasswordInput id="newAccountPassword" autoComplete="new-password" {...register("password")} />
      {errors.password && <p className="text-sm text-destructive">{errors.password.message}</p>}
      <p className="text-xs text-muted-foreground">At least 10 characters, with a letter and a digit.</p>
      <div className="flex gap-2">
        <Button type="submit" disabled={setPassword.isPending}>
          Add password
        </Button>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
