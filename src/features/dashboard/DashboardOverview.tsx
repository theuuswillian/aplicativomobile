import type { ReactNode } from "react";
import { TransactionGlyph } from "../../components/transactions/TransactionGlyph";
import { Check, ChevronRight, Plus } from "lucide-react";
import type { AccountRow, BudgetRow, CardRow, CategoryRow, GoalRow, TransactionRow } from "../../types/app";
import { formatBRL, decimalToCents } from "../../lib/money";
import { formatDateBR } from "../../lib/date";
import type { Briefing } from "./briefing";
import { expensesByCategory, monthKeyOf, monthTotals, plannedMonthTotals } from "../../lib/finance-metrics";
import { cn } from "../../lib/utils";
import { Button, Card, Money, Skeleton } from "../../components/ui";

type DashboardOverviewProps = {
  loading: boolean;
  balancesHidden: boolean;
  currentDate: string;
  accounts: readonly AccountRow[];
  accountBalances: Record<string, number>;
  cards: readonly CardRow[];
  cardCommittedAmounts: Record<string, number>;
  transactions: readonly TransactionRow[];
  categories: readonly CategoryRow[];
  goals: readonly GoalRow[];
  budgets?: readonly BudgetRow[];
  /** Manchete do dia calculada no App com dados reais (null enquanto carrega). */
  briefing?: Briefing | null;
  onBriefingAction?: (action: Briefing["cta"]["action"]) => void;
  onOpenBudgets?: () => void;
  onOpenReceivables?: () => void;
  /** Horas extras pendentes de conversão (null quando não há registros). */
  overtime?: { pendingHours: number; pendingCents: number; convertedCents: number } | null;
  /** Alertas ativos do Radar (para a linha compacta Orçamentos · Radar). */
  alertsCount?: number;
  investedBrl: number;
  investedUsd: number;
  onNewTransaction: (kind: "income" | "expense" | "transfer") => void;
  onOpenTransactions: () => void;
  onOpenAccounts: () => void;
  onOpenInvestments: () => void;
  onOpenGoals: () => void;
  onOpenReports: () => void;
};

const SHORT_MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** "dez/2026" — rótulo curto do mês para o cartão compacto. */
function shortMonthLabel(monthKey: string) {
  const [year, month] = monthKey.split("-").map(Number);
  return `${SHORT_MONTHS[(month ?? 1) - 1]}/${year}`;
}

const BRIEFING_TONE_CLASS: Record<Briefing["tone"], string> = {
  positive: "briefing-card--positive",
  danger: "briefing-card--danger",
  warning: "briefing-card--warning",
  neutral: "briefing-card--neutral",
};

/** Manchete do briefing do Pierre, encurtada a um veredito de uma linha (variante 4:
 * sem valores repetidos na inicial). O cartão inteiro leva à ação do briefing. */
function BriefingCardCompact({ briefing, dateLabel, onAction }: { briefing: Briefing; dateLabel: string; onAction?: (action: Briefing["cta"]["action"]) => void }) {
  const go = () => onAction?.(briefing.cta.action);
  return <article className={cn("briefing-card briefing-card--compact lg:col-span-12", BRIEFING_TONE_CLASS[briefing.tone])}
    role={onAction ? "button" : undefined} tabIndex={onAction ? 0 : undefined} onClick={onAction ? go : undefined}
    onKeyDown={onAction ? (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); go(); } } : undefined}
    // O nome acessível precisa conter o texto visível ("Briefing do Pierre · data" + veredito);
    // a ação vem depois, sem quebrar essa correspondência (axe: label-content-name-mismatch).
    // O {" "} no fim do rótulo é intencional: sem ele o texto visível junta data e veredito
    // ("09/12/2026Nenhuma…") e o axe tokeniza como uma palavra só, fora do nome.
    aria-label={onAction ? `Briefing do Pierre · ${dateLabel} ${briefing.verdict} ${briefing.cta.label}` : undefined}>
    <div className="briefing-head">
      <span className="briefing-avatar" aria-hidden="true" />
      <span className="briefing-label">Briefing do Pierre · {dateLabel}{" "}</span>
      {onAction && <ChevronRight size={18} strokeWidth={2} aria-hidden="true" className="briefing-chevron" />}
    </div>
    <h2 id="briefing-title">{briefing.verdict}</h2>
  </article>;
}

