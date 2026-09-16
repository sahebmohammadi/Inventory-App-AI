import { zodResolver } from "@hookform/resolvers/zod";
import { authSchemas } from "@inventory/shared";
import type { User } from "@inventory/shared";
import { isAxiosError } from "axios";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { useCompleteTelegramProfile } from "../hooks";

const profileFormSchema = authSchemas.telegramCompleteSchema.pick({
  displayName: true,
  email: true,
});

type ProfileFormValues = { displayName: string; email: string };

interface TelegramProfileFormProps {
  sessionId: string;
  prefillDisplayName: string;
  onSignedIn: (user: User) => void;
  onAwaitingEmailConfirm: (devMailUrl?: string) => void;
  onStartOver: () => void;
}

/**
 * Profile-completion step for an unrecognised Telegram id (auth PRD §4 step 5): case (i) a
 * brand-new email signs in directly, case (ii) an email with no Linked Telegram waits on a
 * Link confirmation email, case (iii) an email with a different Linked Telegram is refused.
 */
export function TelegramProfileForm({
  sessionId,
  prefillDisplayName,
  onSignedIn,
  onAwaitingEmailConfirm,
  onStartOver,
}: TelegramProfileFormProps) {
  const completeMutation = useCompleteTelegramProfile();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileFormSchema),
    mode: "onTouched",
    defaultValues: { displayName: prefillDisplayName, email: "" },
  });

  const onSubmit = handleSubmit(({ displayName, email }) => {
    completeMutation.mutate(
      { sessionId, displayName, email },
      {
        onSuccess: (response) => {
          if (response.status === "CONSUMED") {
            onSignedIn(response.user);
            return;
          }
          onAwaitingEmailConfirm(response.devMailUrl);
        },
        onError: (error) => {
          const code = isAxiosError(error) ? error.response?.data?.error?.code : undefined;
          if (code === "TELEGRAM_ALREADY_LINKED") {
            setError("email", {
              message:
                "This account already has a different Linked Telegram. Ask an admin to unlink it.",
            });
            return;
          }
          if (code === "SESSION_EXPIRED" || code === "RATE_LIMITED") {
            toast.error("This sign-in attempt has expired. Start over.");
            onStartOver();
            return;
          }
          toast.error("Could not create your account. Please try again.");
        },
      },
    );
  });

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <p className="text-sm text-muted-foreground">
        We don&apos;t recognize this Telegram account yet. Your email is your account
        identity — it&apos;s how you&apos;ll be recognized if you ever sign in a different way.
      </p>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="telegram-profile-displayName">Name</Label>
        <Input id="telegram-profile-displayName" autoComplete="name" {...register("displayName")} />
        {errors.displayName && (
          <p className="text-sm text-destructive">{errors.displayName.message}</p>
        )}
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="telegram-profile-email">Email</Label>
        <Input
          id="telegram-profile-email"
          type="email"
          autoComplete="email"
          {...register("email")}
        />
        {errors.email && <p className="text-sm text-destructive">{errors.email.message}</p>}
      </div>
      <Button type="submit" disabled={isSubmitting}>
        Continue
      </Button>
      <Button type="button" variant="ghost" size="sm" onClick={onStartOver}>
        Start over
      </Button>
    </form>
  );
}
