import { formatBRL } from "../../lib/money";
import { formatDateBR } from "../../lib/date";

export type BriefingTone = "danger" | "warning" | "positive" | "neutral";

export type BriefingItem = {
  tone: BriefingTone;
  title: string;
  sub: string;
};

export type BriefingInput = {
  /** Fatura não paga mais próxima do vencimento (null quando não há). */
  nextInvoice: { brand: string; dueDate: string; remainingCents: number; coverage: number } | null;
  /** Orçamento com maior uso no mês (null quando não há orçamentos). */
  worstBudget: { category: string; spentCents: number; limitCents: number; ratio: number } | null;
  monthNetCents: number;
  monthIncomeCents: number;
  monthExpenseCents: number;
  monthLabel: string;
  /** Horas extras pendentes de conversão (null quando não há registros). */
  overtime: { pendingHours: number; pendingCents: number; convertedCents: number } | null;
  /** Despesas previstas (não realizadas) no mês selecionado. */
  dueExpenseCents: number;
  dueExpenseCount: number;
  balanceCents: number;
  accountCount: number;
  /** Meta mais próxima de concluir (null quando não há metas). */
  nearestGoal: { name: string; percent: number } | null;
};

export type Briefing = {
  /** Manchete estilo Pierre: o número principal primeiro. */
  headline: string;
  /** Resumo de 1 linha com valores exatos, % e prazo. */
  proof: string;
  /** % de cobertura da fatura (null quando a manchete não é de fatura). */
  coveragePercent: number | null;
  /** Ação principal da manchete. */
  cta: { label: string; action: "pay-invoice" | "open-budgets" | "open-reports" | "open-accounts" };
  items: BriefingItem[];
  /** Tom do veredito (define a cor do cartão na inicial compacta). */
  tone: BriefingTone;
  /** Veredito de uma linha, sem valores repetidos na inicial (ex.: "Dezembro de 2026 fecha no vermelho."). */
  verdict: string;
};

const money = (cents: number) => formatBRL(cents / 100);
const shortDate = (iso: string) => formatDateBR(iso).slice(0, 5);

/**
 * Manchete do dia, no estilo do briefing do Pierre: um número principal,
 * valores exatos, % e prazo — tudo calculado com dados reais, nada fixo.
 * Ordem: (1) fatura com cobertura < 100%; (2) orçamento perto do limite;
 * (3) resultado do mês; (4) saldo.
 */
