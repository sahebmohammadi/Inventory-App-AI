import type { AccountStatus, CategoryCreateInput, Role, SupplierCreateInput } from "@inventory/shared";

/**
 * Shared plaintext password for every seed user with a password credential — hashed at
 * seed-run time (bcrypt cost 12), never stored or logged as plaintext anywhere else.
 * Documented once, here and in the task report, for manual login during development.
 */
export const SEED_PASSWORD = "ChangeMe123";

export interface SeedUserDef {
  email: string;
  displayName: string;
  role: Role;
  status: AccountStatus;
  emailVerified: boolean;
  withPassword: boolean;
  telegramId?: number;
  statusReason?: string;
}

/**
 * The 6 named users from tasks/TASKS.md — inserted directly via Mongoose, not HTTP.
 * The first entry (admin) is inserted first since REJECTED's statusChangedBy references it.
 */
export const SEED_USERS: SeedUserDef[] = [
  {
    email: "admin@seed.local",
    displayName: "Ava Admin",
    role: "ADMIN",
    status: "ACTIVE",
    emailVerified: true,
    withPassword: true,
    telegramId: 900000001,
  },
  {
    email: "staff.active@seed.local",
    displayName: "Sam Staff",
    role: "STAFF",
    status: "ACTIVE",
    emailVerified: true,
    withPassword: true,
  },
  {
    email: "staff.telegram@seed.local",
    displayName: "Theo Telegram",
    role: "STAFF",
    status: "ACTIVE",
    emailVerified: true,
    withPassword: true,
    telegramId: 900000002,
  },
  {
    email: "staff.pending.verified@seed.local",
    displayName: "Piper Pending",
    role: "STAFF",
    status: "PENDING",
    emailVerified: true,
    withPassword: true,
  },
  {
    email: "staff.pending.unverified@seed.local",
    displayName: "Uma Unverified",
    role: "STAFF",
    status: "PENDING",
    emailVerified: false,
    withPassword: true,
  },
  {
    email: "staff.rejected@seed.local",
    displayName: "Rex Rejected",
    role: "STAFF",
    status: "REJECTED",
    emailVerified: true,
    withPassword: true,
    statusReason: "Seed data — rejected for QA",
  },
];

/** Task 2 — the categories Task 4a's products are filed under. */
export const SEED_CATEGORIES: CategoryCreateInput[] = [
  { title: "Beverages", description: "Soft drinks, juices, water, coffee and tea." },
  { title: "Snacks", description: "Crisps, nuts, biscuits and confectionery." },
  { title: "Dairy", description: "Milk, cheese, yoghurt and butter. Keep refrigerated." },
  { title: "Bakery", description: "Bread, rolls and pastries, delivered daily." },
  { title: "Household", description: "Cleaning supplies, paper goods and bin bags." },
  { title: "Personal Care", description: "Soap, shampoo, toothpaste and hygiene products." },
];

/** Task 2 — suppliers with a realistic spread of contact details (not every field is filled). */
export const SEED_SUPPLIERS: SupplierCreateInput[] = [
  {
    name: "Northwind Traders",
    contactPerson: "Laura Callahan",
    phone: "+1 206 555 0147",
    telegram: "@northwind_orders",
    email: "orders@northwind.example",
    address: "722 Moss Bay Blvd, Kirkland, WA 98033",
    notes: "Weekly delivery on Tuesdays. Net 30 terms.",
  },
  {
    name: "Blue Ridge Dairy Co.",
    contactPerson: "Marcus Webb",
    phone: "+1 540 555 0199",
    email: "sales@blueridgedairy.example",
    address: "18 Creamery Lane, Staunton, VA 24401",
    notes: "Cold chain only. Order by 2 pm for next-day delivery.",
  },
  {
    name: "Golden Crust Bakery",
    contactPerson: "Sofia Marino",
    phone: "+1 312 555 0112",
    telegram: "@goldencrust",
    address: "401 W Division St, Chicago, IL 60610",
  },
  {
    name: "Crunchtime Snacks Ltd",
    contactPerson: "Priya Natarajan",
    email: "accounts@crunchtime.example",
    phone: "+44 20 7946 0321",
    address: "Unit 4, Riverside Park, London SE1 9PG",
    notes: "Minimum order 20 cases.",
  },
  {
    name: "Evergreen Household Supply",
    contactPerson: "Tom Lindqvist",
    phone: "+1 503 555 0164",
    email: "hello@evergreenhs.example",
  },
  {
    name: "PureCare Distributors",
    contactPerson: "Aisha Bello",
    telegram: "@purecare_aisha",
    email: "aisha.bello@purecare.example",
    address: "95 Harbour Rd, Newark, NJ 07105",
  },
  {
    name: "Summit Beverage Group",
    contactPerson: "Daniel Okafor",
    phone: "+1 720 555 0183",
    email: "orders@summitbev.example",
    address: "2200 Blake St, Denver, CO 80205",
    notes: "Returns accepted within 14 days with invoice.",
  },
  {
    name: "Harbor Wholesale",
    phone: "+1 415 555 0138",
    notes: "Cash-and-carry; no contact person on file.",
  },
];
