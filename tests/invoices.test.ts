import { describe, expect, it } from "vitest";
import {
  calculateCardCommittedLimitCents,
  calculateCardCycle,
  calculateInvoice,
  invoiceDueDate,
  type LedgerEntry,
} from "../src/domain/finance";

// Regras de faturas de cartão em src/domain/finance.ts: a compra entra na fatura
// do primeiro fechamento em ou após a compra; o pagamento da fatura é o que
// debita a conta e libera o limite — a compra em si não debita nada.

function cardExpense(
  overrides: Partial<LedgerEntry> & { id: string },
): LedgerEntry {
  return {
    kind: "card_expense",
    amountCents: 10000,
    date: "2026-10-08",
    cardId: "c",
    ...overrides,
  };
}

describe("calculateCardCycle — fechamento e vencimento", () => {
  it("usa o fechamento do próprio dia quando a compra cai no dia de fechamento", () => {
    expect(calculateCardCycle("2026-11-10", 10, 20)).toEqual({
      closingDate: "2026-11-10",
      dueDate: "2026-11-20",
    });
  });

  it("empurra a compra para o fechamento do mês seguinte quando passa do dia", () => {
    expect(calculateCardCycle("2026-11-11", 10, 20)).toEqual({
      closingDate: "2026-12-10",
      dueDate: "2026-12-20",
    });
  });

  it("joga o vencimento para o mês seguinte quando o dia de vencimento é menor que o de fechamento", () => {
    expect(calculateCardCycle("2026-11-11", 10, 5)).toEqual({
      closingDate: "2026-12-10",
      dueDate: "2027-01-05",
    });
  });

  it("limita o dia de fechamento ao último dia do mês", () => {
    expect(calculateCardCycle("2026-02-10", 31, 10)).toEqual({
      closingDate: "2026-02-28",
      dueDate: "2026-03-10",
    });
    expect(calculateCardCycle("2026-02-10", 31, 5)).toEqual({
      closingDate: "2026-02-28",
      dueDate: "2026-03-05",
    });
  });

  it("rejeita dia de fechamento ou vencimento fora de 1 a 31", () => {
    expect(() => calculateCardCycle("2026-11-10", 0, 20)).toThrow(TypeError);
    expect(() => calculateCardCycle("2026-11-10", 10, 32)).toThrow(TypeError);
  });
});

describe("invoiceDueDate — vencimento da fatura fechada", () => {
  it("usa o mês do fechamento quando o vencimento é depois do fechamento", () => {
    expect(invoiceDueDate("2026-10-10", 10, 20)).toBe("2026-10-20");
  });

  it("joga o vencimento para o mês seguinte quando o dia de vencimento é menor que o de fechamento", () => {
    expect(invoiceDueDate("2026-10-10", 10, 5)).toBe("2026-11-05");
  });

  it("limita o dia de vencimento ao último dia do mês", () => {
    expect(invoiceDueDate("2026-02-10", 10, 31)).toBe("2026-02-28");
  });

  it("rejeita dia de fechamento ou vencimento fora de 1 a 31", () => {
    expect(() => invoiceDueDate("2026-10-10", 0, 20)).toThrow(TypeError);
    expect(() => invoiceDueDate("2026-10-10", 10, 32)).toThrow(TypeError);
  });
});

