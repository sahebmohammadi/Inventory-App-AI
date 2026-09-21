import { describe, expect, it } from "vitest";

import { addDays, customRangeError, formatBucket, inclusiveDays, presetDays } from "./range";

describe("presetDays", () => {
  it("counts today in every rolling preset", () => {
    expect(presetDays("today", "2026-09-21")).toEqual({ from: "2026-09-21", to: "2026-09-21" });
    expect(presetDays("7d", "2026-09-21")).toEqual({ from: "2026-09-15", to: "2026-09-21" });
    expect(presetDays("30d", "2026-09-21")).toEqual({ from: "2026-08-23", to: "2026-09-21" });
  });

  it("starts this month on its first day", () => {
    expect(presetDays("month", "2026-09-21")).toEqual({ from: "2026-09-01", to: "2026-09-21" });
  });

  it("leaves all time open at the start", () => {
    expect(presetDays("all", "2026-09-21")).toEqual({ from: undefined, to: "2026-09-21" });
  });
});

describe("formatBucket", () => {
  it("names a month by month and year, anything else by its first day", () => {
    expect(formatBucket("2026-03-01", "month")).toMatch(/Mar.*2026/);
    expect(formatBucket("2026-03-02", "week")).toMatch(/Mar.*2/);
  });
});

describe("day arithmetic", () => {
  it("crosses month and year ends", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("counts both ends", () => {
    expect(inclusiveDays("2026-03-01", "2026-03-01")).toBe(1);
    expect(inclusiveDays("2026-03-01", "2026-03-31")).toBe(31);
  });
});

describe("customRangeError", () => {
  const today = "2026-09-21";

  it("accepts a whole year ending today", () => {
    expect(customRangeError("2025-09-21", today, today)).toBeUndefined();
  });

  it("names what is wrong", () => {
    expect(customRangeError(undefined, today, today)).toMatch(/start and an end/);
    expect(customRangeError("2026-09-10", "2026-09-01", today)).toMatch(/before it starts/);
    expect(customRangeError("2026-09-10", "2026-09-22", today)).toMatch(/after today/);
    expect(customRangeError("2025-09-20", today, today)).toMatch(/366 days/);
  });
});
