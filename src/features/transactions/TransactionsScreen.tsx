import { useMemo, useState, type ReactNode } from "react";
import { ChartPie, ChevronLeft, ChevronRight, FileText, Pencil, Plus, ReceiptText, Search, SearchX, Trash2, X } from "lucide-react";
import type { AccountRow, CardInvoiceInstallmentRow, CardRow, CategoryRow, TransactionRow } from "../../types/app";
import { formatDateBR } from "../../lib/date";
import { formatBRL } from "../../lib/money";
import { flowCents } from "../../lib/money-parts";
import { expensesByCategory, monthTotals } from "../../lib/finance-metrics";
import { TransactionGlyph } from "../../components/transactions/TransactionGlyph";
import { DonutChart } from "../../components/charts/DonutChart";
import { CHART_PALETTE } from "../../components/charts/palette";
import { ActionsMenu, Badge, Button, EmptyState, IconButton, ListSkeleton, Money, SectionHeader, Skeleton, type ActionsMenuItem } from "../../components/ui";
import { cn } from "../../lib/utils";
import { PAYMENT_LABEL, STATUS_LABEL, dayLabel, dayNet, findInstallment, groupByDay, installmentLabel, matchesSearch, matchesTransactionFilters, monthLabel, shiftMonth, type TransactionFilters, type TransactionKindFilter, type TransactionStatusFilter } from "./transaction-groups";


const brl = (value: number, compact = false) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", ...(compact ? { notation: "compact" as const, maximumFractionDigits: 1 } : {}) }).format(value);

type SummaryProps = {
  hidden: boolean;
  loading: boolean;
  /** Mantidos na assinatura para compatibilidade com o chamador; não são mais exibidos no resumo. */
  accountsCount: number;
  cardsCount: number;
  /** "AAAA-MM" do mês em vista, ou "" para todos os meses. */
  monthKey: string;
  transactions: readonly TransactionRow[];
  categories: readonly CategoryRow[];
  /** Abre o formulário de novo lançamento (ação do estado vazio); sem ele, o vazio fica sem ação. */
  onNew?: () => void;
};

