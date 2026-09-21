/**
 * Every type here is `z.infer` from a schema in `./schemas` — never hand-declared. If a
 * shape needs to change, change the schema; the type follows.
 */
import { z } from "zod";
import type { PageMeta } from "./envelope";
import * as auth from "./schemas/auth";
import * as users from "./schemas/users";
import * as categories from "./schemas/categories";
import * as suppliers from "./schemas/suppliers";
import * as products from "./schemas/products";
import * as movements from "./schemas/movements";
import * as settings from "./schemas/settings";
import * as dashboard from "./schemas/dashboard";

export type Role = z.infer<typeof auth.roleSchema>;
export type AccountStatus = z.infer<typeof auth.accountStatusSchema>;
export type CredentialMethod = z.infer<typeof auth.credentialMethodSchema>;
export type RegisterInput = z.infer<typeof auth.registerSchema>;
export type LoginInput = z.infer<typeof auth.loginSchema>;
export type ChangePasswordInput = z.infer<typeof auth.changePasswordSchema>;
export type SetPasswordInput = z.infer<typeof auth.setPasswordSchema>;
export type TelegramVerifyInput = z.infer<typeof auth.telegramVerifySchema>;
export type TelegramCompleteInput = z.infer<typeof auth.telegramCompleteSchema>;
export type TelegramResendInput = z.infer<typeof auth.telegramResendSchema>;
export type TelegramLinkConfirmInput = z.infer<typeof auth.telegramLinkConfirmSchema>;
export type EmailVerifyInput = z.infer<typeof auth.emailVerifySchema>;
export type PatchEmailInput = z.infer<typeof auth.patchEmailSchema>;
export type PasswordResetRequestInput = z.infer<typeof auth.passwordResetRequestSchema>;
export type PasswordResetCompleteInput = z.infer<typeof auth.passwordResetCompleteSchema>;
export type ProfilePatchInput = z.infer<typeof auth.profilePatchSchema>;
export type User = z.infer<typeof auth.userEntitySchema>;
export type AuthSessionStatus = z.infer<typeof auth.authSessionStatusSchema>;
export type TelegramPrefill = z.infer<typeof auth.telegramPrefillSchema>;
export type TelegramSessionStartResponse = z.infer<typeof auth.telegramSessionStartResponseSchema>;
export type TelegramSessionStatusResponse = z.infer<typeof auth.telegramSessionStatusResponseSchema>;
export type TelegramVerifyResponse = z.infer<typeof auth.telegramVerifyResponseSchema>;
export type TelegramCompleteResponse = z.infer<typeof auth.telegramCompleteResponseSchema>;
export type TelegramLinkConfirmResponse = z.infer<typeof auth.telegramLinkConfirmResponseSchema>;
export type RegisterResponse = z.infer<typeof auth.registerResponseSchema>;
export type EmailVerifyResendResponse = z.infer<typeof auth.emailVerifyResendResponseSchema>;
export type PatchEmailResponse = z.infer<typeof auth.patchEmailResponseSchema>;
export type EmailVerifyResponse = z.infer<typeof auth.emailVerifyResponseSchema>;
export type PasswordResetCheckResponse = z.infer<typeof auth.passwordResetCheckResponseSchema>;
export type DeviceSession = z.infer<typeof auth.deviceSessionSchema>;
export type DeviceSessionListResponse = z.infer<typeof auth.deviceSessionListResponseSchema>;

export type UserQuery = z.infer<typeof users.userQuerySchema>;
export type UserPatchInput = z.infer<typeof users.userPatchSchema>;
export type TempPasswordResponse = z.infer<typeof users.tempPasswordResponseSchema>;

export type CategoryCreateInput = z.infer<typeof categories.categoryCreateSchema>;
export type CategoryUpdateInput = z.infer<typeof categories.categoryUpdateSchema>;
export type CategoryQuery = z.infer<typeof categories.categoryQuerySchema>;
export type Category = z.infer<typeof categories.categoryEntitySchema>;
export type CategoryListItem = z.infer<typeof categories.categoryListItemSchema>;

export type SupplierCreateInput = z.infer<typeof suppliers.supplierCreateSchema>;
export type SupplierUpdateInput = z.infer<typeof suppliers.supplierUpdateSchema>;
export type SupplierQuery = z.infer<typeof suppliers.supplierQuerySchema>;
export type Supplier = z.infer<typeof suppliers.supplierEntitySchema>;
export type SupplierListItem = z.infer<typeof suppliers.supplierListItemSchema>;

export type Unit = z.infer<typeof products.unitSchema>;
export type StockStatus = z.infer<typeof products.stockStatusSchema>;
export type ProductCreateInput = z.infer<typeof products.productCreateSchema>;
export type ProductUpdateInput = z.infer<typeof products.productUpdateSchema>;
/** Parsed query (defaults applied). */
export type ProductQuery = z.infer<typeof products.productQuerySchema>;
export type BulkSupplierAssignInput = z.infer<typeof products.bulkSupplierAssignSchema>;
export type Product = z.infer<typeof products.productEntitySchema>;
export type ProductListItem = z.infer<typeof products.productListItemSchema>;
export type ProductSort = z.infer<typeof products.productSortSchema>;

export type MovementType = z.infer<typeof movements.movementTypeSchema>;
export type MovementCreateInput = z.infer<typeof movements.movementCreateSchema>;
export type MovementQuery = z.infer<typeof movements.movementQuerySchema>;
export type StockMovement = z.infer<typeof movements.movementEntitySchema>;
export type MovementEntity = StockMovement;
export type MovementListResponse = z.infer<typeof movements.movementListResponseSchema>;
export type MovementTotals = z.infer<typeof movements.movementTotalsSchema>;
export type MovementAuthor = z.infer<typeof movements.movementAuthorSchema>;
/** The ledger's envelope `meta`: the page plus the totals for the whole filter. */
export type LedgerMeta = PageMeta & { totals: MovementTotals };

export type SettingsPatchInput = z.infer<typeof settings.settingsPatchSchema>;
export type Settings = z.infer<typeof settings.settingsEntitySchema>;

export type DashboardInterval = z.infer<typeof dashboard.dashboardIntervalSchema>;
/** Parsed query: dates coerced. */
export type DashboardRangeQuery = z.infer<typeof dashboard.dashboardRangeQuerySchema>;
/** Parsed query: dates coerced, `tz` defaulted. */
export type DashboardSeriesQuery = z.infer<typeof dashboard.dashboardSeriesQuerySchema>;
export type DashboardSummary = z.infer<typeof dashboard.dashboardSummarySchema>;
export type DashboardBucket = z.infer<typeof dashboard.dashboardBucketSchema>;
export type DashboardSeries = z.infer<typeof dashboard.dashboardSeriesSchema>;
export type DashboardAlertsQuery = z.infer<typeof dashboard.dashboardAlertsQuerySchema>;
export type DashboardAlert = z.infer<typeof dashboard.dashboardAlertSchema>;
