import { describe, expect, it } from "vitest";
import {
  allocateMonthlyIncome,
  calculatePassiveIncomeSnapshot,
  forecastIncomeGoalCompletion,
  sortIncomeGoals,
} from "../src/domain/income-goals";

const today = "2026-11-25";
describe("passive income snapshot", () => {
  it("averages received FII and stock provents over 12 months and excludes pending events", () => {
    const result = calculatePassiveIncomeSnapshot({
      today,
      assets: [
        { id: "fii", asset_class: "fii", currency: "BRL" },
        { id: "stock", asset_class: "stock", currency: "BRL" },
      ],
      operations: [],
      events: [
        { asset_id: "fii", event_type: "distribution", reference_date: "2026-10-10", payment_date: "2026-10-15", received_amount: "120.00", status: "received" },
        { asset_id: "stock", event_type: "dividend", reference_date: "2026-05-10", payment_date: "2026-05-15", received_amount: "60.00", status: "received" },
        { asset_id: "stock", event_type: "dividend", reference_date: "2026-11-20", payment_date: "2026-12-01", received_amount: "500.00", status: "planned" },
      ],
    });
    expect(result.proventsReceived12mCents).toBe(18000);
    expect(result.proventsMonthlyAverageCents).toBe(1500);
    expect(result.projectedMonthlyCents).toBe(1500);
  });

  it("estimates only active fixed-rate positions and keeps indexed rates out without a benchmark", () => {
    const result = calculatePassiveIncomeSnapshot({
      today,
      assets: [
        { id: "prefixado", asset_class: "fixed_income", currency: "BRL", metadata: { fixed_income: { indexer: "PREFIXADO", annual_rate_percent: "12", start_date: "2026-01-01", maturity_date: "2027-01-01" } } },
        { id: "cdi", asset_class: "fixed_income", currency: "BRL", metadata: { fixed_income: { indexer: "CDI", annual_rate_percent: "100", start_date: "2026-01-01", maturity_date: "2027-01-01" } } },
      ],
      operations: [
        { asset_id: "prefixado", operation_type: "opening", operation_date: "2026-01-01", quantity: "1000", unit_price: "1", gross_amount: "1000.00", fees: "0.00" },
        { asset_id: "cdi", operation_type: "opening", operation_date: "2026-01-01", quantity: "500", unit_price: "1", gross_amount: "500.00", fees: "0.00" },
      ],
      events: [],
    });
    expect(result.fixedIncomeEstimatedMonthlyCents).toBeGreaterThan(900);
    expect(result.fixedIncomeEstimatedMonthlyCents).toBeLessThan(1001);
    expect(result.unsupportedFixedIncomeCount).toBe(1);
    expect(result.projectedMonthlyCents).toBe(result.fixedIncomeEstimatedMonthlyCents);
  });

  it("keeps funds, pension and other investments out of the fixed-income estimate, new or legacy rows", () => {
    const result = calculatePassiveIncomeSnapshot({
      today,
      assets: [
        { id: "legacy-fund", asset_class: "fixed_income", currency: "BRL", metadata: { investment_kind: "fund", fund: { cnpj: null } } },
        { id: "fund", asset_class: "fund", currency: "BRL", metadata: { investment_kind: "fund" } },
        { id: "pension", asset_class: "pension", currency: "BRL", metadata: { investment_kind: "pension" } },
        { id: "other", asset_class: "other", currency: "BRL", metadata: { investment_kind: "other" } },
      ],
      operations: [],
      events: [],
    });
    expect(result.fixedIncomeEstimatedMonthlyCents).toBe(0);
    expect(result.unsupportedFixedIncomeCount).toBe(0);
  });

  it("does not count old, foreign-currency, cancelled or unreceived income as BRL provents", () => {
    const result = calculatePassiveIncomeSnapshot({
      today,
      assets: [
        { id: "old", asset_class: "fii", currency: "BRL" },
        { id: "usd", asset_class: "stock", currency: "USD" },
      ],
      operations: [],
      events: [
        { asset_id: "old", event_type: "dividend", reference_date: "2024-01-01", payment_date: "2024-01-02", received_amount: "99.00", status: "received" },
        { asset_id: "usd", event_type: "dividend", reference_date: "2026-10-01", payment_date: "2026-10-02", received_amount: "20.00", status: "received" },
        { asset_id: "old", event_type: "dividend", reference_date: "2026-10-01", payment_date: "2026-10-02", received_amount: "50.00", status: "cancelled" },
      ],
    });
    expect(result.proventsReceived12mCents).toBe(0);
    expect(result.allIncomeReceived12mCents).toBe(0);
    expect(result.foreignIncomeEventCount).toBe(1);
  });

  it("estimates the monthly growth trend from the last 12 months of provents", () => {
    const growing = calculatePassiveIncomeSnapshot({
      today,
      assets: [{ id: "fii", asset_class: "fii", currency: "BRL" }],
      operations: [],
      events: [
        ...["2025-12-10", "2026-01-10", "2026-02-10", "2026-03-10", "2026-04-10", "2026-05-10"]
          .map((payment_date) => ({ asset_id: "fii", event_type: "distribution" as const, reference_date: payment_date, payment_date, received_amount: "100.00", status: "received" as const })),
        ...["2026-06-10", "2026-07-10", "2026-08-10", "2026-09-10", "2026-10-10", "2026-11-10"]
          .map((payment_date) => ({ asset_id: "fii", event_type: "distribution" as const, reference_date: payment_date, payment_date, received_amount: "200.00", status: "received" as const })),
      ],
    });
    expect(growing.proventsMonthlyAverageCents).toBe(15000);
    expect(growing.proventsMonthlyTrendCents).toBe(1259);

    const flat = calculatePassiveIncomeSnapshot({
      today,
      assets: [{ id: "fii", asset_class: "fii", currency: "BRL" }],
      operations: [],
      events: ["2025-12-10", "2026-01-10", "2026-02-10", "2026-03-10", "2026-04-10", "2026-05-10", "2026-06-10", "2026-07-10", "2026-08-10", "2026-09-10", "2026-10-10", "2026-11-10"]
        .map((payment_date) => ({ asset_id: "fii", event_type: "distribution" as const, reference_date: payment_date, payment_date, received_amount: "100.00", status: "received" as const })),
    });
    expect(flat.proventsMonthlyTrendCents).toBe(0);

    const declining = calculatePassiveIncomeSnapshot({
      today,
      assets: [{ id: "fii", asset_class: "fii", currency: "BRL" }],
      operations: [],
      events: [
        ...["2025-12-10", "2026-01-10", "2026-02-10", "2026-03-10", "2026-04-10", "2026-05-10"]
          .map((payment_date) => ({ asset_id: "fii", event_type: "distribution" as const, reference_date: payment_date, payment_date, received_amount: "200.00", status: "received" as const })),
        ...["2026-06-10", "2026-07-10", "2026-08-10", "2026-09-10", "2026-10-10", "2026-11-10"]
          .map((payment_date) => ({ asset_id: "fii", event_type: "distribution" as const, reference_date: payment_date, payment_date, received_amount: "100.00", status: "received" as const })),
      ],
    });
    expect(declining.proventsMonthlyTrendCents).toBe(0);
  });
});

