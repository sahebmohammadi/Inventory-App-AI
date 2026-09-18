import { zodResolver } from "@hookform/resolvers/zod";
import { authSchemas } from "@inventory/shared";
import type { LoginInput } from "@inventory/shared";
import { isAxiosError } from "axios";
import { useForm } from "react-hook-form";
import { Link, useNavigate, useSearchParams } from "react-router";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";

import { useLogin } from "../hooks";
import { postSignInRoute } from "../lib/landingRoute";
import { rateLimitMessage } from "../lib/rateLimit";

export function LoginForm() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const loginMutation = useLogin();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(authSchemas.loginSchema),
    mode: "onTouched",
  });

  const onSubmit = handleSubmit((values) => {
    loginMutation.mutate(values, {
      onSuccess: (user) => navigate(postSignInRoute(user, searchParams), { replace: true }),
      onError: (error) => {
        const code = isAxiosError(error) ? error.response?.data?.error?.code : undefined;

        const rateLimited = rateLimitMessage(error);
        if (rateLimited) {
          setError("root.serverError", { message: rateLimited });
          return;
        }
        if (code === "INVALID_CREDENTIALS") {
          setError("password", { message: "Incorrect email or password." });
          return;
        }
        if (code === "ACCOUNT_LOCKED") {
          toast.error("Too many failed attempts. Try again in a few minutes.");
          return;
        }
        toast.error("Could not sign in. Please try again.");
      },
    });
  });

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="email">Email</Label>
        <Input id="email" type="email" autoComplete="email" {...register("email")} />
        {errors.email && <p className="text-sm text-destructive">{errors.email.message}</p>}
      </div>
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor="password">Password</Label>
          <Link
            to="/forgot-password"
            className="text-sm text-primary underline-offset-4 hover:underline"
          >
            Forgot password?
          </Link>
        </div>
        <PasswordInput
          id="password"
          autoComplete="current-password"
          {...register("password")}
        />
        {errors.password && <p className="text-sm text-destructive">{errors.password.message}</p>}
      </div>
      {errors.root?.serverError && (
        <p role="alert" className="text-sm text-destructive">
          {errors.root.serverError.message}
        </p>
      )}
      <Button type="submit" disabled={isSubmitting}>
        Sign in
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        Don&apos;t have an account?{" "}
        <Link to="/register" className="text-primary underline-offset-4 hover:underline">
          Sign up
        </Link>
      </p>
    </form>
  );
}
