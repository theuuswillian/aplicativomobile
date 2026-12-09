import { describe, expect, it } from "vitest";
import { buildBriefing, type BriefingInput } from "../src/features/dashboard/briefing";

/** Intl.NumberFormat usa espaço não-quebrável após "R$"; normaliza para comparar. */
const text = (value: string) => value.replace(/\u00a0/g, " ");

const base: BriefingInput = {
  nextInvoice: null,
  worstBudget: null,
  monthNetCents: 0,
  monthIncomeCents: 0,
  monthExpenseCents: 0,
  monthLabel: "Dezembro",
  overtime: null,
  dueExpenseCents: 0,
  dueExpenseCount: 0,
  balanceCents: 0,
  accountCount: 0,
  nearestGoal: null,
};

describe("briefing do Pierre", () => {
  it("fatura com cobertura abaixo de 100% vira a manchete, com valores exatos", () => {
    const briefing = buildBriefing({
      ...base,
      nextInvoice: { brand: "Nubank", dueDate: "2026-12-15", remainingCents: 53258, coverage: 0.2887 },
      balanceCents: 7505,
    });
    expect(text(briefing.headline)).toBe("Fatura Nubank vence em 15/12 e só 29% está coberto");
    expect(text(briefing.proof)).toContain("R$ 153,76");
    expect(text(briefing.proof)).toContain("R$ 532,58");
    expect(text(briefing.proof)).toContain("R$ 378,82");
    expect(briefing.coveragePercent).toBe(29);
    expect(briefing.cta).toEqual({ label: "Pagar fatura", action: "pay-invoice" });
    expect(briefing.items[0].title).toContain("Fatura Nubank vence em 15/12");
    expect(briefing.tone).toBe("danger");
    expect(briefing.verdict).toBe(briefing.headline);
  });

  it("fatura 100% coberta não vira manchete de fatura", () => {
    const briefing = buildBriefing({
      ...base,
      nextInvoice: { brand: "Nubank", dueDate: "2026-12-15", remainingCents: 53258, coverage: 1 },
      monthIncomeCents: 100000,
      monthExpenseCents: 50000,
      monthNetCents: 50000,
    });
    expect(briefing.headline).not.toContain("Fatura");
    expect(briefing.headline).toContain("fecha no azul");
  });

  it("orçamento a partir de 80% do limite vira a manchete", () => {
    const briefing = buildBriefing({
      ...base,
      worstBudget: { category: "Mercado", spentCents: 85000, limitCents: 100000, ratio: 0.85 },
    });
    expect(text(briefing.headline)).toBe("Orçamento de Mercado está em 85% do limite");
    expect(text(briefing.proof)).toContain("R$ 850,00");
    expect(text(briefing.proof)).toContain("R$ 1.000,00");
    expect(briefing.cta).toEqual({ label: "Ver orçamentos", action: "open-budgets" });
  });

  it("orçamento estourado mostra quanto passou do limite", () => {
    const briefing = buildBriefing({
      ...base,
      worstBudget: { category: "Mercado", spentCents: 120000, limitCents: 100000, ratio: 1.2 },
    });
    expect(text(briefing.headline)).toBe("Orçamento de Mercado estourou em 20%");
    expect(text(briefing.proof)).toContain("R$ 200,00 acima do limite");
  });

  it("sem fatura nem orçamento no limite, a manchete é o resultado do mês", () => {
    const positive = buildBriefing({ ...base, monthIncomeCents: 820000, monthExpenseCents: 593000, monthNetCents: 227000 });
    expect(text(positive.headline)).toBe("Dezembro fecha no azul: R$ 2.270,00 de sobra");
    expect(positive.cta).toEqual({ label: "Ver relatório", action: "open-reports" });
    expect(positive.tone).toBe("positive");
    expect(positive.verdict).toBe("Dezembro fecha no azul.");

    const negative = buildBriefing({ ...base, monthIncomeCents: 100000, monthExpenseCents: 150000, monthNetCents: -50000 });
    expect(text(negative.headline)).toBe("Dezembro fecha no vermelho: faltam R$ 500,00");
    expect(negative.tone).toBe("danger");
    expect(negative.verdict).toBe("Dezembro fecha no vermelho.");
  });

  it("sem nenhum dado, a manchete é o saldo e pede a primeira conta", () => {
    const briefing = buildBriefing(base);
    expect(text(briefing.headline)).toBe("Seu saldo é R$ 0,00");
    expect(briefing.proof).toContain("Crie sua primeira conta");
    expect(briefing.cta).toEqual({ label: "Adicionar conta", action: "open-accounts" });
  });

  it("lista o que importa hoje: horas extras, a pagar e meta mais próxima", () => {
    const briefing = buildBriefing({
      ...base,
      monthIncomeCents: 100000,
      monthExpenseCents: 50000,
      monthNetCents: 50000,
      overtime: { pendingHours: 9, pendingCents: 27000, convertedCents: 9000 },
      dueExpenseCents: 120000,
      dueExpenseCount: 2,
      nearestGoal: { name: "Viagem", percent: 68 },
    });
    const titles = briefing.items.map((item) => item.title);
    expect(titles).toContain("9h extras para converter");
    expect(titles.map(text)).toContain("A pagar em Dezembro: R$ 1.200,00");
    expect(titles).toContain("Meta Viagem em 68%");
    const overtime = briefing.items.find((item) => item.title.includes("extras"));
    expect(text(overtime?.sub ?? "")).toContain("R$ 270,00");
    expect(text(overtime?.sub ?? "")).toContain("R$ 90,00 já convertidos");
  });

  it("orçamento a partir de 70% aparece como item, mesmo sem virar manchete", () => {
    const briefing = buildBriefing({
      ...base,
      monthIncomeCents: 100000,
      monthExpenseCents: 50000,
      monthNetCents: 50000,
      worstBudget: { category: "Mercado", spentCents: 75000, limitCents: 100000, ratio: 0.75 },
    });
    expect(briefing.headline).toContain("fecha no azul");
    const budget = briefing.items.find((item) => item.title.includes("Mercado"));
    expect(text(budget?.sub ?? "")).toContain("restam R$ 250,00");
  });
});