describe("calculateInvoice — total, pagamento e status da fatura", () => {
  const entries = [
    cardExpense({ id: "a", amountCents: 12000 }),
    cardExpense({ id: "b", amountCents: 8000, date: "2026-10-10" }),
    // Fecha em 2026-11-10, fora desta fatura.
    cardExpense({ id: "c", amountCents: 5000, date: "2026-10-11" }),
    // Outro cartão e lançamento cancelado não entram.
    cardExpense({ id: "d", amountCents: 9000, date: "2026-10-09", cardId: "outro" }),
    cardExpense({ id: "e", status: "cancelled", amountCents: 7000, date: "2026-10-09" }),
    // Previsto também não entra no total realizado.
    cardExpense({ id: "f", status: "planned", amountCents: 6000, date: "2026-10-09" }),
  ];

  it("soma só as compras realizadas do cartão no ciclo da fatura", () => {
    const invoice = calculateInvoice("c", 10, 20, entries, "2026-10-10", [], "2026-10-15");
    expect(invoice).toEqual({
      totalCents: 20000,
      paidCents: 0,
      remainingCents: 20000,
      status: "open",
    });
  });

  it("distingue parcial, quitada e vencida, e ignora pagamento futuro ou previsto", () => {
    expect(
      calculateInvoice("c", 10, 20, entries, "2026-10-10", [
        { amountCents: 5000, date: "2026-10-15" },
        { amountCents: 9000, date: "2026-10-18", status: "planned" },
        { amountCents: 6000, date: "2026-10-21" },
      ], "2026-10-19"),
    ).toEqual({ totalCents: 20000, paidCents: 5000, remainingCents: 15000, status: "partial" });

    expect(
      calculateInvoice("c", 10, 20, entries, "2026-10-10", [
        { amountCents: 20000, date: "2026-10-20" },
      ], "2026-10-20").status,
    ).toBe("paid");
    // Pagamento no próprio dia de referência já conta.
    expect(
      calculateInvoice("c", 10, 20, entries, "2026-10-10", [
        { amountCents: 20000, date: "2026-10-20" },
      ], "2026-10-20").paidCents,
    ).toBe(20000);

    // Vencimento 2026-11-05 (dia 5 < fechamento 10): sem pagamento e após o vencimento.
    expect(calculateInvoice("c", 10, 5, entries, "2026-10-10", [], "2026-11-06").status).toBe(
      "overdue",
    );
    // No dia do vencimento ainda não está vencida.
    expect(calculateInvoice("c", 10, 5, entries, "2026-10-10", [], "2026-11-05").status).toBe(
      "open",
    );
  });

  it("zera o restante quando o pagamento supera o total", () => {
    const invoice = calculateInvoice("c", 10, 20, entries, "2026-10-10", [
      { amountCents: 25000, date: "2026-10-15" },
    ], "2026-10-16");
    expect(invoice).toEqual({
      totalCents: 20000,
      paidCents: 25000,
      remainingCents: 0,
      status: "paid",
    });
  });

  it("rejeita dia de fechamento ou vencimento inválido", () => {
    expect(() => calculateInvoice("c", 0, 20, entries, "2026-10-10", [], "2026-10-15")).toThrow(
      TypeError,
    );
  });
});

describe("calculateCardCommittedLimitCents — limite comprometido", () => {
  const entries = [
    cardExpense({ id: "a", amountCents: 10000, date: "2026-10-05" }),
    cardExpense({ id: "b", amountCents: 5000, date: "2026-11-05" }),
    cardExpense({ id: "c", amountCents: 7000, date: "2026-09-05" }),
  ];

  it("soma o restante de cada fatura e libera o limite após o pagamento", () => {
    expect(
      calculateCardCommittedLimitCents("c", 10, 20, entries, new Map([
        ["2026-10-10", [{ amountCents: 10000, date: "2026-10-15" }]],
        ["2026-11-10", [{ amountCents: 2000, date: "2026-11-12" }]],
      ]), "2026-11-15"),
    ).toBe(10000);
  });

  it("não libera limite com pagamento futuro ou previsto", () => {
    const payments = new Map([
      ["2026-09-10", [{ amountCents: 7000, date: "2026-11-16" }]],
      ["2026-11-10", [{ amountCents: 2000, date: "2026-11-14", status: "planned" as const }]],
    ]);
    expect(
      calculateCardCommittedLimitCents("c", 10, 20, entries, payments, "2026-11-15"),
    ).toBe(22000);
  });

  it("ignora compras de outro cartão e zera o comprometido de fatura paga a maior", () => {
    expect(
      calculateCardCommittedLimitCents("outro", 10, 20, entries, new Map(), "2026-11-15"),
    ).toBe(0);
    expect(
      calculateCardCommittedLimitCents("c", 10, 20, entries, new Map([
        ["2026-09-10", [{ amountCents: 9000, date: "2026-09-12" }]],
        ["2026-10-10", [{ amountCents: 12000, date: "2026-10-12" }]],
        ["2026-11-10", [{ amountCents: 5000, date: "2026-11-12" }]],
      ]), "2026-11-15"),
    ).toBe(0);
  });
});
