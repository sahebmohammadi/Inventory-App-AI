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
  /** Days before the seed run the Account was created — spreads the joined-date column. */
  createdDaysAgo: number;
  /** Days before the seed run of the last sign-in; `null` means the Account never signed in. */
  lastLoginDaysAgo: number | null;
}

/**
 * The 6 named users from tasks/TASKS.md — inserted directly via Mongoose, not HTTP. These are
 * the accounts to sign in as by hand, so they are the newest and land on page one of the
 * default newest-first list. The first entry (admin) is inserted first since REJECTED's
 * statusChangedBy references it.
 */
export const NAMED_SEED_USERS: SeedUserDef[] = [
  {
    email: "admin@seed.local",
    displayName: "Ava Admin",
    role: "ADMIN",
    status: "ACTIVE",
    emailVerified: true,
    withPassword: true,
    telegramId: 900000001,
    createdDaysAgo: 0,
    lastLoginDaysAgo: 0,
  },
  {
    email: "staff.active@seed.local",
    displayName: "Sam Staff",
    role: "STAFF",
    status: "ACTIVE",
    emailVerified: true,
    withPassword: true,
    createdDaysAgo: 1,
    lastLoginDaysAgo: 0,
  },
  {
    email: "staff.telegram@seed.local",
    displayName: "Theo Telegram",
    role: "STAFF",
    status: "ACTIVE",
    emailVerified: true,
    withPassword: true,
    telegramId: 900000002,
    createdDaysAgo: 2,
    lastLoginDaysAgo: 1,
  },
  {
    email: "staff.pending.verified@seed.local",
    displayName: "Piper Pending",
    role: "STAFF",
    status: "PENDING",
    emailVerified: true,
    withPassword: true,
    createdDaysAgo: 3,
    lastLoginDaysAgo: null,
  },
  {
    email: "staff.pending.unverified@seed.local",
    displayName: "Uma Unverified",
    role: "STAFF",
    status: "PENDING",
    emailVerified: false,
    withPassword: true,
    createdDaysAgo: 4,
    lastLoginDaysAgo: null,
  },
  {
    email: "staff.rejected@seed.local",
    displayName: "Rex Rejected",
    role: "STAFF",
    status: "REJECTED",
    emailVerified: true,
    withPassword: true,
    statusReason: "Seed data — rejected for QA",
    createdDaysAgo: 5,
    lastLoginDaysAgo: null,
  },
];

/**
 * Bulk users on top of the named 6, so `/users` has more than one page at the default limit of
 * 20 and every filter and sort preset has something to show on both pages. Names carry no
 * diacritics because the seed email is derived from them.
 */
const FILLER_USER_NAMES = [
  "Nora Whitfield",
  "Elias Brandt",
  "Mina Farhadi",
  "Gustav Lindholm",
  "Talia Okonkwo",
  "Owen Pearse",
  "Rania Haddad",
  "Dmitri Volkov",
  "Clara Nystrom",
  "Hugo Beaumont",
  "Ingrid Solberg",
  "Jasper Quill",
  "Leila Amari",
  "Mateo Ferreira",
  "Noemi Castellan",
  "Otto Kessler",
  "Priya Raghavan",
  "Quentin Adeyemi",
  "Rosa Villalobos",
  "Soren Dahl",
  "Tamar Bergman",
  "Ulla Virtanen",
  "Viktor Nagy",
  "Wanda Chibueze",
  "Yusuf Demirel",
  "Zara Mathews",
];

/**
 * Which of the bulk users deviate from "active, verified, password, has signed in". Written as
 * index sets rather than random draws so two seed runs produce the same list.
 */
const ADMIN_INDEXES = new Set([0, 11]);
const PENDING_INDEXES = new Set([2, 5, 9, 14, 18, 23]);
const REJECTED_INDEXES = new Set([7, 16]);
/** Telegram-only Accounts — no password credential at all, which the invariant allows. */
const TELEGRAM_ONLY_INDEXES = new Set([3, 12, 21]);
const UNVERIFIED_INDEXES = new Set([5, 13, 19]);
/** Active Accounts that have nonetheless never signed in. */
const NEVER_SIGNED_IN_INDEXES = new Set([1, 20]);

function seedEmailFor(displayName: string): string {
  return `${displayName.toLowerCase().replace(/ /g, ".")}@seed.local`;
}

function statusFor(index: number): AccountStatus {
  if (PENDING_INDEXES.has(index)) return "PENDING";
  if (REJECTED_INDEXES.has(index)) return "REJECTED";
  return "ACTIVE";
}

const FILLER_SEED_USERS: SeedUserDef[] = FILLER_USER_NAMES.map((displayName, index) => {
  const status = statusFor(index);
  const withPassword = !TELEGRAM_ONLY_INDEXES.has(index);
  const createdDaysAgo = 8 + index * 6;
  const signedIn = status === "ACTIVE" && !NEVER_SIGNED_IN_INDEXES.has(index);
  return {
    email: seedEmailFor(displayName),
    displayName,
    role: ADMIN_INDEXES.has(index) ? "ADMIN" : "STAFF",
    status,
    emailVerified: !UNVERIFIED_INDEXES.has(index),
    withPassword,
    telegramId: withPassword ? undefined : 900001000 + index,
    statusReason: status === "REJECTED" ? "Seed data — duplicate signup" : undefined,
    createdDaysAgo,
    lastLoginDaysAgo: signedIn ? Math.floor(createdDaysAgo / 2) : null,
  };
});

