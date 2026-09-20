import type { PageMeta, User as UserEntity, UserQuery } from "@inventory/shared";
import type { QueryFilter } from "mongoose";

import { findPage, searchFilter } from "../../lib/listPage.js";
import { DISPLAY_NAME_COLLATION, User, type UserAttrs } from "../../models/user.model.js";
import { toUserEntity } from "../auth/user.mapper.js";

function buildFilter({ status, role, verified, search }: UserQuery): QueryFilter<UserAttrs> {
  const filter: QueryFilter<UserAttrs> = {
    ...searchFilter<UserAttrs>(search, ["displayName", "email", "telegramUsername"]),
  };
  if (status) filter.status = status;
  if (role) filter.role = role;
  if (verified !== undefined) filter.emailVerified = verified;
  return filter;
}

/**
 * GET /users — one page, newest first unless asked otherwise.
 *
 * PRD §7.13 and sub-PRD 02 §3 both say "pending first". That ordering is deliberately not here:
 * the approval queue is reached by filtering `status=PENDING`, which the client offers as a
 * toolbar chip and a sidebar badge. See `docs/adr/0002-users-list-ordering.md`.
 */
export async function listUsers(
  query: UserQuery,
): Promise<{ users: UserEntity[]; meta: PageMeta }> {
  const { docs, meta } = await findPage(User, buildFilter(query), {
    sortField: query.sort,
    order: query.order,
    page: query.page,
    limit: query.limit,
    ...(query.sort === "displayName" ? { collation: DISPLAY_NAME_COLLATION } : {}),
  });
  return { users: docs.map(toUserEntity), meta };
}
