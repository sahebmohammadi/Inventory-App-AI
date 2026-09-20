import type { User } from "@inventory/shared";
import { MoreHorizontal } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useCan } from "@/features/auth/hooks";

import type { UserActionDescriptor, UserActionKind } from "../lib/userActions";
import { userActionsFor } from "../lib/userActions";

interface UserRowMenuProps {
  target: User;
  signedInId?: string;
  onSelect: (kind: UserActionKind) => void;
}

function ActionItem({
  action,
  onSelect,
}: {
  action: UserActionDescriptor;
  onSelect: (kind: UserActionKind) => void;
}) {
  const item = (
    <DropdownMenuItem
      aria-disabled={action.blocked ? true : undefined}
      variant={action.destructive && !action.blocked ? "destructive" : "default"}
      className={action.blocked ? "opacity-60" : undefined}
      onSelect={(event) => {
        // Blocked items stay focusable and hoverable so their tooltip can open — which a
        // genuinely `disabled` item could never do — so the refusal happens here instead.
        if (action.blocked) event.preventDefault();
        else onSelect(action.kind);
      }}
    >
      <span className="flex flex-col gap-0.5">
        <span>{action.label}</span>
        {action.blocked && (
          <span className="text-xs text-muted-foreground">{action.blocked.short}</span>
        )}
      </span>
    </DropdownMenuItem>
  );

  if (!action.blocked) return item;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{item}</TooltipTrigger>
      <TooltipContent side="left">{action.blocked.detail}</TooltipContent>
    </Tooltip>
  );
}

/**
 * One `…` menu per row, in two labelled groups: what the Account's status and role may become,
 * and what can be done about the ways it signs in. Each group appears only for a Role the
 * permission map grants it (root rule 6).
 */
export function UserRowMenu({ target, signedInId, onSelect }: UserRowMenuProps) {
  const canManage = useCan("users:manage");
  const canCredentials = useCan("users:credentials");
  const actions = userActionsFor(target, signedInId);
  const statusActions = canManage ? actions.filter((a) => a.permission === "users:manage") : [];
  const credentialActions = canCredentials
    ? actions.filter((a) => a.permission === "users:credentials")
    : [];

  if (statusActions.length === 0 && credentialActions.length === 0) return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${target.displayName}`}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {statusActions.length > 0 && (
          <>
            <DropdownMenuLabel>Status</DropdownMenuLabel>
            {statusActions.map((action) => (
              <ActionItem key={action.kind} action={action} onSelect={onSelect} />
            ))}
          </>
        )}
        {statusActions.length > 0 && credentialActions.length > 0 && <DropdownMenuSeparator />}
        {credentialActions.length > 0 && (
          <>
            <DropdownMenuLabel>Credentials</DropdownMenuLabel>
            {credentialActions.map((action) => (
              <ActionItem key={action.kind} action={action} onSelect={onSelect} />
            ))}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
