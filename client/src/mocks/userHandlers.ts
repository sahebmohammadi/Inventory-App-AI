import { http, HttpResponse } from "msw";
import type { HttpHandler } from "msw";
import { can, userSchemas } from "@inventory/shared";
import type { ErrorCode, Permission, User, UserQuery } from "@inventory/shared";

import { errorBody, mockAllUsers, mockCurrentUser, mockSaveUser } from "./handlers";

/**
 * `/users`, shaped by the /shared contract: the filters, sort presets and pagination the admin
 * page sends, and every refusal the server can answer with — `SELF_ACTION`, `LAST_ADMIN`,
 * `LAST_CREDENTIAL`, the approval gate's `FORBIDDEN`, and the 400 from a reasonless rejection.
 * The Accounts themselves come from `handlers.ts`, seeded with `seedMockAccount`.
 */

const USERS_PATH = "*/api/users";

function fail(code: ErrorCode, status: number, message: string) {
  return HttpResponse.json(errorBody(code, message), { status });
}

/** The signed-in Account, or the response to send instead when it may not do this. */
function actorOrRefusal(permission: Permission): User | Response {
  const actor = mockCurrentUser();
  if (!actor) return fail("UNAUTHORIZED", 401, "Authentication required");
  if (!can(actor.role, permission)) return fail("FORBIDDEN", 403, "You don't have permission");
  return actor;
}

function isRefusal(value: User | Response): value is Response {
  return value instanceof Response;
}

function targetOr404(id: unknown): User | Response {
  const target = mockAllUsers().find((user) => user._id === id);
  return target ?? fail("NOT_FOUND", 404, "The user was not found");
}

/** Lowercased for `displayName`, matching the server's case-insensitive collation on that sort. */
function sortKey(user: User, sort: UserQuery["sort"]): string {
  if (sort === "displayName") return user.displayName.toLowerCase();
  if (sort === "lastLoginAt") return user.lastLoginAt ?? "";
  return user.createdAt;
}

function matchesSearch(user: User, term: string): boolean {
  return [user.displayName, user.email, user.telegramUsername ?? ""].some((field) =>
    field.toLowerCase().includes(term),
  );
}

function otherActiveAdminExists(exceptId: string): boolean {
  return mockAllUsers().some(
    (user) => user._id !== exceptId && user.role === "ADMIN" && user.status === "ACTIVE",
  );
}

const listUsers = http.get(USERS_PATH, ({ request }) => {
  const actor = actorOrRefusal("users:manage");
  if (isRefusal(actor)) return actor;

  const parsed = userSchemas.userQuerySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!parsed.success) {
    return HttpResponse.json(
      errorBody("VALIDATION_ERROR", "Validation failed", parsed.error.flatten()),
      { status: 400 },
    );
  }
  const { page, limit, status, role, verified, search, sort, order } = parsed.data;
  const term = search?.trim().toLowerCase();
  const direction = order === "asc" ? 1 : -1;

  const matching = mockAllUsers()
    .filter((user) => !status || user.status === status)
    .filter((user) => !role || user.role === role)
    .filter((user) => verified === undefined || user.emailVerified === verified)
    .filter((user) => !term || matchesSearch(user, term))
    .sort(
      (a, b) =>
        (sortKey(a, sort).localeCompare(sortKey(b, sort)) || a._id.localeCompare(b._id)) *
        direction,
    );

  return HttpResponse.json({
    data: matching.slice((page - 1) * limit, page * limit),
    meta: {
      page,
      limit,
      total: matching.length,
      totalPages: Math.ceil(matching.length / limit),
    },
  });
});

