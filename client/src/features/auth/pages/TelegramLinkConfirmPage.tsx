import { useEffect, useState } from "react";
import type { ErrorCode } from "@inventory/shared";
import { isAxiosError } from "axios";
import { Link, useSearchParams } from "react-router";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import { useConfirmTelegramLink } from "../hooks";

const ERROR_MESSAGES: Partial<Record<ErrorCode, string>> = {
  TOKEN_INVALID: "This confirmation link is invalid.",
  TOKEN_EXPIRED: "This confirmation link has expired. Start over from the Telegram tab.",
  TELEGRAM_ALREADY_LINKED: "This Telegram account is already linked to an account.",
};

/** Link confirmation page (auth PRD §4 step 5, case ii) — confirming, success, invalid, expired, already-linked. */
export function TelegramLinkConfirmPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");
  const confirmMutation = useConfirmTelegramLink();
  const [mutationErrorCode, setMutationErrorCode] = useState<ErrorCode>();

  useEffect(() => {
    if (!token) return;
    confirmMutation.mutate(
      { token },
      {
        onError: (error) => {
          const code = isAxiosError(error) ? error.response?.data?.error?.code : undefined;
          setMutationErrorCode((code as ErrorCode | undefined) ?? "TOKEN_INVALID");
        },
      },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const errorCode: ErrorCode | undefined = token ? mutationErrorCode : "TOKEN_INVALID";

  let content: React.ReactNode;

  if (confirmMutation.isSuccess) {
    content = (
      <div className="flex flex-col items-center gap-4 text-center">
        <p className="text-sm text-muted-foreground">
          Telegram is now attached to your account. You can sign in with Telegram from now on.
        </p>
        <Button asChild>
          <Link to="/login?tab=telegram">Sign in with Telegram</Link>
        </Button>
      </div>
    );
  } else if (errorCode) {
    content = (
      <p className="text-sm text-destructive">
        {ERROR_MESSAGES[errorCode] ?? "Something went wrong. Please try again."}
      </p>
    );
  } else {
    content = <p className="text-sm text-muted-foreground">Confirming…</p>;
  }

  return (
    <div className="flex flex-1 items-center justify-center">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Confirm Telegram sign-in</CardTitle>
        </CardHeader>
        <CardContent>{content}</CardContent>
      </Card>
    </div>
  );
}
