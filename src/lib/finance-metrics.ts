// Métricas de leitura usadas pelo painel, por Gastos e por Relatórios.
// Funções puras: consideram apenas lançamentos realizados ("paid"), como as telas já faziam.
// Os valores são somados em centavos inteiros (BigInt) e só convertidos para reais na
// saída, para que os totais não divirjam dos saldos por erro binário de float.
// A API pública não muda: os valores devolvidos continuam em reais (number).
import type { CategoryRow, TransactionRow } from "../types/app";
import { decimalToCents } from "./money";

type MetricTransaction = Pick<TransactionRow, "kind" | "status" | "amount" | "transaction_date" | "category_id">;

export type MonthTotals = { income: number; expense: number; net: number };
export type MonthlyFlowPoint = { key: string; label: string; income: number; expense: number };
export type CategorySpend = { id: string; name: string; icon: string | null; amount: number };

/** Chave AAAA-MM de uma data ISO (AAAA-MM-DD). */
export function monthKeyOf(isoDate: string): string {
  return isoDate.slice(0, 7);
}

/** Chave AAAA-MM do mês anterior ao informado. */
export function previousMonthKey(monthKey: string): string {
  const [year, month] = monthKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 2, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Chave AAAA-MM do mês seguinte ao informado. */
export function nextMonthKey(monthKey: string): string {
  const [year, month] = monthKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Rótulo do mês em pt-BR com inicial maiúscula ("Novembro de 2026"). */
export function monthLabel(monthKey: string): string {
  const [year, month] = monthKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, 1, 12));
  const label = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }).format(date);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** Receitas, despesas e resultado realizados no mês. Transferências não entram. */
export function monthTotals(transactions: readonly MetricTransaction[], monthKey: string): MonthTotals {
  let incomeCents = 0n;
  let expenseCents = 0n;
  for (const item of transactions) {
    if (item.status !== "paid" || !item.transaction_date.startsWith(monthKey)) continue;
    const cents = decimalToCents(item.amount);
    if (item.kind === "income") incomeCents += cents;
    else if (item.kind === "expense") expenseCents += cents;
  }
  return {
    income: Number(incomeCents) / 100,
    expense: Number(expenseCents) / 100,
    net: Number(incomeCents - expenseCents) / 100,
  };
}

export type MonthlyExpenseAverage = {
  /** Média mensal (centavos) das despesas realizadas nos meses completos anteriores. */
  averageCents: number;
  /** Quantos meses completos entraram na média. */
  monthsUsed: number;
  /** Despesas realizadas no mês de referência (centavos). */
  currentMonthCents: number;
};

/**
 * Média mensal de despesas realizadas nos meses completos anteriores ao mês de
 * referência (padrão: 3 meses). Meses sem movimento contam como zero na média.
 * Serve de base para comparar com a renda passiva projetada.
 */
export function averageMonthlyExpense(transactions: readonly MetricTransaction[], referenceMonthKey: string, months = 3): MonthlyExpenseAverage {
  const keys: string[] = [];
  let key = referenceMonthKey;
  for (let index = 0; index < months; index += 1) {
    key = previousMonthKey(key);
    keys.push(key);
  }
  let totalCents = 0n;
  let currentMonthCents = 0n;
  for (const item of transactions) {
    if (item.status !== "paid" || item.kind !== "expense") continue;
    const cents = decimalToCents(item.amount);
    if (item.transaction_date.startsWith(referenceMonthKey)) currentMonthCents += cents;
    else if (keys.includes(item.transaction_date.slice(0, 7))) totalCents += cents;
  }
  return {
    averageCents: months > 0 ? Number(totalCents / BigInt(months)) : 0,
    monthsUsed: months,
    currentMonthCents: Number(currentMonthCents),
  };
}

/**
 * Despesas médias mensais por categoria, nos meses completos anteriores ao mês
 * de referência (padrão: 3 meses), da maior para a menor. Meses sem movimento
 * contam como zero na média da categoria.
 */
export function averageExpensesByCategory(transactions: readonly MetricTransaction[], categories: readonly CategoryRow[], referenceMonthKey: string, months = 3): CategorySpend[] {
  const keys: string[] = [];
  let key = referenceMonthKey;
  for (let index = 0; index < months; index += 1) {
    key = previousMonthKey(key);
    keys.push(key);
  }
  const totals = new Map<string, bigint>();
  for (const item of transactions) {
    if (item.status !== "paid" || item.kind !== "expense" || !item.category_id) continue;
    if (!keys.includes(item.transaction_date.slice(0, 7))) continue;
    totals.set(item.category_id, (totals.get(item.category_id) ?? 0n) + decimalToCents(item.amount));
  }
  const divisor = BigInt(Math.max(1, months));
  return categories
    .filter((category) => category.kind === "expense" && (totals.get(category.id) ?? 0n) > 0n)
    .map((category) => ({
      id: category.id,
      name: category.name,
      icon: category.icon,
      amount: Number((totals.get(category.id) ?? 0n) / divisor) / 100,
    }))
    .sort((a, b) => b.amount - a.amount);
}

/** Série mensal de receitas e despesas realizadas, terminando no mês da data de referência. */
export function monthlyFlow(transactions: readonly MetricTransaction[], referenceDate: string, months = 6): MonthlyFlowPoint[] {
  const reference = new Date(referenceDate + "T12:00:00Z");
  return Array.from({ length: months }, (_, index) => {
    const date = new Date(Date.UTC(reference.getUTCFullYear(), reference.getUTCMonth() - (months - 1 - index), 1, 12));
    const key = String(date.getUTCFullYear()) + "-" + String(date.getUTCMonth() + 1).padStart(2, "0");
    const totals = monthTotals(transactions, key);
    return {
      key,
      label: new Intl.DateTimeFormat("pt-BR", { month: "short", timeZone: "UTC" }).format(date).replace(".", ""),
      income: totals.income,
      expense: totals.expense,
    };
  });
}

