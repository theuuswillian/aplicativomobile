import { describe, expect, it } from "vitest";
import { generateOccurrences, monthlyEquivalentCents } from "../src/domain/recurrence";

describe("recurrence rules", () => {
  it("clamps monthly dates without drifting after February", () => {
    expect(generateOccurrences({
      id: "rent", frequency: "monthly", startsOn: "2026-01-31", monthDay: 31
    }, "2026-01-01", "2026-04-30")).toEqual([
      "2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30"
    ]);
  });

  it("handles leap years for yearly rules", () => {
    expect(generateOccurrences({
      id: "annual", frequency: "yearly", startsOn: "2024-02-29"
    }, "2024-01-01", "2028-03-01")).toEqual([
      "2024-02-29", "2025-02-28", "2026-02-28", "2027-02-28", "2028-02-29"
    ]);
  });

  it("supports an explicit day of month and month of year", () => {
    expect(generateOccurrences({
      id: "rent-31", frequency: "monthly", startsOn: "2026-01-01", monthDay: 31
    }, "2026-01-01", "2026-03-31")).toEqual(["2026-01-31", "2026-02-28", "2026-03-31"]);
    expect(generateOccurrences({
      id: "annual-tax", frequency: "yearly", startsOn: "2026-01-01", monthOfYear: 12, monthDay: 31
    }, "2026-01-01", "2027-12-31")).toEqual(["2026-12-31", "2027-12-31"]);
  });

  it("supports weekly and interval recurrence", () => {
    expect(generateOccurrences({
      id: "weekly", frequency: "weekly", startsOn: "2026-11-01", weekday: 1
    }, "2026-11-01", "2026-11-20")).toEqual(["2026-11-02", "2026-11-09", "2026-11-16"]);
    expect(generateOccurrences({
      id: "custom", frequency: "interval", startsOn: "2026-11-01", intervalCount: 2, intervalUnit: "week"
    }, "2026-11-01", "2026-11-15")).toEqual(["2026-11-01", "2026-11-15"]);
  });

  it("respects intervalCount for weekly rules", () => {
    expect(generateOccurrences({
      id: "every-2-weeks", frequency: "weekly", startsOn: "2026-11-01", weekday: 1, intervalCount: 2
    }, "2026-11-01", "2026-11-30")).toEqual(["2026-11-02", "2026-11-16", "2026-11-30"]);
    expect(generateOccurrences({
      id: "every-week", frequency: "weekly", startsOn: "2026-11-01", weekday: 1, intervalCount: 1
    }, "2026-11-01", "2026-11-20")).toEqual(["2026-11-02", "2026-11-09", "2026-11-16"]);
  });

  it("anchors biweekly occurrences to the start date", () => {
    expect(generateOccurrences({
      id: "biweekly", frequency: "biweekly", startsOn: "2026-11-01"
    }, "2026-11-01", "2026-11-30")).toEqual(["2026-11-01", "2026-11-15", "2026-11-29"]);
  });

  it("respects start and end boundaries", () => {
    expect(generateOccurrences({
      id: "limited", frequency: "daily", startsOn: "2026-11-01", endsOn: "2026-11-03"
    }, "2026-11-02", "2026-11-10")).toEqual(["2026-11-02", "2026-11-03"]);
  });
});

describe("monthly equivalent of a recurrence", () => {
  it("converts daily, weekly, biweekly, monthly and yearly amounts to a monthly value", () => {
    expect(monthlyEquivalentCents({ frequency: "monthly", amountCents: 180000 })).toBe(180000);
    expect(monthlyEquivalentCents({ frequency: "yearly", amountCents: 120000 })).toBe(10000);
    expect(monthlyEquivalentCents({ frequency: "weekly", amountCents: 10000 })).toBe(43333);
    expect(monthlyEquivalentCents({ frequency: "biweekly", amountCents: 20000 })).toBe(43333);
    expect(monthlyEquivalentCents({ frequency: "daily", amountCents: 1000 })).toBe(30000);
    expect(monthlyEquivalentCents({ frequency: "monthly", intervalCount: 2, amountCents: 10000 })).toBe(5000);
  });
  it("returns null for interval rules without a known unit and for invalid amounts", () => {
    expect(monthlyEquivalentCents({ frequency: "interval", amountCents: 10000 })).toBeNull();
    expect(monthlyEquivalentCents({ frequency: "interval", intervalUnit: "month", intervalCount: 3, amountCents: 9000 })).toBe(3000);
    expect(monthlyEquivalentCents({ frequency: "monthly", amountCents: 0 })).toBeNull();
  });
});