/** Cartão pequeno da grade compacta: rótulo, valor e detalhe — um número por cartão. */
function CompactCard({ label, value, sub, onClick, progress, progressLabel }: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  onClick?: () => void;
  /** 0..100 — barra de progresso (ex.: meta). */
  progress?: number | null;
  progressLabel?: string;
}) {
  const body = <>
    <span className="compact-card-label">{label}</span>
    <span className="compact-card-value">{value}</span>
    {sub !== undefined && <span className="compact-card-sub">{sub}</span>}
    {progress !== undefined && progress !== null && <span className="compact-card-bar" role="img" aria-label={progressLabel ?? `${Math.round(progress)}%`}><span style={{ width: `${Math.min(100, progress)}%` }} /></span>}
  </>;
  if (!onClick) return <article className="compact-card" aria-label={label}>{body}</article>;
  return <button type="button" className="compact-card" onClick={onClick}>{body}</button>;
}

/** Primeiro uso guiado: 3 passos com marca de concluído; some quando os 3 estão feitos. */
function FirstStepsCard({ hasAccount, hasTransaction, hasGoal, onOpenAccounts, onNewTransaction, onOpenGoals }: {
  hasAccount: boolean;
  hasTransaction: boolean;
  hasGoal: boolean;
  onOpenAccounts: () => void;
  onNewTransaction: (kind: "income" | "expense" | "transfer") => void;
  onOpenGoals: () => void;
}) {
  const steps = [
    { done: hasAccount, label: "Criar sua primeira conta", action: "Adicionar conta", onClick: onOpenAccounts },
    { done: hasTransaction, label: "Registrar o primeiro lançamento", action: "Registrar", onClick: () => onNewTransaction("expense") },
    { done: hasGoal, label: "Criar sua primeira meta", action: "Criar meta", onClick: onOpenGoals },
  ];
  if (steps.every((step) => step.done)) return null;
  return <Card className="overview-first-steps lg:col-span-12" title="Seus primeiros passos" titleId="overview-first-steps-title" icon={Check}
    caption="Complete os 3 para ver o briefing completo do seu dinheiro.">
    <ul className="m-0 list-none p-0">
      {steps.map((step) => <li key={step.label} className="flex min-w-0 items-center gap-3 border-t border-border py-2.5 first:border-t-0 first:pt-0 last:pb-0">
        <span className={cn("grid size-7 shrink-0 place-items-center rounded-full", step.done ? "bg-positive-soft text-positive" : "bg-elevated text-muted-foreground")} aria-hidden="true">
          {step.done ? <Check size={16} strokeWidth={2.5} /> : <span className="size-2 rounded-full bg-current" />}
        </span>
        <span className={cn("min-w-0 flex-1 text-body font-medium", step.done ? "text-muted-foreground line-through" : "text-foreground")}>{step.label}</span>
        {!step.done && <Button variant="secondary" onClick={step.onClick}>{step.action}</Button>}
      </li>)}
    </ul>
  </Card>;
}

/** Visão Geral enxuta (variante 4 — grade compacta): briefing curto, grade 2 colunas com
 * um número por cartão, último lançamento e uma linha Orçamentos · Radar. Somente leitura. */