export const SEED_USERS: SeedUserDef[] = [...NAMED_SEED_USERS, ...FILLER_SEED_USERS];

/**
 * Task 2 — the categories Task 4a's products are filed under. The first six are the ones the
 * products reference; the rest exist so the list is several pages deep at the default limit of
 * 12, with a few missing a description on purpose.
 */
export const SEED_CATEGORIES: CategoryCreateInput[] = [
  { title: "Beverages", description: "Soft drinks, juices, water, coffee and tea." },
  { title: "Snacks", description: "Crisps, nuts, biscuits and confectionery." },
  { title: "Dairy", description: "Milk, cheese, yoghurt and butter. Keep refrigerated." },
  { title: "Bakery", description: "Bread, rolls and pastries, delivered daily." },
  { title: "Household", description: "Cleaning supplies, paper goods and bin bags." },
  { title: "Personal Care", description: "Soap, shampoo, toothpaste and hygiene products." },
  { title: "Fresh Produce", description: "Fruit and vegetables, priced by weight." },
  { title: "Meat & Poultry", description: "Beef, pork, chicken and turkey. Cold chain only." },
  { title: "Seafood", description: "Fresh and frozen fish and shellfish." },
  { title: "Frozen Foods", description: "Ready meals, vegetables and ice cream." },
  { title: "Pantry Staples", description: "Flour, sugar, oil, salt and vinegar." },
  { title: "Breakfast Cereals", description: "Cereal, granola, muesli and porridge oats." },
  { title: "Condiments & Sauces", description: "Ketchup, mustard, mayonnaise and cooking sauces." },
  { title: "Baking Supplies", description: "Baking powder, yeast, chocolate and decorations." },
  { title: "Pasta & Rice", description: "Dried pasta, noodles, rice and grains." },
  { title: "Canned Goods", description: "Tinned beans, tomatoes, fish and fruit." },
  { title: "Coffee & Tea", description: "Beans, ground coffee, tea bags and loose leaf." },
  { title: "Spices & Seasonings", description: "Herbs, ground spices and seasoning blends." },
  { title: "Confectionery", description: "Chocolate bars, sweets and chewing gum." },
  { title: "Baby Care", description: "Nappies, wipes, formula and baby food." },
  { title: "Pet Supplies", description: "Dry and wet pet food, litter and treats." },
  { title: "Health & Wellness", description: "Vitamins, supplements and over-the-counter remedies." },
  { title: "Laundry", description: "Detergent, fabric softener and stain removers." },
  { title: "Paper Goods", description: "Kitchen roll, toilet tissue and napkins." },
  { title: "Kitchenware", description: "Pans, utensils, storage boxes and foil." },
  { title: "Stationery", description: "Pens, notebooks, tape and envelopes." },
  { title: "Batteries & Lighting", description: "Batteries, bulbs and torches." },
  { title: "Electronics Accessories" },
  { title: "Garden & Outdoor", description: "Compost, seeds, charcoal and garden tools." },
  { title: "Seasonal & Gifting", description: "Holiday stock, cards and gift wrap." },
  { title: "Alcoholic Beverages", description: "Beer, wine and spirits. Age-restricted sale." },
  { title: "Deli & Chilled" },
];

