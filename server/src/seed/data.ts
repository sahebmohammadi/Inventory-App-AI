import type {
  AccountStatus,
  CategoryCreateInput,
  Role,
  SupplierCreateInput,
  Unit,
} from "@inventory/shared";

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

export interface SeedProductDef {
  title: string;
  sku: string;
  /** Title of one of the first six SEED_CATEGORIES. */
  category: string;
  /** Name of one of the first eight SEED_SUPPLIERS, or `null` for Unassigned. */
  supplier: string | null;
  unit: Unit;
  costPrice: number;
  salePrice: number;
  withImage: boolean;
  /** Written as a RECEIVE by the seed; 0 means the product starts with no movement at all. */
  openingQuantity: number;
}

type ProductRow = [
  title: string,
  sku: string,
  supplier: string | null,
  unit: Unit,
  cost: number,
  sale: number,
  opening: number,
];

const NORTHWIND = "Northwind Traders";
const BLUE_RIDGE = "Blue Ridge Dairy Co.";
const GOLDEN_CRUST = "Golden Crust Bakery";
const CRUNCHTIME = "Crunchtime Snacks Ltd";
const EVERGREEN = "Evergreen Household Supply";
const PURECARE = "PureCare Distributors";
const SUMMIT = "Summit Beverage Group";
const HARBOR = "Harbor Wholesale";

/*
 * Opening quantities are chosen for the filters Task 4b builds: several sit at 0 (out of
 * stock), a run at 1-9 and a few at exactly 10 (either side of the default low-stock threshold),
 * and the rest are comfortably in stock. Rows with `null` supplier are the Unassigned ones.
 */
const BEVERAGES: ProductRow[] = [
  ["Sparkling Water 500ml", "BEV-001", SUMMIT, "PCS", 0.35, 0.9, 240],
  ["Still Water 1.5L", "BEV-002", SUMMIT, "PCS", 0.3, 0.8, 180],
  ["Orange Juice 1L", "BEV-003", SUMMIT, "L", 1.2, 2.49, 64],
  ["Apple Juice 1L", "BEV-004", SUMMIT, "L", 1.1, 2.29, 10],
  ["Cola 330ml Can", "BEV-005", HARBOR, "PCS", 0.4, 1.1, 320],
  ["Lemonade 2L", "BEV-006", HARBOR, "PCS", 0.85, 1.79, 7],
  ["Ginger Beer 330ml", "BEV-007", null, "PCS", 0.55, 1.35, 0],
  ["Iced Tea Peach 500ml", "BEV-008", SUMMIT, "PCS", 0.7, 1.6, 48],
  ["Energy Drink 250ml", "BEV-009", HARBOR, "PCS", 0.95, 2.2, 3],
  ["Coconut Water 1L", "BEV-010", null, "L", 1.8, 3.6, 22],
];

const SNACKS: ProductRow[] = [
  ["Salted Crisps 150g", "SNK-001", CRUNCHTIME, "PACK", 0.6, 1.49, 120],
  ["Cheese Puffs 100g", "SNK-002", CRUNCHTIME, "PACK", 0.5, 1.29, 85],
  ["Roasted Peanuts 250g", "SNK-003", CRUNCHTIME, "PACK", 1.1, 2.49, 10],
  ["Mixed Nuts 500g", "SNK-004", CRUNCHTIME, "PACK", 3.4, 6.99, 30],
  ["Oat Biscuits 300g", "SNK-005", NORTHWIND, "PACK", 0.9, 1.99, 56],
  ["Chocolate Digestives 400g", "SNK-006", NORTHWIND, "PACK", 1.05, 2.29, 4],
  ["Rice Cakes 120g", "SNK-007", null, "PACK", 0.75, 1.75, 0],
  ["Popcorn Sea Salt 90g", "SNK-008", CRUNCHTIME, "PACK", 0.65, 1.55, 200],
  ["Pretzels 200g", "SNK-009", null, "PACK", 0.8, 1.85, 18],
  ["Trail Mix 300g", "SNK-010", CRUNCHTIME, "PACK", 2.1, 4.49, 9],
];

const DAIRY: ProductRow[] = [
  ["Whole Milk 1L", "DAI-001", BLUE_RIDGE, "L", 0.7, 1.29, 150],
  ["Semi-Skimmed Milk 2L", "DAI-002", BLUE_RIDGE, "L", 1.2, 2.1, 96],
  ["Salted Butter 250g", "DAI-003", BLUE_RIDGE, "PACK", 1.6, 2.99, 40],
  ["Mature Cheddar 400g", "DAI-004", BLUE_RIDGE, "PACK", 2.9, 5.49, 10],
  ["Greek Yoghurt 500g", "DAI-005", BLUE_RIDGE, "PACK", 1.1, 2.29, 34],
  ["Mozzarella 250g", "DAI-006", null, "PACK", 1.3, 2.69, 5],
  ["Double Cream 300ml", "DAI-007", BLUE_RIDGE, "PACK", 1.0, 1.99, 0],
  ["Cream Cheese 200g", "DAI-008", BLUE_RIDGE, "PACK", 1.15, 2.39, 27],
  ["Free-Range Eggs x12", "DAI-009", NORTHWIND, "BOX", 1.8, 3.29, 60],
  ["Oat Milk 1L", "DAI-010", NORTHWIND, "L", 1.05, 2.19, 2],
];