export function DashboardOverview(props: DashboardOverviewProps) {
  const { loading, balancesHidden, currentDate, accounts, accountBalances, cards, cardCommittedAmounts, transactions, categories, goals, investedBrl, investedUsd } = props;
  const liquidAccounts = accounts.filter((account) => account.account_type !== "investment");
  const balance = liquidAccounts.reduce((sum, account) => sum + (accountBalances[account.id] ?? 0), 0);
  // A inicial mostra sempre o mês atual; outros meses vivem em Lançamentos/Relatórios.
  const currentMonthKey = monthKeyOf(currentDate);
  const current = monthTotals(transactions, currentMonthKey);
  const planned = plannedMonthTotals(transactions, currentMonthKey);
  const categorySpend = expensesByCategory(transactions, categories, currentMonthKey);
  const categoryTotal = categorySpend.reduce((sum, item) => sum + item.amount, 0);
  const topCategory = categorySpend[0];
  const topShare = categoryTotal > 0 && topCategory ? Math.round(topCategory.amount / categoryTotal * 100) : 0;
  // Patrimônio total: saldo livre das contas + investido em BRL. O investido em USD fica
  // separado no detalhamento, sem conversão cambial.
  const totalPatrimony = balance + investedBrl;
  const hasInvestments = investedBrl > 0 || investedUsd > 0;
  // Conta nova (sem contas, lançamentos nem investimentos): em vez de "R$ 0,00" solto, um cartão de boas-vindas.
  const isBlank = !loading && accounts.length === 0 && transactions.length === 0 && !hasInvestments;
  const monthTransactions = transactions.filter((item) => item.transaction_date.startsWith(currentMonthKey));
  const paidExpenseCount = monthTransactions.filter((item) => item.kind === "expense" && item.status === "paid").length;
  const latestTx = [...monthTransactions].sort((a, b) => b.transaction_date.localeCompare(a.transaction_date))[0]
    ?? [...transactions].sort((a, b) => b.transaction_date.localeCompare(a.transaction_date))[0];
  const nearestGoal = goals.reduce<{ goal: GoalRow; percent: number; saved: number; target: number } | null>((best, goal) => {
    const target = Number(decimalToCents(goal.target_amount));
    if (target <= 0) return best;
    const saved = Number(decimalToCents(goal.current_amount));
    const percent = Math.min(100, Math.round(saved / target * 100));
    return !best || percent > best.percent ? { goal, percent, saved, target } : best;
  }, null);
  const nextCard = [...cards].sort((a, b) => a.due_day - b.due_day)[0];
  const cardUsed = nextCard ? (cardCommittedAmounts[nextCard.id] ?? 0) : 0;
  const cardTotal = nextCard ? Number(nextCard.credit_limit) : 0;
  const cardAvailable = Math.max(0, cardTotal - cardUsed);
  const overtime = props.overtime ?? null;
  const receivableValue = overtime && overtime.pendingHours > 0 ? overtime.pendingCents / 100 : planned.income;
  const receivableSub = overtime && overtime.pendingHours > 0
    ? `${overtime.pendingHours}h extras para converter`
    : planned.income > 0
      ? `${planned.incomeCount} ${planned.incomeCount === 1 ? "recebimento previsto" : "recebimentos previstos"} no mês`
      : "Nada a receber no mês";
  const budgetCount = (props.budgets ?? []).length;
  const alertsCount = props.alertsCount ?? 0;

  const blankCard = <Card className="overview-empty lg:col-span-12 bg-[radial-gradient(120%_90%_at_100%_0%,var(--accent-primary-soft)_0%,transparent_60%)]" title="Seu painel começa aqui" titleId="overview-empty-title" icon={Plus}
    caption="Cadastre uma conta para ver saldo, receitas e despesas.">
    <div className="flex flex-wrap gap-2">
      <Button variant="primary" onClick={props.onOpenAccounts}><Plus size={18} strokeWidth={1.75} aria-hidden="true" />Adicionar conta</Button>
      <Button variant="secondary" onClick={() => props.onNewTransaction("expense")}>Registrar lançamento</Button>
    </div>
  </Card>;

  return <section className="overview-grid grid min-w-0 gap-2.5 lg:grid-cols-12 lg:gap-5" aria-label="Resumo financeiro">
    {props.briefing && !loading && <BriefingCardCompact briefing={props.briefing} dateLabel={formatDateBR(currentDate)} onAction={props.onBriefingAction} />}
    {!loading && <FirstStepsCard hasAccount={accounts.length > 0} hasTransaction={transactions.length > 0} hasGoal={goals.length > 0} onOpenAccounts={props.onOpenAccounts} onNewTransaction={props.onNewTransaction} onOpenGoals={props.onOpenGoals} />}
    {isBlank ? blankCard : loading ? (
      <div className="overview-compact-grid grid grid-cols-2 gap-2.5 lg:col-span-12 lg:grid-cols-3 lg:gap-4" aria-hidden="true">
        {Array.from({ length: 6 }, (_, index) => <Skeleton key={index} height={86} radius={16} />)}
      </div>
    ) : (
      <div className="overview-compact-grid grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2.5 lg:col-span-12 lg:grid-cols-3 lg:gap-4" role="group" aria-label="Resumo da conta">
        <CompactCard label={`Saldo · ${liquidAccounts.length} ${liquidAccounts.length === 1 ? "conta" : "contas"}`} onClick={props.onOpenAccounts}
          value={<Money className="overview-balance-value text-[clamp(15px,11cqi,19px)]" variant="display" value={balance} tone="auto" masked={balancesHidden} animate />}
          sub={hasInvestments ? `Patrimônio total ${formatBRL(totalPatrimony)}` : "Patrimônio total: o próprio saldo"} />
        <CompactCard label={`Mês · ${shortMonthLabel(currentMonthKey)}`} onClick={props.onOpenTransactions}
          value={<><Money className="text-[clamp(15px,11cqi,19px)]" variant="figure" value={current.income} masked={balancesHidden} /> <span className="compact-card-value-suffix">entra</span></>}
          sub={paidExpenseCount === 0 ? "Nenhuma despesa no mês" : paidExpenseCount === 1 ? "Uma única despesa no mês" : `${paidExpenseCount} despesas no mês`} />
        <CompactCard label="A receber" onClick={props.onOpenReceivables}
          value={<Money className="text-[clamp(15px,11cqi,19px)]" variant="figure" value={receivableValue} tone={receivableValue > 0 ? "positive" : "inherit"} masked={balancesHidden} />}
          sub={receivableSub} />
        {nextCard ? <CompactCard label={`Fatura ${nextCard.institution_name ?? nextCard.name} ${nextCard.last_four}`} onClick={props.onOpenAccounts}
          value={<Money className="text-[clamp(15px,11cqi,19px)]" variant="figure" value={cardUsed} masked={balancesHidden} />}
          sub={`Vence dia ${nextCard.due_day} · disponível ${balancesHidden ? "••••" : formatBRL(cardAvailable)}`} />
        : <CompactCard label="Fatura" onClick={props.onOpenAccounts}
          value={<span className="text-muted-foreground">—</span>}
          sub="Nenhum cartão · toque para adicionar" />}
        {topCategory ? <CompactCard label="Maior categoria" onClick={props.onOpenReports}
          value={`${topShare}%`}
          sub={topShare >= 99.5 ? `${topCategory.name} — todo o gasto do mês` : `${topCategory.name} · ${formatBRL(topCategory.amount)}`} />
        : <CompactCard label="Maior categoria" onClick={props.onOpenReports}
          value={<span className="text-muted-foreground">—</span>}
          sub="Nenhuma despesa no mês" />}
        {nearestGoal ? <CompactCard label={`Meta ${nearestGoal.goal.name}`} onClick={props.onOpenGoals}
          value={`${nearestGoal.percent}%`}
          sub={`${formatBRL(nearestGoal.saved / 100)} de ${formatBRL(nearestGoal.target / 100)}`}
          progress={nearestGoal.percent} progressLabel={`${nearestGoal.percent}% da meta ${nearestGoal.goal.name}`} />
        : <CompactCard label="Meta" onClick={props.onOpenGoals}
          value={<span className="text-muted-foreground">—</span>}
          sub="Nenhuma meta ainda · toque para criar" />}
      </div>
    )}
    {!isBlank && !loading && (latestTx ? (
      <button type="button" className="overview-last-tx flex min-w-0 cursor-pointer items-center gap-3 rounded-card border border-border-soft bg-surface px-3 py-2.5 text-left shadow-surface transition-colors hover:border-ring lg:col-span-12" onClick={props.onOpenTransactions}>
        <TransactionGlyph kind={latestTx.kind} description={latestTx.description} category={categories.find((entry) => entry.id === latestTx.category_id)} />
        <span className="grid min-w-0 flex-1 gap-px">
          <span className="text-caption font-bold uppercase tracking-[0.08em] text-muted-foreground">Último lançamento</span>
          <strong className="truncate text-body font-medium text-foreground">{latestTx.description}</strong>
          <small className="truncate text-caption text-muted-foreground">{latestTx.kind === "transfer" ? "Transferência" : categories.find((entry) => entry.id === latestTx.category_id)?.name ?? (latestTx.kind === "income" ? "Receita" : "Despesa")} · <span className="tabular-nums">{formatDateBR(latestTx.transaction_date)}</span></small>
        </span>
        <ChevronRight size={18} strokeWidth={1.75} aria-hidden="true" className="shrink-0 text-muted-foreground" />
      </button>
    ) : (
      <div className="overview-last-tx flex min-w-0 items-center gap-3 rounded-card border border-border-soft bg-surface px-3 py-2.5 lg:col-span-12">
        <span className="grid min-w-0 flex-1 gap-px">
          <span className="text-caption font-bold uppercase tracking-[0.08em] text-muted-foreground">Último lançamento</span>
          <span className="text-body font-medium text-muted-foreground">Nenhum lançamento ainda</span>
        </span>
      </div>
    ))}
    {!isBlank && !loading && (
      props.onOpenBudgets ? <button type="button" className="overview-budgets-radar flex min-w-0 cursor-pointer items-center justify-between gap-3 rounded-card border border-border-soft bg-surface px-3 py-2.5 text-left shadow-surface transition-colors hover:border-ring lg:col-span-12" onClick={props.onOpenBudgets}>
        <span className="text-body font-semibold text-foreground">Orçamentos · Radar</span>
        <span className="shrink-0 text-caption text-muted-foreground tabular-nums">{budgetCount === 0 ? "sem limites" : `${budgetCount} ${budgetCount === 1 ? "limite" : "limites"}`} · {alertsCount} {alertsCount === 1 ? "alerta" : "alertas"}</span>
      </button> : <div className="overview-budgets-radar flex min-w-0 items-center justify-between gap-3 rounded-card border border-border-soft bg-surface px-3 py-2.5 lg:col-span-12">
        <span className="text-body font-semibold text-foreground">Orçamentos · Radar</span>
        <span className="shrink-0 text-caption text-muted-foreground tabular-nums">{budgetCount === 0 ? "sem limites" : `${budgetCount} ${budgetCount === 1 ? "limite" : "limites"}`} · {alertsCount} {alertsCount === 1 ? "alerta" : "alertas"}</span>
      </div>
    )}
  </section>;
}
