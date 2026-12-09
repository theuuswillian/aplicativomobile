import { describe, expect, it } from "vitest";
import {
  allocateMonthlyIncome,
  calculateIncomeCoverage,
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
    // FII paga todo mês: o último provento recente projeta o mês (R$ 120,00);
    // a ação usa a média de 12 meses (R$ 60,00 / 12 = R$ 5,00).
    expect(result.proventsProjectedMonthlyCents).toBe(12500);
    expect(result.projectedMonthlyCents).toBe(12500);
    expect(result.perAsset.map((item) => ({ symbol: item.symbol, monthlyCents: item.monthlyCents, basis: item.basis }))).toEqual([
      { symbol: "fii", monthlyCents: 12000, basis: "last" },
      { symbol: "stock", monthlyCents: 500, basis: "average12m" },
    ]);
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

describe("FII monthly projection", () => {
  const fiiOperations = [
    { asset_id: "mxrf", operation_type: "buy" as const, operation_date: "2026-01-10", quantity: "525", unit_price: "8.69", gross_amount: "4562.25", fees: "0.00" },
  ];
  it("projects a FII from the expected dividend per share when nothing was received yet", () => {
    const result = calculatePassiveIncomeSnapshot({
      today,
      assets: [{ id: "mxrf", symbol: "MXRF11", name: "Maxi Renda", asset_class: "fii", currency: "BRL", metadata: { expected_monthly_dividend_per_share: "0.10" } }],
      operations: fiiOperations,
      events: [],
    });
    // 525 cotas × R$ 0,10 = R$ 52,50/mês.
    expect(result.proventsProjectedMonthlyCents).toBe(5250);
    expect(result.projectedMonthlyCents).toBe(5250);
    expect(result.perAsset).toHaveLength(1);
    expect(result.perAsset[0].basis).toBe("expected");
    expect(result.perAsset[0].monthlyPerShareCents).toBe(10);
  });

  it("prefers the last recent FII distribution over the expected dividend and the average", () => {
    const result = calculatePassiveIncomeSnapshot({
      today,
      assets: [{ id: "mxrf", symbol: "MXRF11", name: "Maxi Renda", asset_class: "fii", currency: "BRL", metadata: { expected_monthly_dividend_per_share: "0.10" } }],
      operations: fiiOperations,
      events: [
        { asset_id: "mxrf", event_type: "distribution" as const, reference_date: "2026-11-10", payment_date: "2026-11-14", received_amount: "47.25", status: "received" as const },
        { asset_id: "mxrf", event_type: "distribution" as const, reference_date: "2026-10-10", payment_date: "2026-10-14", received_amount: "47.25", status: "received" as const },
      ],
    });
    expect(result.proventsProjectedMonthlyCents).toBe(4725);
    expect(result.perAsset[0].basis).toBe("last");
    expect(result.perAsset[0].lastAmountCents).toBe(4725);
  });

  it("falls back to the expected dividend when the last FII distribution is older than 90 days", () => {
    const result = calculatePassiveIncomeSnapshot({
      today,
      assets: [{ id: "mxrf", symbol: "MXRF11", name: "Maxi Renda", asset_class: "fii", currency: "BRL", metadata: { expected_monthly_dividend_per_share: "0.10" } }],
      operations: fiiOperations,
      events: [
        { asset_id: "mxrf", event_type: "distribution" as const, reference_date: "2026-08-10", payment_date: "2026-08-14", received_amount: "47.25", status: "received" as const },
      ],
    });
    expect(result.proventsProjectedMonthlyCents).toBe(5250);
    expect(result.perAsset[0].basis).toBe("expected");
  });

  it("projects a stock from the 12-month average and uses the expected dividend only without receipts", () => {
    const withAverage = calculatePassiveIncomeSnapshot({
      today,
      assets: [{ id: "petr", symbol: "PETR4", name: "Petrobras", asset_class: "stock", currency: "BRL", metadata: { expected_monthly_dividend_per_share: "0.50" } }],
      operations: [{ asset_id: "petr", operation_type: "buy" as const, operation_date: "2026-03-10", quantity: "100", unit_price: "35.00", gross_amount: "3500.00", fees: "0.00" }],
      events: [
        { asset_id: "petr", event_type: "dividend" as const, reference_date: "2026-05-10", payment_date: "2026-05-15", received_amount: "120.00", status: "received" as const },
      ],
    });
    expect(withAverage.proventsProjectedMonthlyCents).toBe(1000);
    expect(withAverage.perAsset[0].basis).toBe("average12m");

    const withoutReceipts = calculatePassiveIncomeSnapshot({
      today,
      assets: [{ id: "petr", symbol: "PETR4", name: "Petrobras", asset_class: "stock", currency: "BRL", metadata: { expected_monthly_dividend_per_share: "0.50" } }],
      operations: [{ asset_id: "petr", operation_type: "buy" as const, operation_date: "2026-03-10", quantity: "100", unit_price: "35.00", gross_amount: "3500.00", fees: "0.00" }],
      events: [],
    });
    expect(withoutReceipts.proventsProjectedMonthlyCents).toBe(5000);
    expect(withoutReceipts.perAsset[0].basis).toBe("expected");
  });

  it("reports no basis for an asset without receipts, expected dividend or quantity", () => {
    const result = calculatePassiveIncomeSnapshot({
      today,
      assets: [{ id: "mxrf", symbol: "MXRF11", name: "Maxi Renda", asset_class: "fii", currency: "BRL" }],
      operations: fiiOperations,
      events: [],
    });
    expect(result.proventsProjectedMonthlyCents).toBe(0);
    expect(result.perAsset[0].basis).toBe("none");
    expect(result.perAsset[0].monthlyCents).toBe(0);
  });
});

describe("savings goals yield projection", () => {
  it("projects the monthly yield of a caixinha from its annual rate", () => {
    const result = calculatePassiveIncomeSnapshot({
      today,
      assets: [],
      operations: [],
      events: [],
      goals: [{ id: "g1", name: "Reserva de emergência", current_amount: "2500.00", yield_assumption: "12" }],
    });
    // R$ 2.500,00 a 12% a.a. = R$ 2.500 × ((1,12)^(1/12) − 1) ≈ R$ 23,72/mês.
    expect(result.savingsMonthlyCents).toBe(2372);
    expect(result.projectedMonthlyCents).toBe(2372);
    expect(result.savings).toEqual([{ goalId: "g1", name: "Reserva de emergência", principalCents: 250000, annualRatePercent: 12, monthlyCents: 2372 }]);
  });

  it("keeps goals without a rate at zero and skips empty goals", () => {
    const result = calculatePassiveIncomeSnapshot({
      today,
      assets: [],
      operations: [],
      events: [],
      goals: [
        { id: "g1", name: "Reserva", current_amount: "2500.00", yield_assumption: null },
        { id: "g2", name: "Vazia", current_amount: "0.00", yield_assumption: "12" },
      ],
    });
    expect(result.savingsMonthlyCents).toBe(0);
    expect(result.savings).toEqual([{ goalId: "g1", name: "Reserva", principalCents: 250000, annualRatePercent: null, monthlyCents: 0 }]);
  });
});

describe("upcoming income", () => {
  it("sums announced and planned payments in the next 30 days and keeps the nearest", () => {
    const result = calculatePassiveIncomeSnapshot({
      today,
      assets: [
        { id: "mxrf", symbol: "MXRF11", name: "Maxi Renda", asset_class: "fii", currency: "BRL" },
        { id: "petr", symbol: "PETR4", name: "Petrobras", asset_class: "stock", currency: "BRL" },
      ],
      operations: [],
      events: [
        { asset_id: "mxrf", event_type: "distribution" as const, reference_date: "2026-11-20", payment_date: "2026-12-05", announced_amount: "47.25", received_amount: "0.00", status: "announced" as const },
        { asset_id: "petr", event_type: "dividend" as const, reference_date: "2026-11-20", payment_date: "2026-12-20", announced_amount: "80.00", received_amount: "0.00", status: "planned" as const },
        { asset_id: "petr", event_type: "dividend" as const, reference_date: "2026-11-20", payment_date: "2027-02-01", announced_amount: "90.00", received_amount: "0.00", status: "planned" as const },
        { asset_id: "mxrf", event_type: "distribution" as const, reference_date: "2026-11-10", payment_date: "2026-11-14", announced_amount: "47.25", received_amount: "47.25", status: "received" as const },
      ],
    });
    expect(result.upcomingCents30d).toBe(12725);
    expect(result.upcomingCount).toBe(2);
    expect(result.nextPayment).toEqual({ date: "2026-12-05", assetId: "mxrf", symbol: "MXRF11", amountCents: 4725 });
  });
});

describe("income coverage waterfall", () => {
  const commitments = [
    { id: "invoice", label: "Fatura Nubank", detail: "vence dia 17", amountCents: 31275 },
    { id: "rent", label: "Aluguel", detail: "todo mês", amountCents: 180000 },
    { id: "market", label: "Mercado", detail: "média mensal", amountCents: 35865 },
  ];

  it("pays commitments in order and reports the next one with what is missing", () => {
    const result = calculateIncomeCoverage({ projectedMonthlyCents: 50000, averageMonthlyExpenseCents: 37705, commitments });
    expect(result.covered.map((item) => item.id)).toEqual(["invoice"]);
    expect(result.covered[0].allocatedCents).toBe(31275);
    expect(result.next).toEqual({ id: "rent", label: "Aluguel", detail: "todo mês", amountCents: 180000, remainingCents: 161275 });
    expect(result.coveragePercent).toBe(133);
    expect(result.remainingIncomeCents).toBe(0);
  });

  it("covers everything and keeps the leftover when income is enough", () => {
    const result = calculateIncomeCoverage({ projectedMonthlyCents: 300000, averageMonthlyExpenseCents: 247140, commitments });
    expect(result.covered).toHaveLength(3);
    expect(result.next).toBeNull();
    expect(result.remainingIncomeCents).toBe(300000 - 31275 - 180000 - 35865);
    expect(result.coveragePercent).toBe(121);
  });

  it("covers nothing without income and has no coverage percent without an expense average", () => {
    const result = calculateIncomeCoverage({ projectedMonthlyCents: 0, averageMonthlyExpenseCents: 37705, commitments });
    expect(result.covered).toEqual([]);
    expect(result.next?.id).toBe("invoice");
    expect(result.next?.remainingCents).toBe(31275);
    expect(calculateIncomeCoverage({ projectedMonthlyCents: 10000, averageMonthlyExpenseCents: 0, commitments }).coveragePercent).toBeNull();
  });
});
