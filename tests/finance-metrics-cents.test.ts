import { describe, expect, it } from "vitest";
import { expensesByCategory, monthTotals } from "../src/lib/finance-metrics";
import type { CategoryRow, TransactionRow } from "../src/types/app";

const tx = (kind: TransactionRow["kind"], amount: string | number, date: string, status: TransactionRow["status"] = "paid", category_id: string | null = null) =>
  ({ kind, status, amount: amount as string, transaction_date: date, category_id });

describe("métricas financeiras em centavos exatos", () => {
  it("soma R$ 19,99 três vezes como R$ 59,97, sem o erro binário de float", () => {
    const rows = [
      tx("expense", "19.99", "2026-11-10", "paid", "c1"),
      tx("expense", "19.99", "2026-11-11", "paid", "c1"),
      tx("expense", "19.99", "2026-11-12", "paid", "c1"),
    ];
    // Em float, 19.99 + 19.99 + 19.99 = 59.96999999999999; em centavos é 5997 exatos.
    expect(monthTotals(rows, "2026-11")).toEqual({ income: 0, expense: 59.97, net: -59.97 });
  });

  it("agrupa por categoria com o mesmo total exato", () => {
    const rows = [
      tx("expense", "19.99", "2026-11-10", "paid", "c1"),
      tx("expense", "19.99", "2026-11-11", "paid", "c1"),
      tx("expense", "19.99", "2026-11-12", "paid", "c1"),
    ];
    const categories: CategoryRow[] = [
      { id: "c1", name: "Mercado", kind: "expense", color: null, icon: null },
    ];
    expect(expensesByCategory(rows, categories, "2026-11").map((item) => [item.id, item.amount])).toEqual([["c1", 59.97]]);
  });
});