/** Receitas ou despesas realizadas no mês agrupadas por categoria, da maior para a menor. */
function spendByCategory(transactions: readonly MetricTransaction[], categories: readonly CategoryRow[], monthKey: string, kind: "income" | "expense"): CategorySpend[] {
  const monthRows = transactions.filter((item) => item.kind === kind && item.status === "paid" && item.transaction_date.startsWith(monthKey));
  return categories
    .filter((category) => category.kind === kind)
    .map((category) => {
      const amountCents = monthRows
        .filter((item) => item.category_id === category.id)
        .reduce((sum, item) => sum + decimalToCents(item.amount), 0n);
      return { id: category.id, name: category.name, icon: category.icon, amountCents };
    })
    .filter((item) => item.amountCents > 0n)
    .sort((a, b) => (a.amountCents < b.amountCents ? 1 : a.amountCents > b.amountCents ? -1 : 0))
    .map((item) => ({ id: item.id, name: item.name, icon: item.icon, amount: Number(item.amountCents) / 100 }));
}

/** Despesas realizadas no mês agrupadas por categoria, da maior para a menor. */
export function expensesByCategory(transactions: readonly MetricTransaction[], categories: readonly CategoryRow[], monthKey: string): CategorySpend[] {
  return spendByCategory(transactions, categories, monthKey, "expense");
}

export type PlannedMonthTotals = { income: number; expense: number; incomeCount: number; expenseCount: number };

/** Receitas e despesas previstas (status "planned") no mês. Transferências e cancelados não entram. */
export function plannedMonthTotals(transactions: readonly MetricTransaction[], monthKey: string): PlannedMonthTotals {
  let incomeCents = 0n;
  let expenseCents = 0n;
  let incomeCount = 0;
  let expenseCount = 0;
  for (const item of transactions) {
    if (item.status !== "planned" || !item.transaction_date.startsWith(monthKey)) continue;
    const cents = decimalToCents(item.amount);
    if (item.kind === "income") { incomeCents += cents; incomeCount += 1; }
    else if (item.kind === "expense") { expenseCents += cents; expenseCount += 1; }
  }
  return {
    income: Number(incomeCents) / 100,
    expense: Number(expenseCents) / 100,
    incomeCount,
    expenseCount,
  };
}

/** Receitas realizadas no mês agrupadas por categoria, da maior para a menor. */
export function incomeByCategory(transactions: readonly MetricTransaction[], categories: readonly CategoryRow[], monthKey: string): CategorySpend[] {
  return spendByCategory(transactions, categories, monthKey, "income");
}

export type CategoryComparison = { id: string; name: string; icon: string | null; current: number; previous: number; delta: number; percent: number | null };

/**
 * Receitas ou despesas por categoria no mês comparadas com o mês anterior.
 * Inclui categorias que só tiveram movimento no mês anterior (atual zerado),
 * para o relatório mostrar o que sumiu; ordena pelo valor atual e, no empate,
 * pelo anterior. `percent` é null sem base positiva (categoria nova no mês).
 */
export function categoryComparison(transactions: readonly MetricTransaction[], categories: readonly CategoryRow[], monthKey: string, kind: "income" | "expense"): CategoryComparison[] {
  const current = spendByCategory(transactions, categories, monthKey, kind);
  const previous = spendByCategory(transactions, categories, previousMonthKey(monthKey), kind);
  const byId = new Map([...current, ...previous].map((item) => [item.id, item]));
  const currentById = new Map(current.map((item) => [item.id, item.amount]));
  const previousById = new Map(previous.map((item) => [item.id, item.amount]));
  return [...byId.keys()]
    .map((id) => {
      const row = byId.get(id)!;
      const currentAmount = currentById.get(id) ?? 0;
      const previousAmount = previousById.get(id) ?? 0;
      return {
        id,
        name: row.name,
        icon: row.icon,
        current: currentAmount,
        previous: previousAmount,
        delta: currentAmount - previousAmount,
        percent: percentChange(currentAmount, previousAmount),
      };
    })
    .sort((a, b) => b.current - a.current || b.previous - a.previous);
}

/** Variação percentual; null quando não há base de comparação positiva. */
export function percentChange(current: number, previous: number): number | null {
  if (!Number.isFinite(current) || !Number.isFinite(previous) || previous <= 0) return null;
  return ((current - previous) / previous) * 100;
}

/** Mínimo de meses com movimento para que uma minilinha de tendência diga algo útil. */
export const MIN_TREND_MONTHS = 3;

/**
 * Série para minilinha de tendência, ou null quando há pouca história.
 * Só desenha com pelo menos `minMonths` meses com valor diferente de zero (em `activity`,
 * que por padrão é a própria série) e descarta os meses vazios do início, para a linha
 * não "despencar" ou "saltar" a partir de zeros que só significam ausência de dados.
 */
export function trendSeries(values: readonly number[], activity: readonly number[] = values, minMonths = MIN_TREND_MONTHS): number[] | null {
  const active = activity.map((value) => Number.isFinite(value) && value !== 0);
  if (active.filter(Boolean).length < minMonths) return null;
  const first = active.indexOf(true);
  const series = values.slice(first).map((value) => (Number.isFinite(value) ? value : 0));
  return series.length >= minMonths ? series : null;
}
