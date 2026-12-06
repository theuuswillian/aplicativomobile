import { describe, expect, it } from "vitest";
import { calculateInvestmentSummary } from "../src/domain/investments";

describe("investment ledger in exact cents", () => {
  it("calculates fractional-quantity cost without binary float error", () => {
    // 2,675 unidades a R$ 1,00: custo exato de 268 centavos (267,5 com half-up).
    // O cálculo antigo em float dava 267, porque 2.675 * 100 = 267.49999… em binário.
    expect(calculateInvestmentSummary([
      { type: "buy", date: "2026-01-01", quantity: 2.675, unitPriceCents: 100 },
    ])).toMatchObject({ quantity: 2.675, costBasisCents: 268, averageCostCents: 100 });
  });

  it("removes the exact proportional cost on a partial sale", () => {
    const result = calculateInvestmentSummary([
      { type: "opening", date: "2026-01-01", quantity: 3, costCents: 100001 },
      { type: "sell", date: "2026-02-01", quantity: 1, unitPriceCents: 40000 },
    ]);
    // Custo removido: 100001 / 3 = 33333,67 → 33334 (half-up); restante 66667.
    expect(result.costBasisCents).toBe(66667);
    expect(result.realizedProfitCents).toBe(40000 - 33334);
  });
});
