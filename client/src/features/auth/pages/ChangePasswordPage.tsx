import { useEffect } from "react";
import { useNavigate } from "react-router";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import { ChangePasswordForm } from "../components/ChangePasswordForm";
import { useMe } from "../hooks";

/**
 * `/change-password`: a voluntary change asks for the current password; a forced change
 * (`mustChangePassword`) doesn't. A Telegram-only person has no password to change yet.
 */
export function ChangePasswordPage() {
  const navigate = useNavigate();
  const meQuery = useMe();

  useEffect(() => {
    if (meQuery.isError) {
      navigate("/login", { replace: true });
    }
  }, [meQuery.isError, navigate]);

  let content: React.ReactNode = null;
  if (meQuery.isPending) {
    content = <p className="text-sm text-muted-foreground">Loading…</p>;
  } else if (meQuery.data && !meQuery.data.hasPassword) {
    content = (
      <p className="text-sm text-muted-foreground">
        You don't have a password yet — add one from your profile.
      </p>
    );
  } else if (meQuery.data) {
    content = <ChangePasswordForm forced={meQuery.data.mustChangePassword} />;
  }

  return (
    <div className="flex flex-1 items-center justify-center">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Change password</CardTitle>
        </CardHeader>
        <CardContent>{content}</CardContent>
      </Card>
    </div>
  );
}