/** Resumo da área de gastos: receitas, despesas e saldo do mês e gastos por categoria. */
export function TransactionsSummary({ hidden, loading, monthKey, transactions, categories, onNew }: SummaryProps) {
  const allMonths = monthKey === "";
  const totals = monthTotals(transactions, monthKey);
  const rows = expensesByCategory(transactions, categories, monthKey);
  const total = rows.reduce((sum, item) => sum + item.amount, 0);
  const stat = "@container grid min-w-0 content-start gap-0.5 rounded-card border border-border-soft bg-card shadow-surface p-4";
  const statLabel = "text-caption font-medium text-muted-foreground";
  const statValue = "text-[clamp(24px,11cqi,30px)] leading-tight font-semibold tracking-tight whitespace-nowrap tabular-nums text-foreground";
  return <>
    <div className="area-summary grid grid-cols-2 gap-3 md:grid-cols-3" hidden={hidden} aria-label="Resumo da área de gastos" aria-busy={loading || undefined}>
      <article className={stat}><span className={statLabel}>{allMonths ? "Receitas realizadas (todos os meses)" : "Receitas realizadas no mês"}</span>{loading ? <Skeleton width="60%" height={24} /> : <strong className={statValue}><Money value={totals.income} tone="positive" variant="figure" /></strong>}<small className={statLabel}>com base nos lançamentos carregados</small></article>
      <article className={stat}><span className={statLabel}>{allMonths ? "Despesas realizadas (todos os meses)" : "Despesas realizadas no mês"}</span>{loading ? <Skeleton width="60%" height={24} /> : <strong className={statValue}><Money value={totals.expense} tone="negative" variant="figure" /></strong>}<small className={statLabel}>com base nos lançamentos carregados</small></article>
      <article className={cn(stat, "col-span-2 md:col-span-1")}><span className={statLabel}>{allMonths ? "Saldo (todos os meses)" : "Saldo do mês"}</span>{loading ? <Skeleton width="60%" height={24} /> : <strong className={statValue}><Money value={totals.net} tone="auto" variant="figure" /></strong>}<small className={statLabel}>com base nos lançamentos carregados</small></article>
    </div>
    <section className="expense-overview grid min-w-0 gap-4 rounded-card border border-border-soft bg-card shadow-surface p-4 lg:p-6" hidden={hidden} aria-labelledby="expense-overview-title">
      <SectionHeader title="Gastos por categoria" titleId="expense-overview-title" caption={allMonths ? "Despesas realizadas em todos os meses" : "Despesas realizadas no mês"} />
      {loading ? <div className="flex items-center gap-5" aria-hidden="true"><Skeleton width={120} height={120} radius={999} /><ListSkeleton rows={3} className="flex-1" /></div>
        : total > 0 ? <div className="expense-chart-row grid grid-cols-1 items-center justify-items-center gap-5 sm:grid-cols-[auto_minmax(0,1fr)] sm:justify-items-stretch">
          <DonutChart label={"Total de gastos " + brl(total)} centerValue={brl(total, true)} centerCaption="Total" segments={rows.map((item, index) => ({ key: item.id, value: item.amount, color: CHART_PALETTE[index % CHART_PALETTE.length] }))} />
          <ul className="expense-legend m-0 grid w-full max-w-md list-none gap-0 p-0">{rows.map((item, index) => <li key={item.id} className="flex min-h-9 min-w-0 items-center gap-2.5 border-t border-border py-2 text-[13px] first:border-t-0">
            <i className="size-2.5 shrink-0 rounded-full" style={{ background: CHART_PALETTE[index % CHART_PALETTE.length] }} aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate text-muted-foreground">{item.name}</span>
            <Money value={item.amount} variant="inline" className="shrink-0 text-muted-foreground" />
            <strong className="w-10 shrink-0 text-right font-semibold text-foreground tabular-nums">{Math.round(item.amount / total * 100)}%</strong>
          </li>)}</ul>
        </div>
        : <EmptyState icon={ChartPie} compact title="Nenhuma despesa realizada" action={onNew ? <Button variant="primary" icon={Plus} onClick={onNew}>Registrar o primeiro</Button> : undefined}>As categorias aparecerão aqui quando houver despesas realizadas neste mês.</EmptyState>}
    </section>
  </>;
}

type ListProps = {
  hidden: boolean;
  loading: boolean;
  today: string;
  transactions: readonly TransactionRow[];
  categories: readonly CategoryRow[];
  accounts: readonly AccountRow[];
  cards: readonly CardRow[];
  cardInstallments: readonly CardInvoiceInstallmentRow[];
  /** Mês em vista ("AAAA-MM") ou null para todos os meses; o estado vive no App para o resumo acompanhar a lista. */
  month: string | null;
  onMonthChange: (month: string | null) => void;
  receiptTransactionIds: ReadonlySet<string>;
  busy: boolean;
  limit: number;
  onShowMore: () => void;
  expandedId: string | null;
  onToggleExpanded: (id: string | null) => void;
  editingId: string | null;
  renderEditForm: (item: TransactionRow) => ReactNode;
  onNew: () => void;
  onEdit: (item: TransactionRow) => void;
  onDelete: (item: TransactionRow) => void;
  onOpenReceipt: (id: string) => void;
};

const selectClass = "h-10 min-w-0 cursor-pointer rounded-control border border-border bg-elevated px-2.5 text-[13px] text-foreground";

