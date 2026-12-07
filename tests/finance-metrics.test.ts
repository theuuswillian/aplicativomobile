import { describe, expect, it } from "vitest";
import { expensesByCategory, monthLabel, monthlyFlow, monthTotals, nextMonthKey, percentChange, plannedMonthTotals, previousMonthKey, trendSeries } from "../src/lib/finance-metrics";
import type { CategoryRow, TransactionRow } from "../src/types/app";

const tx = (kind: TransactionRow["kind"], amount: string | number, date: string, status: TransactionRow["status"] = "paid", category_id: string | null = null) =>
  ({ kind, status, amount: amount as string, transaction_date: date, category_id });

const rows = [
  tx("income", "5000.00", "2026-11-05"),
  tx("expense", 1234.5, "2026-11-10", "paid", "c1"),
  tx("expense", "300.00", "2026-11-12", "planned", "c1"),
  tx("expense", "200.00", "2026-11-15", "cancelled", "c2"),
  tx("transfer", "900.00", "2026-11-16"),
  tx("expense", "100.00", "2026-11-20", "paid", "c2"),
  tx("income", "4000.00", "2026-10-05"),
  tx("expense", "1000.00", "2026-10-08", "paid", "c1"),
];
const categories: CategoryRow[] = [
  { id: "c1", name: "Mercado", kind: "expense", color: null, icon: null },
  { id: "c2", name: "Lazer", kind: "expense", color: null, icon: null },
  { id: "c3", name: "Salário", kind: "income", color: null, icon: null },
];

describe("métricas financeiras da interface", () => {
  it("soma apenas lançamentos realizados e ignora transferências", () => {
    expect(monthTotals(rows, "2026-11")).toEqual({ income: 5000, expense: 1334.5, net: 3665.5 });
  });

  it("calcula o mês anterior inclusive na virada do ano", () => {
    expect(previousMonthKey("2026-11")).toBe("2026-10");
    expect(previousMonthKey("2026-01")).toBe("2025-12");
  });

  it("calcula o mês seguinte inclusive na virada do ano", () => {
    expect(nextMonthKey("2026-11")).toBe("2026-12");
    expect(nextMonthKey("2026-12")).toBe("2027-01");
  });

  it("rotula o mês em português com inicial maiúscula", () => {
    expect(monthLabel("2026-11")).toBe("Novembro de 2026");
    expect(monthLabel("2026-01")).toBe("Janeiro de 2026");
  });

  it("soma só os previstos do mês, sem realizados, cancelados ou transferências", () => {
    const planned = [
      tx("expense", "300.00", "2026-11-12", "planned", "c1"),
      tx("income", "800.00", "2026-11-18", "planned"),
      tx("expense", "50.00", "2026-11-20", "planned", "c2"),
      tx("expense", "999.00", "2026-11-21", "paid", "c1"),
      tx("expense", "999.00", "2026-11-22", "cancelled", "c1"),
      tx("transfer", "999.00", "2026-11-23", "planned"),
      tx("expense", "999.00", "2026-10-12", "planned", "c1"),
    ];
    expect(plannedMonthTotals(planned, "2026-11")).toEqual({ income: 800, expense: 350, incomeCount: 1, expenseCount: 2 });
    expect(plannedMonthTotals(planned, "2026-10")).toEqual({ income: 0, expense: 999, incomeCount: 0, expenseCount: 1 });
  });

  it("monta a série mensal terminando no mês de referência", () => {
    const flow = monthlyFlow(rows, "2026-11-26", 3);
    expect(flow.map((point) => point.key)).toEqual(["2026-09", "2026-10", "2026-11"]);
    expect(flow[1]).toMatchObject({ income: 4000, expense: 1000 });
    expect(flow[2]).toMatchObject({ income: 5000, expense: 1334.5 });
  });

  it("não desloca o mês de referência com o fuso horário do dispositivo", () => {
    // 1º de dezembro ao meio-dia UTC ainda é novembro em fusos atrás de UTC;
    // a série mensal deve usar o mês civil da data de referência, não o local.
    expect(monthlyFlow(rows, "2026-12-01", 2).map((point) => point.key)).toEqual(["2026-11", "2026-12"]);
    expect(monthlyFlow(rows, "2026-11-01", 1).map((point) => point.key)).toEqual(["2026-11"]);
  });

  it("agrupa despesas realizadas por categoria em ordem decrescente", () => {
    expect(expensesByCategory(rows, categories, "2026-11").map((item) => [item.id, item.amount])).toEqual([["c1", 1234.5], ["c2", 100]]);
  });

  it("não inventa variação sem base positiva", () => {
    expect(percentChange(150, 100)).toBe(50);
    expect(percentChange(100, 0)).toBeNull();
    expect(percentChange(Number.NaN, 10)).toBeNull();
  });
});

describe("trendSeries", () => {
  it("esconde a minilinha com menos de 3 meses com movimento", () => {
    expect(trendSeries([0, 0, 0, 0, 0, 51])).toBeNull();
    expect(trendSeries([0, 0, 0, 0, 120, 51])).toBeNull();
    expect(trendSeries([0, 0, 0, 0, 0, 0])).toBeNull();
  });
  it("desenha a partir do primeiro mês com movimento quando há 3 ou mais", () => {
    expect(trendSeries([0, 0, 10, 0, 20, 30])).toEqual([10, 0, 20, 30]);
    expect(trendSeries([5, 6, 7, 8, 9, 10])).toEqual([5, 6, 7, 8, 9, 10]);
  });
  it("usa a atividade informada para séries acumuladas", () => {
    expect(trendSeries([100, 100, 100, 100, 100, 100], [0, 0, 0, 0, 1, 1])).toBeNull();
    expect(trendSeries([0, 0, 100, 150, 120, 200], [0, 0, 1, 1, 1, 1])).toEqual([100, 150, 120, 200]);
  });
});
