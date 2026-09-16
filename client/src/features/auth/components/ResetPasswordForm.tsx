import { zodResolver } from "@hookform/resolvers/zod";
import { authSchemas } from "@inventory/shared";
import { isAxiosError } from "axios";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { useCompletePasswordReset } from "../hooks";
import type { LoginLocationState } from "../pages/LoginPage";
import { ResetLinkProblem } from "./ResetLinkProblem";

// The shared schema checks the password policy; confirming it is client-only, like register.
const resetPasswordFormSchema = authSchemas.passwordResetCompleteSchema
  .omit({ token: true })
  .extend({ confirmPassword: z.string().min(1, "Please confirm your password") })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords must match",
    path: ["confirmPassword"],
  });

type ResetPasswordFormValues = z.infer<typeof resetPasswordFormSchema>;

export function ResetPasswordForm({ token }: { token: string }) {
  const navigate = useNavigate();
  const completeResetMutation = useCompletePasswordReset();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordFormSchema),
    // Validates while typing so the policy feedback is live.
    mode: "onChange",
  });

  const onSubmit = handleSubmit(({ newPassword }) => {
    completeResetMutation.mutate(
      { token, newPassword },
      {
        onSuccess: () => {
          const state: LoginLocationState = { notice: "Password updated — sign in" };
          navigate("/login", { replace: true, state });
        },
        onError: (error) => {
          const status = isAxiosError(error) ? error.response?.status : undefined;
          if (status !== 401) {
            toast.error("Could not reset your password. Please try again.");
          }
        },
      },
    );
  });

  // A link that expired or was used after the check passed.
  if (isAxiosError(completeResetMutation.error) && completeResetMutation.error.response?.status === 401) {
    return <ResetLinkProblem error={completeResetMutation.error} />;
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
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
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="confirmPassword">Confirm password</Label>
        <Input
          id="confirmPassword"
          type="password"
          autoComplete="new-password"
          {...register("confirmPassword")}
        />
        {errors.confirmPassword && (
          <p className="text-sm text-destructive">{errors.confirmPassword.message}</p>
        )}
      </div>
      <Button type="submit" disabled={isSubmitting || completeResetMutation.isPending}>
        Set new password
      </Button>
    </form>
  );
}