describe("income goal waterfall allocation", () => {
  const goals = [
    { id: "a", targetMonthlyCents: 10000 },
    { id: "b", targetMonthlyCents: 20000 },
    { id: "c", targetMonthlyCents: 5000 },
  ];

  it("pays goals in display order and never counts the same income twice", () => {
    const result = allocateMonthlyIncome(goals, 25000);
    expect(result).toEqual([
      { goalId: "a", targetMonthlyCents: 10000, allocatedCents: 10000, remainingCents: 0, reached: true },
      { goalId: "b", targetMonthlyCents: 20000, allocatedCents: 15000, remainingCents: 5000, reached: false },
      { goalId: "c", targetMonthlyCents: 5000, allocatedCents: 0, remainingCents: 5000, reached: false },
    ]);
    expect(result.reduce((total, item) => total + item.allocatedCents, 0)).toBe(25000);
  });

  it("allocates nothing without income and covers everything when income is enough", () => {
    expect(allocateMonthlyIncome(goals, 0).every((item) => item.allocatedCents === 0)).toBe(true);
    const covered = allocateMonthlyIncome(goals, 35000);
    expect(covered.every((item) => item.reached)).toBe(true);
    expect(covered.reduce((total, item) => total + item.allocatedCents, 0)).toBe(35000);
  });
});

describe("income goal completion forecast", () => {
  it("forecasts each goal after the remaining amounts of the previous ones", () => {
    const allocations = allocateMonthlyIncome([
      { id: "a", targetMonthlyCents: 10000 },
      { id: "b", targetMonthlyCents: 20000 },
      { id: "c", targetMonthlyCents: 5000 },
    ], 25000);
    expect(forecastIncomeGoalCompletion(allocations, 1000, "2026-11-25")).toEqual([null, "2027-04", "2027-09"]);
  });

  it("returns no forecast without income growth", () => {
    const allocations = allocateMonthlyIncome([{ id: "a", targetMonthlyCents: 10000 }], 5000);
    expect(forecastIncomeGoalCompletion(allocations, 0, "2026-11-25")).toEqual([null]);
  });
});

describe("income goal sorting", () => {
  const goals = [
    { id: "a", targetMonthlyCents: 30000, sortOrder: 0 },
    { id: "b", targetMonthlyCents: 10000, sortOrder: 1 },
    { id: "c", targetMonthlyCents: 20000, sortOrder: 2 },
  ];
  const ids = (items: readonly { id: string }[]) => items.map((item) => item.id);

  it("puts the closest to completion first and keeps the registered order", () => {
    expect(ids(sortIncomeGoals(goals, "closest", 15000, 1000, "2026-11-25"))).toEqual(["b", "c", "a"]);
    expect(ids(sortIncomeGoals(goals, "smallest", 15000, 1000, "2026-11-25"))).toEqual(["b", "c", "a"]);
    expect(ids(sortIncomeGoals(goals, "largest", 15000, 1000, "2026-11-25"))).toEqual(["a", "c", "b"]);
    expect(ids(sortIncomeGoals(goals, "registered", 15000, 1000, "2026-11-25"))).toEqual(["a", "b", "c"]);
  });

  it("sorts by forecast month, with reached goals first", () => {
    expect(ids(sortIncomeGoals(goals, "forecast", 15000, 1000, "2026-11-25"))).toEqual(["b", "c", "a"]);
    expect(ids(sortIncomeGoals(goals, "forecast", 15000, 0, "2026-11-25"))).toEqual(["b", "c", "a"]);
  });
});
