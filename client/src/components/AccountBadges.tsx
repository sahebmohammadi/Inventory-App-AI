import type { AccountStatus, Role } from "@inventory/shared";
import { ShieldCheck, User } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { ToneBadge, type BadgeTone } from "@/components/ToneBadge";

const ROLE_BADGE: Record<Role, { label: string; tone: BadgeTone; icon: LucideIcon }> = {
  ADMIN: { label: "Admin", tone: "accent", icon: ShieldCheck },
  STAFF: { label: "Staff", tone: "neutral", icon: User },
};

const STATUS_BADGE: Record<AccountStatus, { label: string; tone: BadgeTone }> = {
  ACTIVE: { label: "Active", tone: "success" },
  PENDING: { label: "Pending", tone: "warning" },
  REJECTED: { label: "Rejected", tone: "danger" },
};

export function RoleBadge({ role }: { role: Role }) {
  const { label, tone, icon } = ROLE_BADGE[role];
  return (
    <ToneBadge tone={tone} icon={icon}>
      {label}
    </ToneBadge>
  );
}

export function StatusBadge({ status }: { status: AccountStatus }) {
  const { label, tone } = STATUS_BADGE[status];
  return <ToneBadge tone={tone}>{label}</ToneBadge>;
}