/** Lista de lançamentos com o mês em primeiro plano: navegação de mês, busca por descrição ou valor, filtros combináveis e selo de parcela. */
export function TransactionsList({ hidden, loading, today, transactions, categories, accounts, cards, cardInstallments, month, onMonthChange, receiptTransactionIds, busy, limit, onShowMore, expandedId, onToggleExpanded, editingId, renderEditForm, onNew, onEdit, onDelete, onOpenReceipt }: ListProps) {
  const currentMonth = today.slice(0, 7);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<TransactionKindFilter>("all");
  const [status, setStatus] = useState<TransactionStatusFilter>("all");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const filters: TransactionFilters = useMemo(() => ({ kind, status, categoryId, accountId, month }), [kind, status, categoryId, accountId, month]);
  const hasActiveFilters = query.trim() !== "" || kind !== "all" || status !== "all" || categoryId !== null || accountId !== null || month !== currentMonth;
  const filtered = useMemo(() => transactions.filter((item) => matchesTransactionFilters(item, filters) && matchesSearch(item, query)), [transactions, filters, query]);
  const visible = filtered.slice(0, limit);
  const groups = groupByDay(visible);
  const accountName = (id: string | null) => accounts.find((account) => account.id === id)?.name;
  const cardName = (id: string | null) => cards.find((card) => card.id === id)?.name;
  const visibleCategories = kind === "income" || kind === "expense" ? categories.filter((category) => category.kind === kind) : categories;
  const categoryOptions = categoryId !== null && !visibleCategories.some((category) => category.id === categoryId)
    ? [...visibleCategories, ...categories.filter((category) => category.id === categoryId)]
    : visibleCategories;
  const clearFilters = () => { setQuery(""); setKind("all"); setStatus("all"); setCategoryId(null); setAccountId(null); onMonthChange(currentMonth); };

  return <section className="subpanel transactions-section grid min-w-0 content-start gap-4 rounded-card border border-border-soft bg-card shadow-surface p-4 lg:p-6" id="gastos-lancamentos" hidden={hidden} aria-labelledby="transactions-title" aria-busy={loading || undefined}>
    <SectionHeader className="transactions-heading" title="Lançamentos" titleId="transactions-title"
      caption={loading ? "Carregando…" : `${Math.min(limit, filtered.length)} de ${filtered.length}`}
      action={<Button variant="primary" icon={Plus} className="min-h-11 lg:min-h-10" onClick={onNew}>Novo lançamento</Button>} />

    <div className="transaction-month-nav flex flex-wrap items-center gap-2" role="group" aria-label="Mês em exibição">
      <IconButton icon={ChevronLeft} label="Mês anterior" disabled={month === null} onClick={() => { if (month !== null) onMonthChange(shiftMonth(month, -1)); }} />
      <strong className="min-w-0 flex-1 text-center text-body font-semibold text-foreground first-letter:uppercase tabular-nums" aria-live="polite">{month === null ? "Todos os meses" : monthLabel(month)}</strong>
      <IconButton icon={ChevronRight} label="Próximo mês" disabled={month === null} onClick={() => { if (month !== null) onMonthChange(shiftMonth(month, 1)); }} />
      {month !== null && month !== currentMonth && <Button variant="quiet" className="min-h-10" onClick={() => onMonthChange(currentMonth)}>Mês atual</Button>}
      <Button variant={month === null ? "primary" : "quiet"} className="min-h-10" aria-pressed={month === null} onClick={() => onMonthChange(month === null ? currentMonth : null)}>{month === null ? "Ver por mês" : "Todos os meses"}</Button>
    </div>

    <div className="transaction-search grid gap-2">
      <label className="flex min-h-11 items-center gap-2 rounded-control border border-border bg-elevated px-3 focus-within:border-ring">
        <Search size={18} strokeWidth={1.75} className="shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="sr-only">Buscar lançamentos por descrição ou valor</span>
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar por descrição ou valor (ex.: mercado, 45,90)" aria-label="Buscar lançamentos por descrição ou valor"
          className="min-w-0 flex-1 border-0 bg-transparent text-body text-foreground outline-none placeholder:text-muted-foreground" />
        {query !== "" && <button type="button" aria-label="Limpar busca" onClick={() => setQuery("")} className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-control border-0 bg-transparent text-muted-foreground hover:bg-accent hover:text-foreground"><X size={16} strokeWidth={1.75} aria-hidden="true" /></button>}
      </label>
      <div className="transaction-filter-grid grid grid-cols-2 gap-2 lg:grid-cols-4" role="group" aria-label="Filtrar lançamentos">
        <label className="grid min-w-0 gap-1 text-caption font-medium text-muted-foreground">Tipo
          <select className={selectClass} value={kind} onChange={(event) => setKind(event.target.value as TransactionKindFilter)} aria-label="Filtrar por tipo">
            <option value="all">Todos os tipos</option><option value="expense">Despesas</option><option value="income">Receitas</option><option value="transfer">Transferências</option>
          </select>
        </label>
        <label className="grid min-w-0 gap-1 text-caption font-medium text-muted-foreground">Situação
          <select className={selectClass} value={status} onChange={(event) => setStatus(event.target.value as TransactionStatusFilter)} aria-label="Filtrar por situação">
            <option value="all">Todas</option><option value="paid">Realizado</option><option value="planned">Previsto</option><option value="cancelled">Cancelado</option>
          </select>
        </label>
        <label className="grid min-w-0 gap-1 text-caption font-medium text-muted-foreground">Categoria
          <select className={selectClass} value={categoryId ?? ""} onChange={(event) => setCategoryId(event.target.value === "" ? null : event.target.value)} aria-label="Filtrar por categoria">
            <option value="">Todas as categorias</option>
            {categoryOptions.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select>
        </label>
        <label className="grid min-w-0 gap-1 text-caption font-medium text-muted-foreground">Conta
          <select className={selectClass} value={accountId ?? ""} onChange={(event) => setAccountId(event.target.value === "" ? null : event.target.value)} aria-label="Filtrar por conta">
            <option value="">Todas as contas</option>
            {accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
          </select>
        </label>
      </div>
      {hasActiveFilters && <div><Button variant="quiet" className="min-h-10" onClick={clearFilters}>Limpar filtros</Button></div>}
    </div>

    {loading ? <ListSkeleton rows={6} />
      : transactions.length === 0 ? <EmptyState icon={ReceiptText} title="Nenhum lançamento ainda" action={<Button variant="primary" icon={Plus} onClick={onNew}>Registrar o primeiro</Button>}>Seus lançamentos aparecerão aqui.</EmptyState>
      : filtered.length === 0 ? <EmptyState icon={SearchX} compact title="Nada neste filtro" action={<Button variant="quiet" onClick={clearFilters}>Limpar filtros</Button>}>Nenhum lançamento corresponde à busca ou aos filtros escolhidos.</EmptyState>
      : <div className="transaction-days -mx-4 grid lg:-mx-6">{groups.map((group) => {
        const net = dayNet(group.items);
        const headingId = `tx-day-${group.day}`;
        return <section key={group.day} className="transaction-day" data-day={group.day} aria-labelledby={headingId}>
          <header className="transaction-day-header sticky top-[calc(56px+env(safe-area-inset-top,0px))] z-[2] flex items-center justify-between gap-3 border-y border-border bg-elevated/95 px-4 py-1.5 backdrop-blur-sm lg:top-0 lg:px-6">
            <h3 id={headingId} className="m-0 text-caption font-semibold tracking-wide text-muted-foreground uppercase">{dayLabel(group.day, today)}<span className="sr-only">, {formatDateBR(group.day)}</span></h3>
            <span className={cn("day-total text-caption font-semibold whitespace-nowrap tabular-nums", net > 0 ? "text-positive" : net < 0 ? "text-foreground" : "text-muted-foreground")} aria-label={`Saldo do dia ${net < 0 ? "−" : net > 0 ? "+" : ""}${formatBRL(Math.abs(net))}`}>
              <Money value={net} sign="always" variant="inline" />
            </span>
          </header>
          <ul className="transaction-list m-0 grid list-none p-0">{group.items.map((item) => {
            const category = categories.find((entry) => entry.id === item.category_id);
            const editing = editingId === item.id;
            const expanded = expandedId === item.id || editing;
            const hasReceipt = receiptTransactionIds.has(item.id);
            const installment = findInstallment(cardInstallments, item.id, month, item.transaction_date.slice(0, 7));
            const installmentBadge = installmentLabel(cardInstallments, item.id, month, item.transaction_date.slice(0, 7));
            const subtitle = item.kind === "transfer"
              ? `${accountName(item.transfer_from_account_id) ?? "Origem"} → ${accountName(item.transfer_to_account_id) ?? "Destino"}`
              : `${category?.name ?? (item.kind === "income" ? "Receita" : "Despesa")}${item.card_id ? " · cartão" : ""}`;
            const actions: ActionsMenuItem[] = [
              ...(hasReceipt ? [{ label: "Abrir comprovante", icon: FileText, onSelect: () => onOpenReceipt(item.id), disabled: busy }] : []),
              { label: "Editar", icon: Pencil, onSelect: () => onEdit(item), disabled: busy },
              { label: "Excluir", icon: Trash2, onSelect: () => onDelete(item), destructive: true, disabled: busy },
            ];
            return <li key={item.id} data-kind={item.kind} data-status={item.status}
              className={cn("grid grid-cols-[minmax(0,1fr)_auto] items-center border-t border-border pr-3 first:border-t-0 lg:pr-4", expanded && "is-expanded bg-elevated")}>
              <button type="button" className="transaction-main flex min-h-16 w-full min-w-0 cursor-pointer items-center gap-3 border-0 bg-transparent py-3 pr-2 pl-4 text-left text-inherit transition-colors duration-150 hover:bg-accent/60 lg:pl-6"
                aria-expanded={expanded} onClick={() => onToggleExpanded(expanded ? null : item.id)}>
                <TransactionGlyph kind={item.kind} description={item.description} category={category} />
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <strong className="truncate text-body font-medium text-foreground">{item.description}</strong>
                  <small className="truncate text-caption text-muted-foreground">{subtitle}</small>
                </span>
                <span className="grid shrink-0 justify-items-end gap-1">
                  <Money className={cn("text-amount", item.status === "cancelled" && "line-through opacity-60")} tone={item.kind === "income" ? "positive" : item.kind === "transfer" ? "muted" : "negative"}
                    value={flowCents(item.kind, item.amount)} sign={item.kind === "transfer" ? "never" : "always"} />
                  {installmentBadge !== null && <Badge tone="neutral" className="installment-badge tabular-nums" aria-label={`Parcela ${installment?.installment_number} de ${installment?.installment_count}`}>{installmentBadge}</Badge>}
                  {item.status !== "paid" && <Badge tone={item.status === "planned" ? "warning" : "neutral"} className={cn("status-pill", item.status === "planned" ? "planned" : "cancelled")}>{STATUS_LABEL[item.status]}</Badge>}
                </span>
              </button>
              <ActionsMenu label={`Ações do lançamento ${item.description}`} items={actions} className="my-0 mr-0" />
              {expanded && <div className="transaction-details col-span-2 grid gap-3 pb-4 pl-[64px] lg:pl-[72px]">
                <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-2 text-caption sm:grid-cols-4">
                  <div className="grid gap-0.5"><dt className="text-muted-foreground">Data</dt><dd className="m-0 text-foreground tabular-nums">{formatDateBR(item.transaction_date)}</dd></div>
                  <div className="grid gap-0.5"><dt className="text-muted-foreground">Situação</dt><dd className="m-0 text-foreground">{STATUS_LABEL[item.status]}</dd></div>
                  <div className="grid min-w-0 gap-0.5"><dt className="text-muted-foreground">{item.card_id ? "Cartão" : item.kind === "transfer" ? "Contas" : "Conta"}</dt><dd className="m-0 truncate text-foreground">{item.card_id ? cardName(item.card_id) ?? "Cartão" : item.kind === "transfer" ? subtitle : accountName(item.account_id) ?? "—"}</dd></div>
                  {item.payment_method && item.kind === "expense" && <div className="grid gap-0.5"><dt className="text-muted-foreground">Pagamento</dt><dd className="m-0 text-foreground">{PAYMENT_LABEL[item.payment_method]}</dd></div>}
                  {installment !== null && installment.installment_count > 1 && <div className="grid gap-0.5"><dt className="text-muted-foreground">Parcela</dt><dd className="m-0 text-foreground tabular-nums">{installment.installment_number} de {installment.installment_count}</dd></div>}
                </dl>
                {hasReceipt && !editing && <Button variant="quiet" icon={FileText} className="justify-self-start" disabled={busy} onClick={() => onOpenReceipt(item.id)}>Abrir comprovante</Button>}
                {editing && renderEditForm(item)}
              </div>}
            </li>;
          })}</ul>
        </section>;
      })}</div>}

    {!loading && filtered.length > limit && <Button variant="secondary" className="load-more min-h-11 w-full" onClick={onShowMore}>Mostrar mais lançamentos</Button>}
  </section>;
}