export function buildBriefing(input: BriefingInput): Briefing {
  const { nextInvoice, worstBudget } = input;
  const items: BriefingItem[] = [];

  if (nextInvoice) {
    const coveredCents = Math.max(0, Math.min(nextInvoice.remainingCents, Math.round(nextInvoice.remainingCents * nextInvoice.coverage)));
    items.push({
      tone: nextInvoice.coverage < 1 ? "danger" : "positive",
      title: `Fatura ${nextInvoice.brand} vence em ${shortDate(nextInvoice.dueDate)}`,
      sub: `${money(nextInvoice.remainingCents)} restantes · ${Math.round(nextInvoice.coverage * 100)}% cobertos pelo saldo${nextInvoice.coverage < 1 ? ` · faltam ${money(nextInvoice.remainingCents - coveredCents)}` : ""}`,
    });
  }
  if (worstBudget && worstBudget.ratio >= 0.7) {
    items.push({
      tone: worstBudget.ratio > 1 ? "danger" : "warning",
      title: `Orçamento de ${worstBudget.category} em ${Math.round(worstBudget.ratio * 100)}%`,
      sub: `${money(worstBudget.spentCents)} de ${money(worstBudget.limitCents)} em ${input.monthLabel}${worstBudget.ratio > 1 ? ` · ${money(worstBudget.spentCents - worstBudget.limitCents)} acima do limite` : ` · restam ${money(worstBudget.limitCents - worstBudget.spentCents)}`}`,
    });
  }
  if (input.overtime && input.overtime.pendingHours > 0) {
    items.push({
      tone: "positive",
      title: `${input.overtime.pendingHours}h extras para converter`,
      sub: `${money(input.overtime.pendingCents)} previstos${input.overtime.convertedCents > 0 ? ` · ${money(input.overtime.convertedCents)} já convertidos` : ""}`,
    });
  }
  if (input.dueExpenseCount > 0) {
    items.push({
      tone: "neutral",
      title: `A pagar em ${input.monthLabel}: ${money(input.dueExpenseCents)}`,
      sub: `${input.dueExpenseCount} ${input.dueExpenseCount === 1 ? "despesa prevista" : "despesas previstas"}`,
    });
  }
  if (input.nearestGoal) {
    items.push({
      tone: "positive",
      title: `Meta ${input.nearestGoal.name} em ${input.nearestGoal.percent}%`,
      sub: "A mais próxima de concluir",
    });
  }

  // (1) Fatura com cobertura < 100%.
  if (nextInvoice && nextInvoice.coverage < 1) {
    const coveredCents = Math.max(0, Math.round(nextInvoice.remainingCents * nextInvoice.coverage));
    const missingCents = nextInvoice.remainingCents - coveredCents;
    const headline = `Fatura ${nextInvoice.brand} vence em ${shortDate(nextInvoice.dueDate)} e só ${Math.round(nextInvoice.coverage * 100)}% está coberto`;
    return {
      headline,
      proof: `Saldo livre de ${money(input.balanceCents)} cobre ${money(coveredCents)} da fatura de ${money(nextInvoice.remainingCents)}; faltam ${money(missingCents)} até ${formatDateBR(nextInvoice.dueDate)}.`,
      coveragePercent: Math.round(nextInvoice.coverage * 100),
      cta: { label: "Pagar fatura", action: "pay-invoice" },
      items,
      tone: "danger",
      verdict: headline,
    };
  }

  // (2) Orçamento perto de estourar (>= 80% do limite).
  if (worstBudget && worstBudget.ratio >= 0.8) {
    const over = worstBudget.ratio > 1;
    const headline = over
      ? `Orçamento de ${worstBudget.category} estourou em ${Math.round((worstBudget.ratio - 1) * 100)}%`
      : `Orçamento de ${worstBudget.category} está em ${Math.round(worstBudget.ratio * 100)}% do limite`;
    return {
      headline,
      proof: over
        ? `Você gastou ${money(worstBudget.spentCents)} de ${money(worstBudget.limitCents)} em ${input.monthLabel} — ${money(worstBudget.spentCents - worstBudget.limitCents)} acima do limite.`
        : `Você gastou ${money(worstBudget.spentCents)} de ${money(worstBudget.limitCents)} em ${input.monthLabel}; restam ${money(worstBudget.limitCents - worstBudget.spentCents)}.`,
      coveragePercent: null,
      cta: { label: "Ver orçamentos", action: "open-budgets" },
      items,
      tone: over ? "danger" : "warning",
      verdict: headline,
    };
  }

  // (3) Resultado do mês.
  if (input.monthIncomeCents > 0 || input.monthExpenseCents > 0) {
    const net = input.monthNetCents;
    return {
      headline: net >= 0
        ? `${input.monthLabel} fecha no azul: ${money(net)} de sobra`
        : `${input.monthLabel} fecha no vermelho: faltam ${money(-net)}`,
      proof: `Receitas de ${money(input.monthIncomeCents)} e despesas de ${money(input.monthExpenseCents)} em ${input.monthLabel}.`,
      coveragePercent: null,
      cta: { label: "Ver relatório", action: "open-reports" },
      items,
      tone: net >= 0 ? "positive" : "danger",
      verdict: `${input.monthLabel} fecha no ${net >= 0 ? "azul" : "vermelho"}.`,
    };
  }

  // (4) Saldo.
  return {
    headline: `Seu saldo é ${money(input.balanceCents)}`,
    proof: input.accountCount > 0
      ? `${input.accountCount} ${input.accountCount === 1 ? "conta" : "contas"} · registre seu primeiro lançamento para ver o briefing do mês.`
      : "Crie sua primeira conta para começar a acompanhar seu dinheiro.",
    coveragePercent: null,
    cta: { label: "Adicionar conta", action: "open-accounts" },
    items,
    tone: "neutral",
    verdict: `Nenhuma movimentação em ${input.monthLabel}.`,
  };
}
