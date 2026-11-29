import { describe, expect, it } from "vitest";
import { calculateInvestmentSummary, normalizeManualReferencePrice } from "../src/domain/investments";

describe("investment ledger", () => {
  it("calculates weighted average cost, partial sales and dividends", () => {
    expect(calculateInvestmentSummary([
      { type: "opening", date: "2026-01-01", quantity: 10, costCents: 100000 },
      { type: "buy", date: "2026-02-01", quantity: 10, unitPriceCents: 12000, feesCents: 1000 },
      { type: "sell", date: "2026-03-01", quantity: 5, unitPriceCents: 13000, feesCents: 500 },
      { type: "dividend", date: "2026-04-01", amountCents: 2500 }
    ])).toEqual({
      quantity: 15,
      costBasisCents: 165750,
      averageCostCents: 11050,
      realizedProfitCents: 9250,
      dividendsReceivedCents: 2500,
      error: null
    });
  });

  it("rejects impossible calendar dates instead of accepting the ISO shape alone", () => {
    expect(() => calculateInvestmentSummary([
      { type: "opening", date: "2026-02-29", quantity: 1, costCents: 1000 },
    ])).toThrow(/Data de operação inválida/);
  });

  it("does not apply an impossible sale to the position", () => {
    const result = calculateInvestmentSummary([
      { type: "opening", date: "2026-01-01", quantity: 2, costCents: 20000 },
      { type: "sell", date: "2026-02-01", quantity: 3, unitPriceCents: 12000 }
    ]);
    expect(result.quantity).toBe(2);
    expect(result.error).toContain("Venda superior");
  });

  it("orders same-day opening position before subsequent operations", () => {
    const result = calculateInvestmentSummary([
      { type: "buy", date: "2026-01-01", quantity: 1, unitPriceCents: 1000 },
      { type: "opening", date: "2026-01-01", quantity: 2, costCents: 2000 }
    ]);
    expect(result.quantity).toBe(3);
  });
});

describe("manual investment reference price", () => {
  it("normalizes Brazilian decimal comma and accepts bounded positive values", async () => {
    expect(normalizeManualReferencePrice(" 32,45 ")).toBe("32.45");
    expect(normalizeManualReferencePrice("0.00000001")).toBe("0.00000001");
  });

  it("rejects zero, negative, malformed and excessive precision values", async () => {
    const { normalizeManualReferencePrice } = await import("../src/domain/investments");
    for (const value of ["0", "-1", "1.123456789", "1,2,3", "1e3", "12345678901", ""]) {
      expect(normalizeManualReferencePrice(value)).toBeNull();
    }
  });
});


describe("investment quantity input", () => {
  it("accepts integer and fractional quantities with Brazilian decimal comma", async () => {
    const { normalizeInvestmentQuantity } = await import("../src/lib/investment-input");
    expect(normalizeInvestmentQuantity("10")).toEqual({ atoms: 1_000_000_000n, normalized: "10.00000000" });
    expect(normalizeInvestmentQuantity("2,5")).toEqual({ atoms: 250_000_000n, normalized: "2.50000000" });
    expect(normalizeInvestmentQuantity("0,00000001")).toEqual({ atoms: 1n, normalized: "0.00000001" });
  });

  it("rejects empty, zero, negative, malformed and excessive precision quantities", async () => {
    const { normalizeInvestmentQuantity } = await import("../src/lib/investment-input");
    for (const value of ["", "0", "0,0", "-2", "2,123456789", "1,2,3", "1e3"]) {
      expect(normalizeInvestmentQuantity(value)).toBeNull();
    }
  });
});
