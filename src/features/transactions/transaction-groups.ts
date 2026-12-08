import type { CardInvoiceInstallmentRow, TransactionRow } from "../../types/app";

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

/** Filtros combináveis da lista de lançamentos (mês em primeiro plano). */
export type TransactionKindFilter = "all" | "expense" | "income" | "transfer";
export type TransactionStatusFilter = "all" | TransactionRow["status"];

export type TransactionFilters = {
  kind: TransactionKindFilter;
  status: TransactionStatusFilter;
  /** null = todas as categorias. */
  categoryId: string | null;
  /** null = todas as contas; vale a conta do lançamento ou, na transferência, a origem ou o destino. */
  accountId: string | null;
  /** "AAAA-MM" ou null = todos os meses. */
  month: string | null;
};

export const DEFAULT_TRANSACTION_FILTERS: TransactionFilters = { kind: "all", status: "all", categoryId: null, accountId: null, month: null };

export function matchesTransactionFilters(item: TransactionRow, filters: TransactionFilters): boolean {
  if (filters.kind !== "all" && item.kind !== filters.kind) return false;
  if (filters.status !== "all" && item.status !== filters.status) return false;
  if (filters.categoryId !== null && item.category_id !== filters.categoryId) return false;
  if (filters.accountId !== null && item.account_id !== filters.accountId && item.transfer_from_account_id !== filters.accountId && item.transfer_to_account_id !== filters.accountId) return false;
  if (filters.month !== null && !item.transaction_date.startsWith(filters.month)) return false;
  return true;
}

/** Normaliza texto para busca: minúsculas, sem acentos, espaços colapsados. */
export function normalizeSearchText(value: string): string {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

/**
 * Extrai um valor em reais da busca ("R$ 1.234,56", "1234.56", "45,90", "50", "1.234");
 * null quando o texto não é um valor.
 */
export function parseSearchAmount(query: string): number | null {
  const cleaned = query.replace(/r\$\s*/gi, "").trim().replace(/\s/g, "");
  if (cleaned === "") return null;
  let normalized: string;
  if (/^\d{1,3}(\.\d{3})+$/.test(cleaned)) normalized = cleaned.replace(/\./g, "");
  else if (cleaned.includes(",")) {
    if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$/.test(cleaned) && !/^\d+(,\d{1,2})?$/.test(cleaned)) return null;
    normalized = cleaned.replace(/\./g, "").replace(",", ".");
  } else {
    if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
    normalized = cleaned;
  }
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

/**
 * Busca por descrição (sem acentos, sem diferenciar maiúsculas) ou por valor:
 * casa com o valor exato ou com o valor formatado ("45,90", "1.234,56").
 */
export function matchesSearch(item: TransactionRow, query: string): boolean {
  const term = normalizeSearchText(query);
  if (term === "") return true;
  if (normalizeSearchText(item.description).includes(term)) return true;
  const digits = query.replace(/r\$\s*/gi, "").replace(/[^\d.,]/g, "");
  if (digits === "") return false;
  const formatted = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(item.amount));
  if (formatted.includes(digits)) return true;
  const parsed = parseSearchAmount(query);
  return parsed !== null && Math.round(parsed * 100) === Math.round(Number(item.amount) * 100);
}

/** "dezembro de 2026" para "2026-12". */
export function monthLabel(monthKey: string): string {
  return new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${monthKey}-01T12:00:00Z`));
}

/** Valida um mês no formato "AAAA-MM". */
export function isMonthKey(value: string): boolean {
  const match = /^(\d{4})-(\d{2})$/.exec(value);
  return Boolean(match) && Number(match![2]) >= 1 && Number(match![2]) <= 12;
}

/** Desloca "AAAA-MM" em meses ("2026-12" + 1 = "2027-01"); devolve "" quando inválido. */
export function shiftMonth(monthKey: string, delta: number): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return "";
  const total = Number(match[1]) * 12 + (Number(match[2]) - 1) + delta;
  const year = Math.floor(total / 12);
  const month = total - year * 12 + 1;
  return `${year}-${String(month).padStart(2, "0")}`;
}

export type InstallmentRef = Pick<CardInvoiceInstallmentRow, "transaction_id" | "invoice_closing_date" | "installment_number" | "installment_count">;

function monthDiff(fromKey: string, toKey: string): number {
  return (Number(toKey.slice(0, 4)) - Number(fromKey.slice(0, 4))) * 12 + (Number(toKey.slice(5, 7)) - Number(fromKey.slice(5, 7)));
}

/**
 * Parcela da compra a exibir no mês em vista: a parcela cuja fatura fecha nesse mês;
 * quando o plano cobre o mês sem fechar fatura nele, a parcela correspondente pela ordem
 * (ex.: compra em jan. com fechamentos de fev. a jan.: em mar. exibe a 2/12).
 * Sem mês (todos os meses), usa o mês da compra como referência.
 */
export function findInstallment(installments: readonly InstallmentRef[], transactionId: string, monthKey: string | null, transactionMonthKey?: string): InstallmentRef | null {
  const rows = installments.filter((row) => row.transaction_id === transactionId).sort((a, b) => a.installment_number - b.installment_number);
  if (rows.length === 0) return null;
  const reference = monthKey ?? transactionMonthKey ?? rows[0].invoice_closing_date.slice(0, 7);
  const exact = rows.find((row) => row.invoice_closing_date.startsWith(reference));
  if (exact) return exact;
  const firstMonth = rows[0].invoice_closing_date.slice(0, 7);
  const lastMonth = rows[rows.length - 1].invoice_closing_date.slice(0, 7);
  if (firstMonth <= reference && reference <= lastMonth) {
    return rows[Math.min(monthDiff(firstMonth, reference), rows.length - 1)];
  }
  const byTransactionMonth = transactionMonthKey ? rows.find((row) => row.invoice_closing_date.startsWith(transactionMonthKey)) : undefined;
  return byTransactionMonth ?? rows[0];
}

/** Selo "2/12" da parcela em vista, ou null quando o lançamento não é parcelado. */
export function installmentLabel(installments: readonly InstallmentRef[], transactionId: string, monthKey: string | null, transactionMonthKey?: string): string | null {
  const row = findInstallment(installments, transactionId, monthKey, transactionMonthKey);
  if (!row || row.installment_count <= 1) return null;
  return `${row.installment_number}/${row.installment_count}`;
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
