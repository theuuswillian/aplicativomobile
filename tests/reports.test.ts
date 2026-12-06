import { describe, expect, it } from "vitest";
import {
  expensesByCategory,
  monthTotals,
  monthlyFlow,
  percentChange,
} from "../src/lib/finance-metrics";
import type { CategoryRow, TransactionRow } from "../src/types/app";

// Regras do relatório mensal (ReportsPanel) em src/lib/finance-metrics.ts:
// só entram lançamentos realizados ("paid") do mês; transferências e previstos
// ficam de fora; as despesas são agrupadas por categoria, da maior para a menor.

function tx(
  kind: TransactionRow["kind"],
  amount: string,
  date: string,
  status: TransactionRow["status"] = "paid",
  category_id: string | null = null,
): TransactionRow {
  return { kind, status, amount, transaction_date: date, category_id } as TransactionRow;
}

const categories: CategoryRow[] = [
  { id: "c1", name: "Mercado", kind: "expense", color: null, icon: null },
  { id: "c2", name: "Lazer", kind: "expense", color: null, icon: null },
  { id: "c3", name: "Salário", kind: "income", color: null, icon: null },
];

const rows = [
  tx("income", "5000.00", "2026-11-05"),
  tx("expense", "1234.50", "2026-11-10", "paid", "c1"),
  tx("expense", "300.00", "2026-11-12", "planned", "c1"),
  tx("expense", "200.00", "2026-11-15", "cancelled", "c2"),
  tx("transfer", "900.00", "2026-11-16"),
  tx("expense", "100.00", "2026-11-20", "paid", "c2"),
  tx("income", "4000.00", "2026-10-05"),
  tx("expense", "1000.00", "2026-10-08", "paid", "c1"),
];

describe("relatório mensal — totais do mês", () => {
  it("soma só receitas e despesas realizadas e ignora transferências", () => {
    expect(monthTotals(rows, "2026-11")).toEqual({ income: 5000, expense: 1334.5, net: 3665.5 });
    expect(monthTotals(rows, "2026-10")).toEqual({ income: 4000, expense: 1000, net: 3000 });
    expect(monthTotals([], "2026-11")).toEqual({ income: 0, expense: 0, net: 0 });
  });

  it("monta a série mensal terminando no mês de referência, inclusive na virada do ano", () => {
    expect(monthlyFlow(rows, "2026-11-26", 3).map((point) => point.key)).toEqual([
      "2026-09",
      "2026-10",
      "2026-11",
    ]);
    expect(monthlyFlow(rows, "2026-01-15", 2).map((point) => point.key)).toEqual([
      "2025-12",
      "2026-01",
    ]);
    expect(monthlyFlow(rows, "2026-11-26", 1)).toHaveLength(1);
  });
});

describe("relatório mensal — despesas por categoria", () => {
  it("agrupa despesas realizadas por categoria em ordem decrescente", () => {
    expect(expensesByCategory(rows, categories, "2026-11").map((item) => [item.id, item.amount])).toEqual([
      ["c1", 1234.5],
      ["c2", 100],
    ]);
  });

  it("exclui categorias de receita, despesas sem categoria e meses diferentes", () => {
    const mixed = [
      ...rows,
      tx("expense", "999.00", "2026-11-21", "paid", null),
      tx("expense", "888.00", "2026-11-21", "paid", "c3"),
      tx("expense", "777.00", "2026-10-21", "paid", "c2"),
    ];
    expect(expensesByCategory(mixed, categories, "2026-11").map((item) => item.id)).toEqual([
      "c1",
      "c2",
    ]);
    expect(expensesByCategory(rows, categories, "2026-09")).toEqual([]);
  });

  it("as participações por categoria somam 100% do total de despesas do mês", () => {
    const byCategory = expensesByCategory(rows, categories, "2026-11");
    const total = byCategory.reduce((sum, item) => sum + item.amount, 0);
    expect(total).toBe(monthTotals(rows, "2026-11").expense);
    const shares = byCategory.map((item) => item.amount / total * 100);
    expect(shares.reduce((sum, share) => sum + share, 0)).toBeCloseTo(100, 10);
  });
});

describe("relatório mensal — variação contra o mês anterior", () => {
  it("calcula a variação percentual e recusa base sem comparação", () => {
    expect(percentChange(150, 100)).toBe(50);
    expect(percentChange(50, 100)).toBe(-50);
    expect(percentChange(100, 100)).toBe(0);
    expect(percentChange(100, 0)).toBeNull();
    expect(percentChange(100, -10)).toBeNull();
    expect(percentChange(Number.NaN, 10)).toBeNull();
  });
});
