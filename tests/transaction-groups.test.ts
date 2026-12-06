import { describe, expect, it } from "vitest";
import { dayLabel, dayNet, findInstallment, groupByDay, installmentLabel, matchesFilter, matchesSearch, matchesTransactionFilters, monthLabel, parseSearchAmount, shiftMonth, type TransactionFilters } from "../src/features/transactions/transaction-groups";
import type { TransactionRow } from "../src/types/app";

const row = (id: string, kind: TransactionRow["kind"], amount: string, date: string, status: TransactionRow["status"] = "paid", overrides: Partial<TransactionRow> = {}): TransactionRow => ({
  id, kind, status, amount, transaction_date: date, description: id, account_id: null, card_id: null,
  transfer_from_account_id: null, transfer_to_account_id: null, category_id: null, ...overrides,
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

describe("filtros combináveis da lista de lançamentos", () => {
  const filters = (overrides: Partial<TransactionFilters> = {}): TransactionFilters => ({
    kind: "all", status: "all", categoryId: null, accountId: null, month: null, ...overrides,
  });
  const items = [
    row("e1", "expense", "45.90", "2026-12-02", "paid", { description: "Mercado", category_id: "cat-mercado", account_id: "acc-1" }),
    row("e2", "expense", "120", "2026-11-15", "planned", { description: "Aluguel", category_id: "cat-casa", account_id: "acc-1" }),
    row("i1", "income", "6500", "2026-12-01", "paid", { description: "Salário", category_id: "cat-salario", account_id: "acc-2" }),
    row("t1", "transfer", "800", "2026-12-05", "paid", { description: "Reserva", transfer_from_account_id: "acc-1", transfer_to_account_id: "acc-2" }),
    row("x1", "expense", "99", "2026-12-03", "cancelled", { description: "Assinatura", category_id: "cat-mercado", account_id: "acc-2" }),
  ];

  it("combina tipo, situação, categoria, conta e mês", () => {
    expect(items.filter((item) => matchesTransactionFilters(item, filters({ kind: "expense", status: "paid", categoryId: "cat-mercado", accountId: "acc-1", month: "2026-12" })))).toEqual([items[0]]);
    expect(items.filter((item) => matchesTransactionFilters(item, filters({ month: "2026-11" })))).toEqual([items[1]]);
    expect(items.filter((item) => matchesTransactionFilters(item, filters({ kind: "expense", status: "cancelled" })))).toEqual([items[4]]);
  });

  it("conta vale para a conta do lançamento e para origem/destino da transferência", () => {
    expect(items.filter((item) => matchesTransactionFilters(item, filters({ accountId: "acc-2" }))).map((item) => item.id)).toEqual(["i1", "t1", "x1"]);
    expect(items.filter((item) => matchesTransactionFilters(item, filters({ kind: "transfer", accountId: "acc-1" })))).toEqual([items[3]]);
  });

  it("sem filtros, tudo passa", () => {
    expect(items.filter((item) => matchesTransactionFilters(item, filters()))).toHaveLength(5);
  });
});

describe("busca por descrição ou valor", () => {
  const items = [
    row("a", "expense", "45.90", "2026-12-02", "paid", { description: "Café da manhã" }),
    row("b", "expense", "1234.56", "2026-12-02", "paid", { description: "Mercado Semanal" }),
    row("c", "income", "6500", "2026-12-01", "paid", { description: "Salário" }),
  ];

  it("ignora acentos e maiúsculas na descrição", () => {
    expect(items.filter((item) => matchesSearch(item, "cafe"))).toEqual([items[0]]);
    expect(items.filter((item) => matchesSearch(item, "MERCADO"))).toEqual([items[1]]);
    expect(items.filter((item) => matchesSearch(item, "  salário  "))).toEqual([items[2]]);
  });

  it("acha pelo valor em formato brasileiro ou decimal", () => {
    expect(items.filter((item) => matchesSearch(item, "45,90"))).toEqual([items[0]]);
    expect(items.filter((item) => matchesSearch(item, "R$ 1.234,56"))).toEqual([items[1]]);
    expect(items.filter((item) => matchesSearch(item, "1234.56"))).toEqual([items[1]]);
    expect(items.filter((item) => matchesSearch(item, "6500"))).toEqual([items[2]]);
  });

  it("busca vazia passa tudo e texto sem correspondência não passa nada", () => {
    expect(items.filter((item) => matchesSearch(item, ""))).toHaveLength(3);
    expect(items.filter((item) => matchesSearch(item, "cinema"))).toHaveLength(0);
    expect(items.filter((item) => matchesSearch(item, "999,99"))).toHaveLength(0);
  });

  it("parseSearchAmount aceita formatos BR e rejeita texto", () => {
    expect(parseSearchAmount("R$ 1.234,56")).toBe(1234.56);
    expect(parseSearchAmount("45,90")).toBe(45.9);
    expect(parseSearchAmount("45.90")).toBe(45.9);
    expect(parseSearchAmount("1.234")).toBe(1234);
    expect(parseSearchAmount("50")).toBe(50);
    expect(parseSearchAmount("abc")).toBeNull();
    expect(parseSearchAmount("12,345")).toBeNull();
  });
});

describe("navegação de mês", () => {
  it("rotula o mês em português e desloca entre anos", () => {
    expect(monthLabel("2026-12")).toBe("dezembro de 2026");
    expect(monthLabel("2027-01")).toBe("janeiro de 2027");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2026-06", 0)).toBe("2026-06");
    expect(shiftMonth("invalido", 1)).toBe("");
  });
});

describe("selo de parcela", () => {
  const installments = [
    { transaction_id: "t", invoice_closing_date: "2026-02-10", installment_number: 1, installment_count: 12 },
    { transaction_id: "t", invoice_closing_date: "2026-03-10", installment_number: 2, installment_count: 12 },
    { transaction_id: "t", invoice_closing_date: "2026-04-10", installment_number: 3, installment_count: 12 },
    { transaction_id: "u", invoice_closing_date: "2026-02-10", installment_number: 1, installment_count: 1 },
  ];

  it("exibe a parcela cuja fatura fecha no mês em vista", () => {
    expect(installmentLabel(installments, "t", "2026-03", "2026-01")).toBe("2/12");
    expect(findInstallment(installments, "t", "2026-02", "2026-01")?.installment_number).toBe(1);
  });

  it("antes do primeiro fechamento exibe a primeira parcela", () => {
    expect(installmentLabel(installments, "t", "2026-01", "2026-01")).toBe("1/12");
  });

  it("sem mês, usa o mês da compra como referência", () => {
    expect(installmentLabel(installments, "t", null, "2026-01")).toBe("1/12");
  });

  it("não exibe selo para compra à vista nem sem parcelas", () => {
    expect(installmentLabel(installments, "u", "2026-02", "2026-01")).toBeNull();
    expect(installmentLabel(installments, "inexistente", "2026-02", "2026-01")).toBeNull();
  });
});
