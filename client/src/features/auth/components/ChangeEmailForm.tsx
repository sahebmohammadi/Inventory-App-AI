import { zodResolver } from "@hookform/resolvers/zod";
import { authSchemas, type PatchEmailInput } from "@inventory/shared";
import { isAxiosError } from "axios";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { useChangeEmail } from "../hooks";
import { rateLimitMessage, retryAfterSeconds } from "../lib/rateLimit";

interface ChangeEmailFormProps {
  currentEmail: string;
  onChanged: (devMailUrl: string | undefined) => void;
  /** Change email shares resend's per-Account limit, so a 429 here starts resend's cooldown too. */
  onRateLimited: (retryAfter: number) => void;
  onCancel: () => void;
}

export function ChangeEmailForm({
  currentEmail,
  onChanged,
  onRateLimited,
  onCancel,
}: ChangeEmailFormProps) {
  const changeEmailMutation = useChangeEmail();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<PatchEmailInput>({
    resolver: zodResolver(authSchemas.patchEmailSchema),
    defaultValues: { email: currentEmail },
    mode: "onTouched",
  });

  const onSubmit = handleSubmit((input) => {
    changeEmailMutation.mutate(input, {
      onSuccess: ({ devMailUrl }) => onChanged(devMailUrl),
      onError: (error) => {
        const rateLimited = rateLimitMessage(error);
        if (rateLimited) {
          const retryAfter = retryAfterSeconds(error);
          if (retryAfter) onRateLimited(retryAfter);
          setError("root.serverError", { message: rateLimited });
          return;
        }
        const code = isAxiosError(error) ? error.response?.data?.error?.code : undefined;
        if (code === "DUPLICATE_EMAIL") {
          setError("email", { message: "An account with this email already exists." });
          return;
        }
        toast.error("Could not change your email. Please try again.");
      },
    });
  });

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3 text-left" noValidate>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="newEmail">New email</Label>
        <Input id="newEmail" type="email" autoComplete="email" {...register("email")} />
        {errors.email && <p className="text-sm text-destructive">{errors.email.message}</p>}
      </div>
      {errors.root?.serverError && (
        <p role="alert" className="text-sm text-destructive">
          {errors.root.serverError.message}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" className="flex-1" disabled={changeEmailMutation.isPending}>
          Update email
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
