import { zodResolver } from "@hookform/resolvers/zod";
import { authSchemas } from "@inventory/shared";
import type { ChangePasswordInput } from "@inventory/shared";
import { isAxiosError } from "axios";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { useChangePassword } from "../hooks";
import { landingRouteFor } from "../lib/landingRoute";

// The shared schema leaves currentPassword optional because only the Account state decides
// whether it's needed; each mode narrows it here.
const voluntaryChangeSchema = authSchemas.changePasswordSchema.extend({
  currentPassword: z.string().min(1, "Enter your current password"),
});
const forcedChangeSchema = authSchemas.changePasswordSchema.omit({ currentPassword: true });

export function ChangePasswordForm({ forced }: { forced: boolean }) {
  const navigate = useNavigate();
  const changePasswordMutation = useChangePassword();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordInput>({
    resolver: zodResolver(forced ? forcedChangeSchema : voluntaryChangeSchema),
    mode: "onTouched",
  });

  const onSubmit = handleSubmit(({ currentPassword, newPassword }) => {
    changePasswordMutation.mutate(forced ? { newPassword } : { currentPassword, newPassword }, {
      onSuccess: (user) => navigate(landingRouteFor(user), { replace: true }),
      onError: (error) => {
        const code = isAxiosError(error) ? error.response?.data?.error?.code : undefined;
        if (code === "INVALID_CREDENTIALS") {
          setError("currentPassword", { message: "Current password is incorrect." });
          return;
        }
        toast.error("Could not change your password. Please try again.");
      },
    });
  });

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      {forced && (
        <p className="text-sm text-muted-foreground">
          You're using a temporary password. Choose a new one to continue.
        </p>
      )}
      {!forced && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="currentPassword">Current password</Label>
          <Input
            id="currentPassword"
            type="password"
            autoComplete="current-password"
            {...register("currentPassword")}
          />
          {errors.currentPassword && (
            <p className="text-sm text-destructive">{errors.currentPassword.message}</p>
          )}
        </div>
      )}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="newPassword">New password</Label>
        <Input
          id="newPassword"
          type="password"
          autoComplete="new-password"
          {...register("newPassword")}
        />
        {errors.newPassword && (
          <p className="text-sm text-destructive">{errors.newPassword.message}</p>
        )}
        <p className="text-xs text-muted-foreground">
          At least 10 characters, with a letter and a digit.
        </p>
      </div>
      <Button type="submit" disabled={isSubmitting || changePasswordMutation.isPending}>
        Change password
      </Button>
    </form>
  );
}
