import { describe, expect, it } from "vitest";

import { endOfLocalDay, isBackwards, parseDay, startOfLocalDay } from "./dateRange";

describe("local day bounds", () => {
  it("starts at local midnight and ends at the last local millisecond", () => {
    const start = new Date(startOfLocalDay("2026-03-05"));
    const end = new Date(endOfLocalDay("2026-03-05"));

    expect([start.getFullYear(), start.getMonth(), start.getDate(), start.getHours(), start.getMinutes()]).toEqual([
      2026, 2, 5, 0, 0,
    ]);
    expect([end.getDate(), end.getHours(), end.getMinutes(), end.getSeconds(), end.getMilliseconds()]).toEqual([
      5, 23, 59, 59, 999,
    ]);
  });
});

describe("parseDay", () => {
  it("accepts real days only", () => {
    expect(parseDay("2026-02-28")).toBe("2026-02-28");
    expect(parseDay("2026-02-30")).toBeUndefined();
    expect(parseDay("21/09/2026")).toBeUndefined();
    expect(parseDay(null)).toBeUndefined();
  });
});

describe("isBackwards", () => {
  it("is true only when both ends are set and from is later", () => {
    expect(isBackwards("2026-09-02", "2026-09-01")).toBe(true);
    expect(isBackwards("2026-09-01", "2026-09-01")).toBe(false);
    expect(isBackwards("2026-09-02", undefined)).toBe(false);
  });
});