/**
 * Task 2 — suppliers with a realistic spread of contact details (not every field is filled).
 * The first eight are the ones Task 4a's products reference; the rest fill the list out past a
 * single page at the default limit of 12.
 */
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
  {
    name: "Valley Fresh Produce",
    contactPerson: "Elena Duarte",
    phone: "+1 559 555 0121",
    email: "dispatch@valleyfresh.example",
    address: "7 Orchard Rd, Fresno, CA 93706",
    notes: "Delivers Monday, Wednesday and Friday before 6 am.",
  },
  {
    name: "Ironside Meat Packers",
    contactPerson: "Gareth Doyle",
    phone: "+1 816 555 0177",
    email: "sales@ironsidemeat.example",
    address: "1140 Stockyard Ave, Kansas City, MO 64102",
    notes: "HACCP certified. Temperature log supplied with every pallet.",
  },
  {
    name: "Coldwater Seafood Imports",
    contactPerson: "Bjorn Halvorsen",
    phone: "+47 55 555 012",
    telegram: "@coldwater_bjorn",
    email: "export@coldwaterseafood.example",
    notes: "Air freight only. Lead time 3 days.",
  },
  {
    name: "Polar Line Frozen Goods",
    contactPerson: "Mei Tanaka",
    phone: "+1 617 555 0190",
    email: "orders@polarline.example",
    address: "Pier 9, Boston, MA 02210",
  },
  {
    name: "Granary Mills",
    contactPerson: "Abel Rooney",
    phone: "+1 701 555 0155",
    email: "trade@granarymills.example",
    address: "3300 Grain Belt Rd, Fargo, ND 58102",
    notes: "Bulk flour and sugar in 25 kg sacks.",
  },
  {
    name: "Morning Fields Cereal",
    contactPerson: "Hannah Ostrowski",
    email: "hello@morningfields.example",
  },
  {
    name: "Saucier & Sons",
    contactPerson: "Luc Saucier",
    phone: "+1 504 555 0143",
    telegram: "@saucier_orders",
    address: "62 Decatur St, New Orleans, LA 70130",
    notes: "Family run. Call before 4 pm for same-week dispatch.",
  },
  {
    name: "Bakewell Ingredients",
    contactPerson: "Ruth Ademola",
    phone: "+44 161 555 0108",
    email: "orders@bakewellingredients.example",
    address: "12 Mill St, Manchester M4 6DP",
  },
  {
    name: "Casa Pasta Imports",
    contactPerson: "Giulia Ferri",
    phone: "+39 06 5555 0124",
    email: "estero@casapasta.example",
    address: "Via Ostiense 44, 00154 Roma",
    notes: "Container shipments quarterly; 6 week lead time.",
  },
  {
    name: "Tin & Tin Canning",
    phone: "+1 209 555 0196",
    email: "csr@tinandtin.example",
    notes: "No named contact — orders go through the shared inbox.",
  },
  {
    name: "Highland Roastery",
    contactPerson: "Fraser McAllister",
    phone: "+44 131 555 0172",
    telegram: "@highland_roast",
    email: "wholesale@highlandroastery.example",
    address: "8 Leith Walk, Edinburgh EH6 5AA",
    notes: "Roasts to order. Beans ship within 48 hours of roasting.",
  },
  {
    name: "Silk Road Spice Co.",
    contactPerson: "Nadia Karimova",
    email: "orders@silkroadspice.example",
    address: "220 Merchant Row, Queens, NY 11101",
  },
  {
    name: "Sweetline Confectionery",
    contactPerson: "Peter Halliwell",
    phone: "+1 773 555 0161",
    email: "trade@sweetline.example",
    notes: "Seasonal ranges close for order 10 weeks ahead.",
  },
  {
    name: "Little Steps Baby Goods",
    contactPerson: "Amira Nasser",
    phone: "+1 480 555 0135",
    email: "support@littlesteps.example",
    address: "540 Palm Ridge Dr, Tempe, AZ 85281",
  },
  {
    name: "Pawtrail Pet Foods",
    contactPerson: "Derek Mbeki",
    phone: "+1 614 555 0128",
    telegram: "@pawtrail_trade",
    email: "trade@pawtrail.example",
  },
  {
    name: "Wellspring Health Products",
    contactPerson: "Ingrid Salo",
    phone: "+358 9 5550 133",
    email: "b2b@wellspring.example",
    address: "Rautatienkatu 6, 00520 Helsinki",
    notes: "Supplement batches ship with certificates of analysis.",
  },
  {
    name: "Brightwash Laundry Supply",
    contactPerson: "Carla Mendes",
    phone: "+1 305 555 0150",
    email: "orders@brightwash.example",
  },
  {
    name: "Paperworks Distribution",
    contactPerson: "Sean Whelan",
    phone: "+353 1 555 0119",
    email: "sales@paperworks.example",
    address: "Unit 11, Northside Business Park, Dublin D11",
    notes: "Pallet rates only; no split cases.",
  },
  {
    name: "Copperpot Kitchenware",
    contactPerson: "Yvonne Lefèvre",
    phone: "+33 1 55 55 01 66",
    email: "pro@copperpot.example",
    address: "27 Rue du Commerce, 75015 Paris",
  },
  {
    name: "Inkline Stationery",
    contactPerson: "Martin Kovac",
    email: "orders@inkline.example",
    notes: "Ships from a single warehouse; expect 5 working days.",
  },
  {
    name: "Voltcore Batteries",
    contactPerson: "Hiroshi Ando",
    phone: "+81 3 5555 0187",
    email: "export@voltcore.example",
    address: "2-14 Shibaura, Minato-ku, Tokyo 108-0023",
    notes: "Lithium cells require declared dangerous-goods paperwork.",
  },
  {
    name: "Greenhaven Garden Trade",
    contactPerson: "Pauline Achterberg",
    phone: "+31 20 555 0174",
    email: "handel@greenhaven.example",
    address: "Tuinstraat 9, 1015 Amsterdam",
  },
  {
    name: "Festive Lane Seasonal",
    contactPerson: "Bethany Cole",
    phone: "+1 212 555 0102",
    telegram: "@festivelane",
    notes: "Order window for winter stock closes in August.",
  },
  {
    name: "Vintner's Reach Wine & Spirits",
    contactPerson: "Miguel Arroyo",
    phone: "+34 91 555 0141",
    email: "pedidos@vintnersreach.example",
    address: "Calle Mayor 51, 28013 Madrid",
    notes: "Licensed sale only. Excise paperwork per shipment.",
  },
];
