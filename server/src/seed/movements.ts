import type { MovementType } from "@inventory/shared";

export interface SeedAuthor {
  id: string;
  role: "ADMIN" | "STAFF";
}

export interface SeedStockedProduct {
  id: string;
  onHand: number;
}

export interface PlannedMovement {
  productId: string;
  type: MovementType;
  quantity: number;
  reason?: string;
  note?: string;
  authorId: string;
  occurredAt: Date;
}

/** Small, fast, seedable PRNG (mulberry32): the same seed always yields the same history. */
export function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ADJUSTMENT_REASONS = [
  "Cycle count correction",
  "Damaged in storage",
  "Found during shelf audit",
  "Expired stock written off",
  "Returned by customer, restocked",
  "Miscount at last receipt",
  "Sample given to customer",
  "Water damage in warehouse",
];

const SHIP_NOTES = ["Web order", "Wholesale order", "Store transfer", "Counter sale"];
const RECEIVE_NOTES = ["Supplier delivery", "Weekly restock", "Back-order arrived"];

const DAY_MS = 24 * 60 * 60 * 1000;
const TYPE_WEIGHTS: [MovementType, number][] = [
  ["SHIP", 0.45],
  ["RECEIVE", 0.4],
  ["ADJUSTMENT", 0.15],
];
/** Staff do most of the day-to-day stock handling. */
const STAFF_WEIGHT = 0.75;

function pick<T>(items: readonly T[], rng: () => number): T {
  return items[Math.floor(rng() * items.length)] as T;
}

function weighted<T>(entries: readonly [T, number][], rng: () => number): T {
  let roll = rng();
  for (const [value, weight] of entries) {
    roll -= weight;
    if (roll < 0) return value;
  }
  return (entries[entries.length - 1] as [T, number])[0];
}

function pickAuthor(authors: readonly SeedAuthor[], rng: () => number): SeedAuthor {
  const staff = authors.filter((a) => a.role === "STAFF");
  const admins = authors.filter((a) => a.role === "ADMIN");
  const pool = (rng() < STAFF_WEIGHT ? staff : admins);
  return pick(pool.length > 0 ? pool : authors, rng);
}

/**
 * Plans `count` movements spread over the last `days` days, in chronological order, tracking a
 * running balance per product so no SHIP or negative ADJUSTMENT takes stock below zero. A SHIP
 * against an empty shelf becomes a RECEIVE; one bigger than what is on hand is trimmed to it.
 */
export function planMovements({
  products,
  authors,
  count,
  days,
  now,
  rng,
}: {
  products: readonly SeedStockedProduct[];
  authors: readonly SeedAuthor[];
  count: number;
  days: number;
  now: Date;
  rng: () => number;
}): PlannedMovement[] {
  if (products.length === 0 || authors.length === 0) return [];

  const balances = new Map(products.map((p) => [p.id, p.onHand] as const));
  const times = Array.from({ length: count }, () => now.getTime() - rng() * days * DAY_MS).sort(
    (a, b) => a - b,
  );

  return times.map((time) => {
    const product = pick(products, rng);
    const onHand = balances.get(product.id) ?? 0;
    const author = pickAuthor(authors, rng);
    const occurredAt = new Date(time);
    let type = weighted(TYPE_WEIGHTS, rng);

    if (type !== "RECEIVE" && onHand === 0) type = "RECEIVE";

    let quantity: number;
    let reason: string | undefined;
    let note: string | undefined;
    if (type === "RECEIVE") {
      quantity = 5 + Math.floor(rng() * 40);
      note = pick(RECEIVE_NOTES, rng);
    } else if (type === "SHIP") {
      quantity = Math.min(onHand, 1 + Math.floor(rng() * 12));
      note = pick(SHIP_NOTES, rng);
    } else {
      const increase = rng() < 0.4;
      const size = 1 + Math.floor(rng() * 6);
      quantity = increase ? size : -Math.min(onHand, size);
      reason = pick(ADJUSTMENT_REASONS, rng);
    }

    balances.set(product.id, onHand + (type === "SHIP" ? -quantity : quantity));
    return {
      productId: product.id,
      type,
      quantity,
      ...(reason ? { reason } : {}),
      ...(note ? { note } : {}),
      authorId: author.id,
      occurredAt,
    };
  });
}
