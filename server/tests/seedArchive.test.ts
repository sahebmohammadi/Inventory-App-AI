import { describe, expect, it } from "vitest";

import { planArchive } from "../src/seed/archive.js";

describe("planArchive", () => {
  it("picks one unassigned product with stock and one already at zero", () => {
    expect(
      planArchive([
        { id: "a", quantity: 5, supplier: "s1" },
        { id: "b", quantity: 3, supplier: null },
        { id: "c", quantity: 0, supplier: "s1" },
        { id: "d", quantity: 0, supplier: null },
      ]),
    ).toEqual({ archive: ["b", "c", "a", "d"] });
  });

  it("sells out the lowest-stock product when nothing is at zero", () => {
    expect(
      planArchive([
        { id: "a", quantity: 9, supplier: "s1" },
        { id: "b", quantity: 3, supplier: null },
        { id: "c", quantity: 2, supplier: "s1" },
      ]),
    ).toEqual({ archive: ["b", "c", "a"], sellOut: { id: "c", quantity: 2 } });
  });

  it("caps the plan at five products", () => {
    const many = Array.from({ length: 9 }, (_, i) => ({ id: `p${i}`, quantity: 0, supplier: "s" }));
    expect(planArchive(many).archive).toHaveLength(5);
  });

  it("returns what it can with too few products", () => {
    expect(planArchive([{ id: "a", quantity: 2, supplier: "s1" }])).toEqual({
      archive: ["a"],
      sellOut: { id: "a", quantity: 2 },
    });
  });
});
