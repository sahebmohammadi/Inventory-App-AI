import { describe, expect, it } from "vitest";

import { createRng, planMovements } from "../src/seed/movements.js";

const authors = [
  { id: "a", role: "ADMIN" as const },
  { id: "s1", role: "STAFF" as const },
  { id: "s2", role: "STAFF" as const },
];

function plan(seed = 1) {
  return planMovements({
    products: [
      { id: "p1", onHand: 0 },
      { id: "p2", onHand: 20 },
    ],
    authors,
    count: 400,
    days: 90,
    now: new Date("2026-09-21T00:00:00Z"),
    rng: createRng(seed),
  });
}

describe("planMovements", () => {
  it("is deterministic for a seed and chronological", () => {
    expect(plan(7)).toEqual(plan(7));
    const times = plan().map((m) => m.occurredAt.getTime());
    expect(times).toEqual([...times].sort((a, b) => a - b));
  });

  it("never takes a product below zero, replaying in order", () => {
    const balances = new Map([["p1", 0], ["p2", 20]]);
    for (const m of plan()) {
      const next = (balances.get(m.productId) ?? 0) + (m.type === "SHIP" ? -m.quantity : m.quantity);
      expect(next).toBeGreaterThanOrEqual(0);
      expect(m.quantity).not.toBe(0);
      if (m.type === "ADJUSTMENT") expect(m.reason).toBeTruthy();
      balances.set(m.productId, next);
    }
  });

  it("uses all three types and several authors", () => {
    const movements = plan();
    expect(new Set(movements.map((m) => m.type)).size).toBe(3);
    expect(new Set(movements.map((m) => m.authorId)).size).toBeGreaterThan(1);
  });
});
