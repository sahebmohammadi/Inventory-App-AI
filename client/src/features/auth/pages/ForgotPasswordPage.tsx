import { zodResolver } from "@hookform/resolvers/zod";
import { authSchemas } from "@inventory/shared";
import type { PasswordResetRequestInput } from "@inventory/shared";
import { useForm } from "react-hook-form";
import { Link } from "react-router";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { useRequestPasswordReset } from "../hooks";
import { rateLimitMessage } from "../lib/rateLimit";

/**
 * `/forgot-password`: the confirmation is identical whether or not the email has an Account —
 * only a 429 is told apart, since the per-email limit counts unknown emails too.
 */
export function ForgotPasswordPage() {
  const requestResetMutation = useRequestPasswordReset();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<PasswordResetRequestInput>({
    resolver: zodResolver(authSchemas.passwordResetRequestSchema),
    mode: "onTouched",
  });

  const onSubmit = handleSubmit((values) => {
    requestResetMutation.mutate(values, {
      onError: (error) => {
        const rateLimited = rateLimitMessage(error);
        if (rateLimited) {
          setError("root.serverError", { message: rateLimited });
          return;
        }
        toast.error("Could not send the reset link. Please try again.");
      },
    });
  });

  return (
    <div className="flex flex-1 items-center justify-center">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Reset your password</CardTitle>
        </CardHeader>
        <CardContent>
          {requestResetMutation.isSuccess ? (
            <div className="flex flex-col gap-4 text-center">
              <p role="status" className="text-sm text-muted-foreground">
                If an account exists for that email, we've sent a link to reset your password.
              </p>
              <Button asChild variant="outline">
                <Link to="/login">Back to sign in</Link>
              </Button>
            </div>
          ) : (
            <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" autoComplete="email" {...register("email")} />
                {errors.email && <p className="text-sm text-destructive">{errors.email.message}</p>}
              </div>
              {errors.root?.serverError && (
                <p role="alert" className="text-sm text-destructive">
                  {errors.root.serverError.message}
                </p>
              )}
              <Button type="submit" disabled={isSubmitting || requestResetMutation.isPending}>
                Send reset link
              </Button>
              <p className="text-center text-sm text-muted-foreground">
                <Link to="/login" className="text-primary underline-offset-4 hover:underline">
                  Back to sign in
                </Link>
              </p>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
