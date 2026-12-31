import { describe, expect, it, vi } from "vitest";
import { dateParts } from "./dates";

describe("a date in a list", () => {
  it("leaves out the year only while it is the current one", () => {
    expect(dateParts("2026-12-05", "2026-12-31")).toEqual({ month: "Dec", day: "5" });
    expect(dateParts("2026-12-05", "2027-01-01")).toEqual({ month: "Dec", day: "5", year: "2026" });
  });

  // Dates have no time zone, so being west of London must not move one to the day before.
  it("keeps the first of the year", () => {
    vi.stubEnv("TZ", "America/Los_Angeles");
    expect(dateParts("2026-01-01", "2026-03-01")).toEqual({ month: "Jan", day: "1" });
    vi.unstubAllEnvs();
  });
});
