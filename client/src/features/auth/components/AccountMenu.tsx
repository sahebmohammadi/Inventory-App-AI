import { ChevronDown, LogOut, User as UserIcon } from "lucide-react";
import { Link, useNavigate } from "react-router";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { APP_PATHS } from "@/lib/appPaths";

import { useLogout, useMe } from "../hooks";

function initialsOf(displayName: string) {
  const words = displayName.trim().split(/\s+/).filter(Boolean);
  const initials = words.slice(0, 2).map((word) => word[0] ?? "");
  return initials.join("").toUpperCase() || "?";
}

export function AccountMenu() {
  const navigate = useNavigate();
  const meQuery = useMe();
  const logoutMutation = useLogout();

  if (meQuery.isPending) {
    return <Skeleton className="h-8 w-8 rounded-full sm:w-32" />;
  }

  const user = meQuery.data;

  if (!user) {
    return (
      <Button variant="outline" size="sm" asChild>
        <Link to="/login">
          <UserIcon data-icon="inline-start" />
          Login
        </Link>
      </Button>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className="gap-2">
          <Avatar className="size-6">
            <AvatarFallback>{initialsOf(user.displayName)}</AvatarFallback>
          </Avatar>
          <span className="hidden max-w-36 truncate sm:inline">{user.displayName}</span>
          <ChevronDown className="size-3.5 opacity-60" aria-hidden="true" />
          <span className="sr-only">Account</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-48">
        <DropdownMenuLabel className="truncate">{user.email}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to={APP_PATHS.profile}>
            <UserIcon aria-hidden="true" />
            Profile
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={logoutMutation.isPending}
          onSelect={() =>
            logoutMutation.mutate(undefined, {
              onSuccess: () => navigate("/login", { replace: true }),
            })
          }
        >
          <LogOut aria-hidden="true" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