const patchUser = http.patch(`${USERS_PATH}/:id`, async ({ request, params }) => {
  const actor = actorOrRefusal("users:manage");
  if (isRefusal(actor)) return actor;
  const target = targetOr404(params.id);
  if (isRefusal(target)) return target;

  const parsed = userSchemas.userPatchSchema.safeParse(await request.json());
  if (!parsed.success) {
    return HttpResponse.json(
      errorBody("VALIDATION_ERROR", "Validation failed", parsed.error.flatten()),
      { status: 400 },
    );
  }
  const patch = parsed.data;
  const nextStatus = patch.status ?? target.status;
  const nextRole = patch.role ?? target.role;
  const statusChanges = nextStatus !== target.status;

  if (statusChanges && nextStatus === "PENDING") {
    return fail("FORBIDDEN", 403, "An account can't be sent back to pending");
  }
  if (statusChanges && nextStatus === "ACTIVE" && !target.emailVerified) {
    return fail("FORBIDDEN", 403, "This user's email isn't verified yet");
  }
  if (actor._id === target._id) {
    if (nextStatus === "REJECTED") {
      return fail("SELF_ACTION", 403, "You can't reject your own account");
    }
    if (target.role === "ADMIN" && nextRole !== "ADMIN") {
      return fail("SELF_ACTION", 403, "You can't remove your own admin role");
    }
  }
  const wasActiveAdmin = target.role === "ADMIN" && target.status === "ACTIVE";
  const staysActiveAdmin = nextRole === "ADMIN" && nextStatus === "ACTIVE";
  if (wasActiveAdmin && !staysActiveAdmin && !otherActiveAdminExists(target._id)) {
    return fail("LAST_ADMIN", 409, "The last active admin can't be demoted or rejected");
  }

  const saved = mockSaveUser(target._id, {
    role: nextRole,
    status: nextStatus,
    // The reason explains a rejection; it has no meaning once the Account isn't rejected.
    statusReason: nextStatus === "REJECTED" ? patch.statusReason : undefined,
    ...(statusChanges ? { statusChangedAt: new Date().toISOString() } : {}),
  });
  return HttpResponse.json({ data: saved });
});

const temporaryPassword = http.post(`${USERS_PATH}/:id/password/temp`, ({ params }) => {
  const actor = actorOrRefusal("users:credentials");
  if (isRefusal(actor)) return actor;
  const target = targetOr404(params.id);
  if (isRefusal(target)) return target;

  mockSaveUser(target._id, { hasPassword: true, mustChangePassword: true });
  return HttpResponse.json({ data: { temporaryPassword: "Mock-Temp-4821" } });
});

const verifyManually = http.post(`${USERS_PATH}/:id/email/verify-manually`, ({ params }) => {
  const actor = actorOrRefusal("users:credentials");
  if (isRefusal(actor)) return actor;
  const target = targetOr404(params.id);
  if (isRefusal(target)) return target;

  const saved = target.emailVerified
    ? target
    : mockSaveUser(target._id, { emailVerified: true, emailVerifiedAt: new Date().toISOString() });
  return HttpResponse.json({ data: saved });
});

const resendVerification = http.post(`${USERS_PATH}/:id/email/verify/resend`, ({ params }) => {
  const actor = actorOrRefusal("users:credentials");
  if (isRefusal(actor)) return actor;
  const target = targetOr404(params.id);
  if (isRefusal(target)) return target;
  // Same generic answer as the self-service resend: it never says whether an email went out.
  return HttpResponse.json({ data: {} });
});

const unlinkTelegram = http.delete(`${USERS_PATH}/:id/credentials/telegram`, ({ params }) => {
  const actor = actorOrRefusal("users:credentials");
  if (isRefusal(actor)) return actor;
  const target = targetOr404(params.id);
  if (isRefusal(target)) return target;

  if (!target.hasPassword) {
    return fail("LAST_CREDENTIAL", 409, "An account keeps at least one way to sign in");
  }
  const saved = mockSaveUser(target._id, { telegramId: undefined, telegramUsername: undefined });
  return HttpResponse.json({ data: saved });
});

export const userMockHandlers: HttpHandler[] = [
  listUsers,
  patchUser,
  temporaryPassword,
  verifyManually,
  resendVerification,
  unlinkTelegram,
];
