import { describe, expect, it } from "vitest";
import {
  calculateBudgetRemaining,
  calculateGoalProgress,
  type LedgerEntry,
} from "../src/domain/finance";
import {
  budgetDaysLeft,
  budgetPercent,
  sortBudgetCards,
  summarizeBudgets,
} from "../src/features/budgets/budget-cards";

// Regras de orçamentos e metas em src/domain/finance.ts. Orçamento usa apenas
// despesas realizadas ("paid"); previsto e cancelado não consomem o limite.

function expense(
  overrides: Partial<LedgerEntry> & { id: string },
): LedgerEntry {
  return {
    kind: "expense",
    amountCents: 3000,
    date: "2026-11-02",
    categoryId: "food",
    ...overrides,
  };
}

describe("calculateBudgetRemaining — orçamentos por categoria e mês", () => {
  it("desconta apenas despesas realizadas da categoria no mês", () => {
    const entries = [
      expense({ id: "1", amountCents: 3000 }),
      expense({ id: "2", amountCents: 2000, date: "2026-11-10" }),
    ];
    expect(calculateBudgetRemaining(10000, entries, "2026-11", "food")).toBe(5000);
  });

  it("ignora previsto, cancelado, outro mês, outra categoria e receita", () => {
    const entries = [
      expense({ id: "1", amountCents: 3000 }),
      expense({ id: "2", status: "planned", amountCents: 2000 }),
      expense({ id: "3", status: "cancelled", amountCents: 5000 }),
      expense({ id: "4", amountCents: 4000, date: "2026-10-02" }),
      expense({ id: "5", amountCents: 4000, categoryId: "leisure" }),
      expense({ id: "6", kind: "income", amountCents: 9000 }),
    ];
    expect(calculateBudgetRemaining(10000, entries, "2026-11", "food")).toBe(7000);
  });

  it("permite saldo negativo quando o gasto estoura o orçamento", () => {
    expect(
      calculateBudgetRemaining(5000, [expense({ id: "1", amountCents: 12000 })], "2026-11", "food"),
    ).toBe(-7000);
  });

  it("não consome nada sem lançamentos e rejeita orçamento ou mês inválido", () => {
    expect(calculateBudgetRemaining(0, [], "2026-11", "food")).toBe(0);
    expect(calculateBudgetRemaining(10000, [], "2026-11", "food")).toBe(10000);
    expect(() => calculateBudgetRemaining(-1, [], "2026-11", "food")).toThrow(TypeError);
    expect(() => calculateBudgetRemaining(10000, [], "2026-13", "food")).toThrow(TypeError);
    expect(() => calculateBudgetRemaining(10000, [], "novembro", "food")).toThrow(TypeError);
  });
});

describe("calculateGoalProgress — metas financeiras", () => {
  it("soma apenas aportes realizados e calcula restante e percentual", () => {
    expect(
      calculateGoalProgress(10000, [
        { amountCents: 2500 },
        { amountCents: 1000, status: "planned" },
        { amountCents: 500, status: "cancelled" },
      ]),
    ).toEqual({ contributedCents: 2500, remainingCents: 7500, percentage: 25 });
  });

  it("trava o percentual em 100% e o restante em zero quando a meta é ultrapassada", () => {
    expect(calculateGoalProgress(10000, [{ amountCents: 15000 }])).toEqual({
      contributedCents: 15000,
      remainingCents: 0,
      percentage: 100,
    });
  });

  it("arredonda o percentual para duas casas decimais", () => {
    expect(calculateGoalProgress(300, [{ amountCents: 100 }]).percentage).toBe(33.33);
    expect(calculateGoalProgress(300, [{ amountCents: 200 }]).percentage).toBe(66.67);
  });

  it("rejeita meta sem valor-alvo positivo e aporte negativo", () => {
    expect(() => calculateGoalProgress(0, [])).toThrow(TypeError);
    expect(() => calculateGoalProgress(10000, [{ amountCents: -1 }])).toThrow(TypeError);
    expect(calculateGoalProgress(10000, [])).toEqual({
      contributedCents: 0,
      remainingCents: 10000,
      percentage: 0,
    });
  });
});

describe("sortBudgetCards — estourados primeiro, depois maior uso", () => {
  it("ordena estourados antes dos demais e por percentual decrescente", () => {
    const sorted = sortBudgetCards([
      { id: "a", name: "Mercado", spentCents: 50000n, limitCents: 120000n },
      { id: "b", name: "Lazer", spentCents: 34200n, limitCents: 30000n },
      { id: "c", name: "Restaurantes", spentCents: 48600n, limitCents: 50000n },
      { id: "d", name: "Transporte", spentCents: 90000n, limitCents: 40000n },
    ]);
    expect(sorted.map((card) => card.name)).toEqual([
      "Transporte",
      "Lazer",
      "Restaurantes",
      "Mercado",
    ]);
    expect(sorted[0]).toMatchObject({ exceeded: true, percent: 225, remainingCents: -50000n });
    expect(sorted[3]).toMatchObject({ exceeded: false, percent: 41 });
  });

  it("desempata por nome e zera o percentual sem limite", () => {
    expect(budgetPercent(5000n, 0n)).toBe(0);
    const sorted = sortBudgetCards([
      { id: "a", name: "Zebra", spentCents: 1000n, limitCents: 2000n },
      { id: "b", name: "Abelha", spentCents: 1000n, limitCents: 2000n },
    ]);
    expect(sorted.map((card) => card.name)).toEqual(["Abelha", "Zebra"]);
  });
});

describe("summarizeBudgets — totais do mês", () => {
  it("soma limites e gastos e permite restante negativo", () => {
    expect(summarizeBudgets([
      { id: "a", name: "A", spentCents: 120000n, limitCents: 100000n },
      { id: "b", name: "B", spentCents: 10000n, limitCents: 50000n },
    ])).toEqual({ limitCents: 150000n, spentCents: 130000n, remainingCents: 20000n });
    expect(summarizeBudgets([])).toEqual({ limitCents: 0n, spentCents: 0n, remainingCents: 0n });
  });
});

describe("budgetDaysLeft — dias restantes no mês do orçamento", () => {
  it("conta do dia atual até o fim do mês", () => {
    expect(budgetDaysLeft(2026, 12, "2026-12-06")).toBe(25);
    expect(budgetDaysLeft(2026, 2, "2026-02-28")).toBe(0);
  });

  it("devolve o mês cheio antes de começar e zero depois de passar", () => {
    expect(budgetDaysLeft(2027, 1, "2026-12-06")).toBe(31);
    expect(budgetDaysLeft(2026, 11, "2026-12-06")).toBe(0);
  });

  it("rejeita mês e data inválidos", () => {
    expect(() => budgetDaysLeft(2026, 13, "2026-12-06")).toThrow(TypeError);
    expect(() => budgetDaysLeft(2026, 12, "06/12/2026")).toThrow(TypeError);
  });
});
