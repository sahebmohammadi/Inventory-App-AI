import { useNavigate } from "react-router";

import { Button } from "@/components/ui/button";

import { useLogout } from "../hooks";

export function SignOutButton() {
  const navigate = useNavigate();
  const logoutMutation = useLogout();

  return (
    <Button
      variant="outline"
      disabled={logoutMutation.isPending}
      onClick={() =>
        logoutMutation.mutate(undefined, {
          onSuccess: () => navigate("/login", { replace: true }),
        })
      }
    >
      Sign out
    </Button>
  );
}
