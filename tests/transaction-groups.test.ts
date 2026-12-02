import { describe, expect, it } from "vitest";
import { dayLabel, dayNet, groupByDay, matchesFilter } from "../src/features/transactions/transaction-groups";
import type { TransactionRow } from "../src/types/app";

const row = (id: string, kind: TransactionRow["kind"], amount: string, date: string, status: TransactionRow["status"] = "paid"): TransactionRow => ({
  id, kind, status, amount, transaction_date: date, description: id, account_id: null, card_id: null,
  transfer_from_account_id: null, transfer_to_account_id: null, category_id: null,
});

describe("lista de lançamentos agrupada por dia", () => {
  it("agrupa dias consecutivos na ordem recebida (mais recente primeiro)", () => {
    const groups = groupByDay([row("a", "expense", "10", "2026-12-02"), row("b", "income", "5", "2026-12-02"), row("c", "expense", "1", "2026-11-30")]);
    expect(groups.map((group) => [group.day, group.items.map((item) => item.id)])).toEqual([["2026-12-02", ["a", "b"]], ["2026-11-30", ["c"]]]);
  });

  it("saldo do dia soma receitas e subtrai despesas, ignorando transferências e cancelados, sem erro de ponto flutuante", () => {
    expect(dayNet([row("a", "expense", "45.90", "d"), row("b", "expense", "18.40", "d")])).toBe(-64.3);
    expect(dayNet([row("a", "income", "6500", "d"), row("b", "expense", "312.75", "d"), row("t", "transfer", "800", "d"), row("x", "expense", "99", "d", "cancelled")])).toBe(6187.25);
    expect(dayNet([row("a", "expense", "0.1", "d"), row("b", "expense", "0.2", "d")])).toBe(-0.3);
  });

  it("rotula Hoje, Ontem e Amanhã e usa dia da semana nos demais, com ano só fora do ano corrente", () => {
    expect(dayLabel("2026-12-02", "2026-12-02")).toBe("Hoje");
    expect(dayLabel("2026-12-01", "2026-12-02")).toBe("Ontem");
    expect(dayLabel("2026-12-03", "2026-12-02")).toBe("Amanhã");
    expect(dayLabel("2026-11-29", "2026-12-02")).toMatch(/dom\.?,? 29 de nov/i);
    expect(dayLabel("2025-12-31", "2026-01-02")).toMatch(/2025/);
    expect(dayLabel("2026-02-28", "2026-03-01")).toBe("Ontem");
  });

  it("filtra por tipo e por previstos", () => {
    const items = [row("e", "expense", "1", "d"), row("i", "income", "1", "d"), row("t", "transfer", "1", "d"), row("p", "expense", "1", "d", "planned")];
    expect(items.filter((item) => matchesFilter(item, "all"))).toHaveLength(4);
    expect(items.filter((item) => matchesFilter(item, "expense")).map((item) => item.id)).toEqual(["e", "p"]);
    expect(items.filter((item) => matchesFilter(item, "income")).map((item) => item.id)).toEqual(["i"]);
    expect(items.filter((item) => matchesFilter(item, "transfer")).map((item) => item.id)).toEqual(["t"]);
    expect(items.filter((item) => matchesFilter(item, "planned")).map((item) => item.id)).toEqual(["p"]);
  });
});
