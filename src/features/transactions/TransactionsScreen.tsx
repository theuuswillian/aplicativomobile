import { useMemo, useState, type ReactNode } from "react";
import { ChartPie, FileText, Pencil, Plus, ReceiptText, SearchX, Trash2 } from "lucide-react";
import type { AccountRow, CardRow, CategoryRow, TransactionRow } from "../../types/app";
import { formatDateBR } from "../../lib/date";
import { formatBRL } from "../../lib/money";
import { flowCents } from "../../lib/money-parts";
import { expensesByCategory } from "../../lib/finance-metrics";
import { TransactionGlyph } from "../../components/transactions/TransactionGlyph";
import { DonutChart } from "../../components/charts/DonutChart";
import { CHART_PALETTE } from "../../components/charts/palette";
import { ActionsMenu, Badge, Button, EmptyState, ListSkeleton, Money, SectionHeader, Skeleton, type ActionsMenuItem } from "../../components/ui";
import { cn } from "../../lib/utils";
import { FILTERS, PAYMENT_LABEL, STATUS_LABEL, dayLabel, dayNet, groupByDay, matchesFilter, type TransactionFilter } from "./transaction-groups";


const brl = (value: number, compact = false) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", ...(compact ? { notation: "compact" as const, maximumFractionDigits: 1 } : {}) }).format(value);

type SummaryProps = {
  hidden: boolean;
  loading: boolean;
  accountsCount: number;
  cardsCount: number;
  monthKey: string;
  transactions: readonly TransactionRow[];
  categories: readonly CategoryRow[];
};

/** Resumo da área de gastos: contas, cartões, despesas do mês e gastos por categoria. */
export function TransactionsSummary({ hidden, loading, accountsCount, cardsCount, monthKey, transactions, categories }: SummaryProps) {
  const monthExpenses = transactions.filter((item) => item.kind === "expense" && item.status === "paid" && item.transaction_date.startsWith(monthKey)).reduce((sum, item) => sum + Number(item.amount), 0);
  const rows = expensesByCategory(transactions, categories, monthKey);
  const total = rows.reduce((sum, item) => sum + item.amount, 0);
  const stat = "@container grid min-w-0 content-start gap-0.5 rounded-card border border-border-soft bg-card shadow-surface p-4";
  const statLabel = "text-caption font-medium text-muted-foreground";
  const statValue = "text-[clamp(22px,11cqi,28px)] leading-tight font-semibold tracking-tight whitespace-nowrap tabular-nums text-foreground";
  return <>
    <div className="area-summary grid grid-cols-2 gap-3 md:grid-cols-3" hidden={hidden} aria-label="Resumo da área de gastos" aria-busy={loading || undefined}>
      <article className={stat}><span className={statLabel}>Contas</span>{loading ? <Skeleton width={40} height={24} /> : <strong className={statValue}>{accountsCount}</strong>}<small className={statLabel}>{accountsCount === 1 ? "cadastrada" : "cadastradas"}</small></article>
      <article className={stat}><span className={statLabel}>Cartões</span>{loading ? <Skeleton width={40} height={24} /> : <strong className={statValue}>{cardsCount}</strong>}<small className={statLabel}>{cardsCount === 1 ? "cadastrado" : "cadastrados"}</small></article>
      <article className={cn(stat, "col-span-2 md:col-span-1")}><span className={statLabel}>Despesas realizadas no mês</span>{loading ? <Skeleton width="60%" height={24} /> : <strong className={statValue}><Money value={monthExpenses} variant="figure" /></strong>}<small className={statLabel}>com base nos lançamentos carregados</small></article>
    </div>
    <section className="expense-overview grid min-w-0 gap-4 rounded-card border border-border-soft bg-card shadow-surface p-4 lg:p-6" hidden={hidden} aria-labelledby="expense-overview-title">
      <SectionHeader title="Gastos por categoria" titleId="expense-overview-title" caption="Despesas realizadas no mês" />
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
        : <EmptyState icon={ChartPie} compact>As categorias aparecerão aqui quando houver despesas realizadas neste mês.</EmptyState>}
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

