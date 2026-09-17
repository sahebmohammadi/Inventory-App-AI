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
import { PasswordInput } from "@/components/ui/password-input";

import { useRegister } from "../hooks";
import { landingRouteFor } from "../lib/landingRoute";
import type { VerifyEmailLocationState } from "../pages/VerifyEmailPage";
import { rateLimitMessage } from "../lib/rateLimit";

// Extends the shared registerSchema with a client-only confirm-password check (PRD §11);
// only displayName/email/password are ever sent to the server.
const registerFormSchema = authSchemas.registerSchema
  .extend({ confirmPassword: z.string().min(1, "Please confirm your password") })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords must match",
    path: ["confirmPassword"],
  });

type RegisterFormValues = z.infer<typeof registerFormSchema>;

export function RegisterForm() {
  const navigate = useNavigate();
  const registerMutation = useRegister();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerFormSchema),
    mode: "onTouched",
  });

  const onSubmit = handleSubmit(({ displayName, email, password }) => {
    registerMutation.mutate(
      { displayName, email, password },
      {
        onSuccess: ({ user, devMailUrl }) => {
          const state: VerifyEmailLocationState = { devMailUrl };
          navigate(landingRouteFor(user), { replace: true, state });
        },
        onError: (error) => {
          const code = isAxiosError(error) ? error.response?.data?.error?.code : undefined;
          const rateLimited = rateLimitMessage(error);
          if (rateLimited) {
            setError("root.serverError", { message: rateLimited });
            return;
          }
          if (code === "DUPLICATE_EMAIL") {
            setError("email", { message: "An account with this email already exists." });
            return;
          }
          toast.error("Could not create your account. Please try again.");
        },
      },
    );
  });

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="displayName">Name</Label>
        <Input id="displayName" autoComplete="name" {...register("displayName")} />
        {errors.displayName && (
          <p className="text-sm text-destructive">{errors.displayName.message}</p>
        )}
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="email">Email</Label>
        <Input id="email" type="email" autoComplete="email" {...register("email")} />
        {errors.email && <p className="text-sm text-destructive">{errors.email.message}</p>}
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="password">Password</Label>
        <PasswordInput
          id="password"
          autoComplete="new-password"
          {...register("password")}
        />
        {errors.password && <p className="text-sm text-destructive">{errors.password.message}</p>}
        <p className="text-xs text-muted-foreground">
          At least 10 characters, with a letter and a digit.
        </p>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="confirmPassword">Confirm password</Label>
        <PasswordInput
          id="confirmPassword"
          autoComplete="new-password"
          {...register("confirmPassword")}
        />
        {errors.confirmPassword && (
          <p className="text-sm text-destructive">{errors.confirmPassword.message}</p>
        )}
      </div>
      {errors.root?.serverError && (
        <p role="alert" className="text-sm text-destructive">
          {errors.root.serverError.message}
        </p>
      )}
      <Button type="submit" disabled={isSubmitting}>
        Create account
      </Button>
    </form>
  );
}
