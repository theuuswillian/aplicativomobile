import { describe, expect, it } from "vitest";
import { addIsoDays, daysBetweenIsoDates, formatBusinessDate, isIsoDate, parseIsoDate, toIsoDate, todayInBrazil } from "../src/lib/date";

describe("todayInBrazil", () => {
  it("uses the Sao Paulo calendar date before UTC midnight", () => {
    expect(todayInBrazil(new Date("2026-11-26T01:00:00.000Z"))).toBe("2026-11-25");
  });

  it("uses the Sao Paulo calendar date after UTC midnight", () => {
    expect(todayInBrazil(new Date("2026-11-26T15:00:00.000Z"))).toBe("2026-11-26");
  });
});

describe("business dates (ex-dates.ts, consolidado em lib/date)", () => {
  it("formats a calendar date in Brazilian notation", () => {
    expect(formatBusinessDate("2026-11-22")).toBe("22/11/2026");
  });

  it("derives the current date in the business timezone", () => {
    expect(todayInBrazil(new Date("2026-11-23T02:30:00.000Z"))).toBe("2026-11-22");
  });

  it("rejects invalid dates", () => {
    expect(() => formatBusinessDate("not-a-date")).toThrow();
    expect(() => parseIsoDate("2026-02-29")).toThrow();
    expect(parseIsoDate("2026-11-22")).toEqual(new Date("2026-11-22T12:00:00.000Z"));
    expect(toIsoDate(new Date("2026-11-22T12:00:00.000Z"))).toBe("2026-11-22");
  });
});

describe("civil ISO dates", () => {
  it("rejects impossible calendar dates, including non-leap February 29", () => {
    expect(isIsoDate("2026-02-29")).toBe(false);
    expect(isIsoDate("2024-02-29")).toBe(true);
    expect(isIsoDate("2026-13-01")).toBe(false);
    expect(isIsoDate("2026-04-31")).toBe(false);
  });

  it("adds and compares calendar days independently of device timezone", () => {
    expect(addIsoDays("2026-11-29", 30)).toBe("2026-12-29");
    expect(daysBetweenIsoDates("2026-11-29", "2026-12-29")).toBe(30);
    expect(daysBetweenIsoDates("2026-12-29", "2026-11-29")).toBe(-30);
  });
});