/** Lista de lançamentos agrupada por dia (cabeçalho fixo com o saldo do dia), filtros por tipo e ações no menu ⋯. */
export function TransactionsList({ hidden, loading, today, transactions, categories, accounts, cards, receiptTransactionIds, busy, limit, onShowMore, expandedId, onToggleExpanded, editingId, renderEditForm, onNew, onEdit, onDelete, onOpenReceipt }: ListProps) {
  const [filter, setFilter] = useState<TransactionFilter>("all");
  const counts = useMemo(() => Object.fromEntries(FILTERS.map(({ id }) => [id, transactions.filter((item) => matchesFilter(item, id)).length])) as Record<TransactionFilter, number>, [transactions]);
  const filtered = useMemo(() => transactions.filter((item) => matchesFilter(item, filter)), [transactions, filter]);
  const visible = filtered.slice(0, limit);
  const groups = groupByDay(visible);
  const accountName = (id: string | null) => accounts.find((account) => account.id === id)?.name;
  const cardName = (id: string | null) => cards.find((card) => card.id === id)?.name;

  return <section className="subpanel transactions-section grid min-w-0 content-start gap-4 rounded-card border border-border-soft bg-card shadow-surface p-4 lg:p-6" id="gastos-lancamentos" hidden={hidden} aria-labelledby="transactions-title" aria-busy={loading || undefined}>
    <SectionHeader className="transactions-heading" title="Lançamentos" titleId="transactions-title"
      caption={loading ? "Carregando…" : `${Math.min(limit, filtered.length)} de ${filtered.length}`}
      action={<Button variant="primary" icon={Plus} className="min-h-11 lg:min-h-10" onClick={onNew}>Novo lançamento</Button>} />

    {transactions.length > 0 && <div className="transaction-filters -mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:px-0" role="group" aria-label="Filtrar lançamentos">
      {FILTERS.map(({ id, label }) => <button key={id} type="button" data-filter={id} aria-pressed={filter === id} onClick={() => setFilter(id)}
        className={cn("relative inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-pill border px-3.5 text-[13px] font-medium whitespace-nowrap transition-colors duration-150 after:absolute after:inset-x-0 after:-inset-y-1 after:content-['']",
          filter === id ? "border-transparent bg-primary-soft text-primary-on-soft" : "border-border bg-transparent text-muted-foreground hover:bg-accent hover:text-foreground")}>
        {label}<span className="text-caption tabular-nums opacity-80">{counts[id]}</span>
      </button>)}
    </div>}

    {loading ? <ListSkeleton rows={6} />
      : transactions.length === 0 ? <EmptyState icon={ReceiptText} title="Nenhum lançamento ainda" action={<Button variant="primary" icon={Plus} onClick={onNew}>Registrar o primeiro</Button>}>Seus lançamentos aparecerão aqui.</EmptyState>
      : filtered.length === 0 ? <EmptyState icon={SearchX} compact title="Nada neste filtro" action={<Button variant="quiet" onClick={() => setFilter("all")}>Ver todos</Button>}>Nenhum lançamento corresponde ao filtro escolhido.</EmptyState>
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
            const subtitle = item.kind === "transfer"
              ? `${accountName(item.transfer_from_account_id) ?? "Origem"} → ${accountName(item.transfer_to_account_id) ?? "Destino"}`
              : `${category?.name ?? (item.kind === "income" ? "Receita" : "Despesa")}${item.card_id ? " · cartão" : ""}`;
            const actions: ActionsMenuItem[] = [
              ...(hasReceipt ? [{ label: "Abrir comprovante", icon: FileText, onSelect: () => onOpenReceipt(item.id), disabled: busy }] : []),
              { label: "Editar", icon: Pencil, onSelect: () => onEdit(item), disabled: busy },
              { label: "Excluir", icon: Trash2, onSelect: () => onDelete(item), destructive: true, disabled: busy },
            ];
            return <li key={item.id} data-kind={item.kind} data-status={item.status}
              className={cn("grid grid-cols-[minmax(0,1fr)_auto] items-center border-t border-border pr-3 first:border-t-0 lg:pr-4", expanded && "is-expanded bg-background")}>
              <button type="button" className="transaction-main flex min-h-16 w-full min-w-0 cursor-pointer items-center gap-3 border-0 bg-transparent py-3 pr-2 pl-4 text-left text-inherit transition-colors duration-150 hover:bg-accent/60 lg:pl-6"
                aria-expanded={expanded} onClick={() => onToggleExpanded(expanded ? null : item.id)}>
                <TransactionGlyph kind={item.kind} description={item.description} category={category} />
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <strong className="truncate text-body font-medium text-foreground">{item.description}</strong>
                  <small className="truncate text-caption text-muted-foreground">{subtitle}</small>
                </span>
                <span className="grid shrink-0 justify-items-end gap-1">
                  <Money className={cn("text-amount", item.status === "cancelled" && "line-through opacity-60")} tone={item.kind === "income" ? "positive" : item.kind === "transfer" ? "muted" : "foreground"}
                    value={flowCents(item.kind, item.amount)} sign={item.kind === "transfer" ? "never" : "always"} />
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
