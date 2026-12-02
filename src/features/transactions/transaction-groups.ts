import type { TransactionRow } from "../../types/app";

export type TransactionFilter = "all" | "expense" | "income" | "transfer" | "planned";

export const FILTERS: { id: TransactionFilter; label: string }[] = [
  { id: "all", label: "Todos" },
  { id: "expense", label: "Despesas" },
  { id: "income", label: "Receitas" },
  { id: "transfer", label: "Transferências" },
  { id: "planned", label: "Previstos" },
];

export const PAYMENT_LABEL: Record<NonNullable<TransactionRow["payment_method"]>, string> = { pix: "Pix", debit: "Débito", cash: "Dinheiro", credit: "Cartão de crédito" };
export const STATUS_LABEL: Record<TransactionRow["status"], string> = { paid: "Realizado", planned: "Previsto", cancelled: "Cancelado" };


export function matchesFilter(item: TransactionRow, filter: TransactionFilter): boolean {
  if (filter === "all") return true;
  if (filter === "planned") return item.status === "planned";
  return item.kind === filter;
}

/** Saldo do dia: receitas menos despesas (transferências e cancelados ficam de fora). */
export function dayNet(items: readonly TransactionRow[]): number {
  return items.reduce((total, item) => {
    if (item.status === "cancelled" || item.kind === "transfer") return total;
    const cents = Math.round(Number(item.amount) * 100);
    return total + (item.kind === "income" ? cents : -cents);
  }, 0) / 100;
}

function shiftIsoDate(iso: string, days: number): string {
  const date = new Date(`${iso}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** "Hoje", "Ontem" ou "seg., 1 de dez." (com o ano quando não é o ano corrente). */
export function dayLabel(iso: string, today: string): string {
  if (iso === today) return "Hoje";
  if (iso === shiftIsoDate(today, -1)) return "Ontem";
  if (iso === shiftIsoDate(today, 1)) return "Amanhã";
  const date = new Date(`${iso}T12:00:00Z`);
  const sameYear = iso.slice(0, 4) === today.slice(0, 4);
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) }).format(date);
}

export function groupByDay(items: readonly TransactionRow[]): { day: string; items: TransactionRow[] }[] {
  const groups: { day: string; items: TransactionRow[] }[] = [];
  for (const item of items) {
    const last = groups[groups.length - 1];
    if (last && last.day === item.transaction_date) last.items.push(item);
    else groups.push({ day: item.transaction_date, items: [item] });
  }
  return groups;
}