const BAKERY: ProductRow[] = [
  ["White Sliced Loaf 800g", "BAK-001", GOLDEN_CRUST, "PCS", 0.8, 1.6, 45],
  ["Wholemeal Loaf 800g", "BAK-002", GOLDEN_CRUST, "PCS", 0.9, 1.75, 38],
  ["Sourdough Boule", "BAK-003", GOLDEN_CRUST, "PCS", 1.8, 3.9, 12],
  ["Bread Rolls x6", "BAK-004", GOLDEN_CRUST, "PACK", 0.85, 1.7, 70],
  ["Butter Croissant", "BAK-005", GOLDEN_CRUST, "PCS", 0.45, 1.25, 10],
  ["Pain au Chocolat", "BAK-006", GOLDEN_CRUST, "PCS", 0.5, 1.4, 8],
  ["Bagels x4", "BAK-007", null, "PACK", 1.0, 2.2, 0],
  ["Cinnamon Swirl", "BAK-008", GOLDEN_CRUST, "PCS", 0.7, 1.8, 24],
  ["Ciabatta", "BAK-009", GOLDEN_CRUST, "PCS", 0.95, 2.1, 16],
  ["Pitta Bread x6", "BAK-010", null, "PACK", 0.6, 1.3, 1],
];

const HOUSEHOLD: ProductRow[] = [
  ["Kitchen Roll x2", "HOU-001", EVERGREEN, "PACK", 1.4, 2.79, 90],
  ["Toilet Tissue x9", "HOU-002", EVERGREEN, "PACK", 2.6, 4.99, 130],
  ["Bin Bags 50L x20", "HOU-003", EVERGREEN, "PACK", 1.1, 2.29, 75],
  ["Washing-Up Liquid 500ml", "HOU-004", EVERGREEN, "PCS", 0.7, 1.59, 60],
  ["Multi-Surface Cleaner 750ml", "HOU-005", EVERGREEN, "PCS", 1.0, 2.49, 10],
  ["Sponge Scourers x5", "HOU-006", EVERGREEN, "PACK", 0.55, 1.39, 6],
  ["Aluminium Foil 10m", "HOU-007", NORTHWIND, "PCS", 1.2, 2.5, 33],
  ["Dishwasher Tablets x30", "HOU-008", null, "BOX", 3.5, 6.99, 0],
  ["Bleach 1L", "HOU-009", EVERGREEN, "L", 0.6, 1.29, 52],
  ["Light Bulb E27 LED", "HOU-010", null, "PCS", 1.3, 3.2, 14],
];

const PERSONAL_CARE: ProductRow[] = [
  ["Bar Soap x4", "PER-001", PURECARE, "PACK", 1.1, 2.49, 110],
  ["Shampoo 400ml", "PER-002", PURECARE, "PCS", 1.6, 3.79, 42],
  ["Conditioner 400ml", "PER-003", PURECARE, "PCS", 1.6, 3.79, 10],
  ["Toothpaste 100ml", "PER-004", PURECARE, "PCS", 0.9, 2.2, 88],
  ["Toothbrush Medium", "PER-005", PURECARE, "PCS", 0.5, 1.6, 5],
  ["Hand Wash 300ml", "PER-006", PURECARE, "PCS", 0.8, 1.99, 66],
  ["Deodorant Roll-On 50ml", "PER-007", PURECARE, "PCS", 1.2, 2.99, 0],
  ["Shower Gel 250ml", "PER-008", HARBOR, "PCS", 1.0, 2.5, 29],
  ["Cotton Buds x200", "PER-009", null, "PACK", 0.4, 1.1, 150],
  ["Razors x5", "PER-010", null, "PACK", 2.2, 4.99, 8],
];

function toDefs(category: string, rows: ProductRow[]): SeedProductDef[] {
  return rows.map(([title, sku, supplier, unit, costPrice, salePrice, openingQuantity], index) => ({
    title,
    sku,
    category,
    supplier,
    unit,
    costPrice,
    salePrice,
    // Every third product has no image, so the table's placeholder gets exercised.
    withImage: index % 3 !== 2,
    openingQuantity,
  }));
}

/** Task 4a — 60 products across the first six categories, each with an opening balance. */
export const SEED_PRODUCTS: SeedProductDef[] = [
  ...toDefs("Beverages", BEVERAGES),
  ...toDefs("Snacks", SNACKS),
  ...toDefs("Dairy", DAIRY),
  ...toDefs("Bakery", BAKERY),
  ...toDefs("Household", HOUSEHOLD),
  ...toDefs("Personal Care", PERSONAL_CARE),
];
