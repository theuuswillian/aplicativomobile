/** Cartões de orçamento por categoria (variante 3): estourados primeiro, ritmo por dia. */

export type BudgetCardInput = {
  id: string;
  name: string;
  spentCents: bigint;
  limitCents: bigint;
};

export type BudgetCardData = BudgetCardInput & {
  percent: number;
  exceeded: boolean;
  remainingCents: bigint;
};

/** Percentual usado (0 quando não há limite). */
export function budgetPercent(spentCents: bigint, limitCents: bigint): number {
  if (limitCents <= 0n) return 0;
  return Number((spentCents * 100n) / limitCents);
}

/** Enriquece e ordena: estourados primeiro, depois maior percentual, depois nome. */
export function sortBudgetCards(cards: readonly BudgetCardInput[]): BudgetCardData[] {
  return cards
    .map((card) => ({
      ...card,
      percent: budgetPercent(card.spentCents, card.limitCents),
      exceeded: card.limitCents > 0n && card.spentCents > card.limitCents,
      remainingCents: card.limitCents - card.spentCents,
    }))
    .sort((a, b) => Number(b.exceeded) - Number(a.exceeded) || b.percent - a.percent || a.name.localeCompare(b.name, "pt-BR"));
}

/** Totais do mês: limites, gasto e restante (em centavos). */
export function summarizeBudgets(cards: readonly BudgetCardInput[]): { limitCents: bigint; spentCents: bigint; remainingCents: bigint } {
  const limitCents = cards.reduce((sum, card) => sum + card.limitCents, 0n);
  const spentCents = cards.reduce((sum, card) => sum + card.spentCents, 0n);
  return { limitCents, spentCents, remainingCents: limitCents - spentCents };
}

/** Dias que restam no mês do orçamento a partir de hoje (0 se o mês já passou, mês cheio se ainda não começou). */
export function budgetDaysLeft(year: number, month: number, today: string): number {
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new TypeError("Ano ou mês inválido.");
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(today);
  if (!match) throw new TypeError("Data inválida.");
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const todayYear = Number(match[1]);
  const todayMonth = Number(match[2]);
  const todayDay = Number(match[3]);
  if (todayYear > year || (todayYear === year && todayMonth > month)) return 0;
  if (todayYear < year || (todayYear === year && todayMonth < month)) return daysInMonth;
  return Math.max(0, daysInMonth - todayDay);
}
