import { useState, type ReactNode } from "react";
import { TransactionGlyph } from "../../components/transactions/TransactionGlyph";
import { ArrowDownLeft, ArrowRight, ArrowUpRight, BarChart3, CalendarClock, Check, ChevronLeft, ChevronRight, Clock, CreditCard, Landmark, ListChecks, PieChart, PiggyBank, Plus, ReceiptText, Target, TrendingUp, Wallet } from "lucide-react";
import type { AccountRow, BudgetRow, BudgetSpendRow, CardRow, CategoryRow, GoalRow, TransactionRow } from "../../types/app";
import { CategoryIcon } from "../../components/categories/CategoryIcon";
import { formatBRL, decimalToCents } from "../../lib/money";
import { flowCents } from "../../lib/money-parts";
import { formatDateBR, isIsoMonth } from "../../lib/date";
import { formatCents, formatCompactCurrency } from "../../lib/format";
import type { Briefing, BriefingTone } from "./briefing";
import { expensesByCategory, monthKeyOf, monthLabel, monthlyFlow, monthTotals, nextMonthKey, percentChange, plannedMonthTotals, previousMonthKey, trendSeries } from "../../lib/finance-metrics";
import { useMediaQuery } from "../../lib/use-media-query";
import { cn } from "../../lib/utils";
import { OverviewHero } from "./OverviewHero";
import { Badge, Button, Card, EmptyState, GoalProgress, KpiCard, KpiSkeleton, ListSkeleton, Money, ProgressBar, Skeleton, Tabs, TabsList, TabsTrigger } from "../../components/ui";
import { CashflowChart } from "../../components/charts/CashflowChart";
import { DonutChart } from "../../components/charts/DonutChart";
import { CHART_PALETTE } from "../../components/charts/palette";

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
  budgetSpend?: readonly BudgetSpendRow[];
  /** Manchete do dia calculada no App com dados reais (null enquanto carrega). */
  briefing?: Briefing | null;
  onBriefingAction?: (action: Briefing["cta"]["action"]) => void;
  onOpenBudgets?: () => void;
  onOpenReceivables?: () => void;
  investedBrl: number;
  investedUsd: number;
  onNewTransaction: (kind: "income" | "expense" | "transfer") => void;
  onOpenTransactions: () => void;
  onOpenAccounts: () => void;
  onOpenInvestments: () => void;
  onOpenGoals: () => void;
  onOpenReports: () => void;
};

type FlowRange = "6" | "12";

/** Link de ação no cabeçalho dos cartões ("Ver todos ›"). Área de toque de 44px. */
function CardLink({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return <button type="button" onClick={onClick}
    className="-mr-1 inline-flex min-h-11 cursor-pointer items-center gap-0.5 rounded-lg border-0 bg-transparent px-1 text-[13px] font-semibold whitespace-nowrap text-primary transition-colors hover:text-primary-hover [&_svg]:shrink-0">
    {children}<ChevronRight size={16} strokeWidth={1.75} aria-hidden="true" />
  </button>;
}

/** Seletor do mês da Visão Geral: anterior/próximo sem sair da tela, volta ao mês atual e salto direto.
 * No celular são duas linhas compactas (navegação + salto) para o Fluxo mensal começar na primeira tela. */
function MonthSelector({ selected, current, onSelect }: { selected: string; current: string; onSelect: (key: string) => void }) {
  const isCurrent = selected === current;
  const stepButton = "inline-flex min-h-10 min-w-10 shrink-0 cursor-pointer items-center justify-center rounded-control border border-border bg-surface text-foreground transition-colors hover:bg-elevated disabled:cursor-default disabled:opacity-40 lg:min-h-11 lg:min-w-11";
  return <div className="overview-month grid min-w-0 gap-1.5 rounded-card border border-border-soft bg-surface px-2 py-1 shadow-surface lg:col-span-12 lg:flex lg:flex-wrap lg:items-center lg:py-2" role="group" aria-label="Mês da visão geral">
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <button type="button" className={stepButton} onClick={() => onSelect(previousMonthKey(selected))} aria-label="Mês anterior"><ChevronLeft size={18} strokeWidth={1.75} aria-hidden="true" /></button>
      <span className="min-w-0 flex-1 text-center text-body font-semibold text-foreground" aria-live="polite">{monthLabel(selected)}</span>
      <button type="button" className={stepButton} onClick={() => onSelect(nextMonthKey(selected))} disabled={isCurrent} aria-label="Próximo mês"><ChevronRight size={18} strokeWidth={1.75} aria-hidden="true" /></button>
    </div>
    <div className="flex min-w-0 items-center gap-2">
      <input type="month" className="min-h-10 min-w-0 flex-1 rounded-control border border-border bg-surface px-2 text-[13px] font-medium text-foreground lg:min-h-11 lg:w-auto lg:flex-none" value={selected} max={current}
        onChange={(event) => { if (isIsoMonth(event.target.value) && event.target.value <= current) onSelect(event.target.value); }} aria-label="Ir para um mês" />
      {isCurrent
        ? <span className="shrink-0 rounded-pill bg-positive-soft px-2 py-1 text-caption font-semibold text-positive">Mês atual</span>
        : <button type="button" className="inline-flex min-h-10 shrink-0 cursor-pointer items-center rounded-control border-0 bg-transparent px-2 text-[13px] font-semibold text-primary hover:text-primary-hover lg:min-h-11" onClick={() => onSelect(current)}>Voltar ao mês atual</button>}
    </div>
  </div>;
}

const LIST = "m-0 grid min-w-0 list-none p-0";const SUMMARY_LIST = cn(LIST, "gap-4");
const SUMMARY_ROW = "flex min-w-0 items-baseline justify-between gap-3";
const SUMMARY_TITLE = "min-w-0 truncate text-body font-medium text-foreground";
const SUMMARY_VALUE = "shrink-0 text-amount font-semibold tabular-nums";
const SUMMARY_META = "flex flex-wrap justify-between gap-x-3 gap-y-0.5 text-caption text-muted-foreground tabular-nums";

/** Esqueleto do Fluxo mensal: barras em pares, no formato do gráfico. */
function FlowSkeleton({ bars }: { bars: number }) {
  const heights = [62, 78, 54, 88, 70, 82, 58, 74, 66, 90, 60, 80];
  return <div className="flex h-[220px] items-end justify-around gap-1 border-b border-border pb-7 pl-14" aria-hidden="true">
    {Array.from({ length: bars }, (_, index) => <div key={index} className="flex h-full items-end gap-1">
      <Skeleton className="w-2.5 rounded-sm sm:w-3.5" style={{ height: `${heights[index % heights.length]}%` }} />
      <Skeleton className="w-2.5 rounded-sm sm:w-3.5" style={{ height: `${heights[(index + 5) % heights.length] / 2.2}%` }} />
    </div>)}
  </div>;
}

/** Esqueleto da rosca + legenda. */
function DonutSkeleton() {
  return <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-5 xl:grid-cols-1 xl:justify-items-center" aria-hidden="true">
    <span className="block size-[120px] rounded-full border-[14px] border-elevated" />
    <div className="grid w-full gap-3">{[70, 55, 62, 45].map((width) => <div key={width} className="flex items-center gap-2"><Skeleton width={8} height={8} radius={3} /><Skeleton width={`${width}%`} height={12} /><Skeleton className="ml-auto" width={28} height={12} /></div>)}</div>
  </div>;
}

/** Esqueleto das listas-resumo (título + valor, barra e legenda). */
function SummarySkeleton({ rows }: { rows: number }) {
  return <div className="grid gap-4" aria-hidden="true">{Array.from({ length: rows }, (_, index) => <div key={index} className="grid gap-2">
    <div className="flex justify-between gap-3"><Skeleton width="45%" height={14} /><Skeleton width={64} height={14} /></div>
    <Skeleton height={8} radius={999} />
    <div className="flex justify-between gap-3"><Skeleton width="35%" height={10} /><Skeleton width="30%" height={10} /></div>
  </div>)}</div>;
}

const BRIEFING_DOT_TONE: Record<BriefingTone, string> = {
  danger: "briefing-dot--danger",
  warning: "briefing-dot--warning",
  positive: "briefing-dot--positive",
  neutral: "briefing-dot--neutral",
};

/** Cartão-manchete do briefing do Pierre: verde sólido, texto quase-preto, número principal primeiro. */
function BriefingCard({ briefing, dateLabel, onAction }: { briefing: Briefing; dateLabel: string; onAction?: (action: Briefing["cta"]["action"]) => void }) {
  const coverage = briefing.coveragePercent;
  return <article className="briefing-card lg:col-span-12" aria-labelledby="briefing-title">
    <span className="briefing-label">Briefing de hoje · {dateLabel}</span>
    <h2 id="briefing-title">{briefing.headline}</h2>
    <p className="briefing-proof">{briefing.proof}</p>
    {coverage !== null && <div className="grid gap-1.5">
      <div className="briefing-bar" role="img" aria-label={`${coverage}% da fatura coberto`}><span style={{ width: `${Math.min(100, coverage)}%` }} /></div>
      <div className="briefing-bar-label"><span>{coverage}% coberto</span><span>{Math.max(0, 100 - coverage)}% faltam</span></div>
    </div>}
    <div><button type="button" className="briefing-cta" onClick={() => onAction?.(briefing.cta.action)}>{briefing.cta.label}<ArrowRight size={16} strokeWidth={2.25} aria-hidden="true" /></button></div>
  </article>;
}

/** 4 atalhos redondos da home: lançar, pagar fatura, horas extras e guardar. */
function BriefingShortcuts({ onNewTransaction, onOpenAccounts, onOpenReceivables, onOpenGoals }: {
  onNewTransaction: (kind: "income" | "expense" | "transfer") => void;
  onOpenAccounts: () => void;
  onOpenReceivables?: () => void;
  onOpenGoals: () => void;
}) {
  const shortcuts = [
    { label: "Lançar", icon: Plus, onClick: () => onNewTransaction("expense") },
    { label: "Pagar fatura", icon: CreditCard, onClick: onOpenAccounts },
    { label: "Horas extras", icon: Clock, onClick: onOpenReceivables },
    { label: "Guardar", icon: Target, onClick: onOpenGoals },
  ];
  return <div className="grid grid-cols-4 gap-2 lg:col-span-12" role="group" aria-label="Atalhos rápidos">
    {shortcuts.map(({ label, icon: Icon, onClick }) => <button key={label} type="button" className="briefing-shortcut" onClick={onClick}>
      <span><Icon size={22} strokeWidth={1.75} aria-hidden="true" /></span>{label}
    </button>)}
  </div>;
}

/** "O que importa hoje": as linhas do briefing (orçamento, horas, a pagar, meta) num cartão só. */
function WhatMattersCard({ briefing }: { briefing: Briefing }) {
  if (briefing.items.length === 0) return null;
  return <Card className="overview-what-matters lg:col-span-12" title="O que importa hoje" titleId="overview-what-matters-title" icon={ListChecks}
    caption="Os números que pedem atenção agora.">
    <ul className="m-0 list-none p-0">
      {briefing.items.map((item) => <li key={item.title} className="briefing-item">
        <span className={cn("briefing-dot", BRIEFING_DOT_TONE[item.tone])} aria-hidden="true" />
        <span className="min-w-0"><strong>{item.title}</strong><small>{item.sub}</small></span>
      </li>)}
    </ul>
  </Card>;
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
  return <Card className="overview-first-steps lg:col-span-12" title="Seus primeiros passos" titleId="overview-first-steps-title" icon={ListChecks}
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

/** Visão Geral: KPIs do mês, gráficos e listas resumidas. Somente leitura; não altera dados. */
export function DashboardOverview(props: DashboardOverviewProps) {
  const { loading, balancesHidden, currentDate, accounts, accountBalances, cards, cardCommittedAmounts, transactions, categories, goals, investedBrl, investedUsd } = props;
  const liquidAccounts = accounts.filter((account) => account.account_type !== "investment");
  const balance = liquidAccounts.reduce((sum, account) => sum + (accountBalances[account.id] ?? 0), 0);
  const currentMonthKey = monthKeyOf(currentDate);
  // O mês exibido começa no atual e só muda pelo seletor; tudo que é "do mês" (KPIs,
  // rosca, fluxo, lançamentos e previstos) segue o mês selecionado. Saldo, cartões,
  // metas e patrimônio são o estado atual, não do mês.
  const [selectedMonthKey, setSelectedMonthKey] = useState(currentMonthKey);
  const isCurrentMonth = selectedMonthKey === currentMonthKey;
  const selectedMonthDate = `${selectedMonthKey}-01`;
  const selectedMonthName = monthLabel(selectedMonthKey);
  const current = monthTotals(transactions, selectedMonthKey);
  const previous = monthTotals(transactions, previousMonthKey(selectedMonthKey));
  const flow = monthlyFlow(transactions, selectedMonthDate, 6);
  const [flowRange, setFlowRange] = useState<FlowRange>("6");
  const chartFlow = flowRange === "12" ? monthlyFlow(transactions, selectedMonthDate, 12) : flow;
  const categorySpend = expensesByCategory(transactions, categories, selectedMonthKey);
  const planned = plannedMonthTotals(transactions, selectedMonthKey);
  const dueItems = transactions
    .filter((item) => item.kind === "expense" && item.status === "planned" && item.transaction_date.startsWith(selectedMonthKey))
    .slice()
    .sort((a, b) => a.transaction_date.localeCompare(b.transaction_date));
  const monthTransactions = transactions.filter((item) => item.transaction_date.startsWith(selectedMonthKey));
  // Patrimônio total: saldo livre das contas + investido em BRL. O investido em USD fica
  // separado no detalhamento, sem conversão cambial.
  const totalPatrimony = balance + investedBrl;
  const categoryTotal = categorySpend.reduce((sum, item) => sum + item.amount, 0);
  const topCategories = categorySpend.slice(0, 5);
  const otherCategories = categorySpend.slice(5).reduce((sum, item) => sum + item.amount, 0);
  const donutRows = [...topCategories.map((item) => ({ key: item.id, label: item.name, value: item.amount })), ...(otherCategories > 0 ? [{ key: "outras", label: "Outras", value: otherCategories }] : [])]
    .map((item, index) => ({ ...item, color: CHART_PALETTE[index % CHART_PALETTE.length] }));
  const [hiddenSlices, setHiddenSlices] = useState<string[]>([]);
  const visibleDonut = donutRows.filter((item) => !hiddenSlices.includes(item.key));
  const visibleTotal = visibleDonut.reduce((sum, item) => sum + item.value, 0);
  const toggleSlice = (key: string) => setHiddenSlices((current) => current.includes(key) ? current.filter((item) => item !== key) : current.length + 1 >= donutRows.length ? current : [...current, key]);
  const incomeTrend = percentChange(current.income, previous.income);
  const expenseTrend = percentChange(current.expense, previous.expense);
  const flowHasData = chartFlow.some((point) => point.income > 0 || point.expense > 0);
  const netSeries = flow.reduce<number[]>((series, point) => [...series, (series[series.length - 1] ?? 0) + point.income - point.expense], []);
  // Minilinhas só com 3+ meses de movimento; com pouca história elas mais confundem do que informam.
  const flowActivity = flow.map((point) => point.income + point.expense);
  const balanceSpark = trendSeries(netSeries, flowActivity);
  const incomeSpark = trendSeries(flow.map((point) => point.income));
  const expenseSpark = trendSeries(flow.map((point) => point.expense));
  const isDesktop = useMediaQuery("(min-width: 1024px)");
  const budgetRows = (props.budgets ?? []).map((budget) => {
    const category = categories.find((item) => item.id === budget.category_id);
    const spent = (props.budgetSpend ?? []).filter((item) => item.category_id === budget.category_id).reduce((total, item) => total + Number(decimalToCents(item.settled_amount)), 0);
    const limit = Number(decimalToCents(budget.limit_amount));
    return { id: budget.id, category, spent, limit, ratio: limit > 0 ? spent / limit : 0 };
  }).sort((a, b) => b.ratio - a.ratio);
  const centsLabel = (cents: number) => balancesHidden ? "••••" : formatCents(BigInt(Math.round(cents)));
  const hasInvestments = investedBrl > 0 || investedUsd > 0;
  // Conta nova (sem contas, lançamentos nem investimentos): em vez de "R$ 0,00" solto, um cartão de boas-vindas.
  const isBlank = !loading && accounts.length === 0 && transactions.length === 0 && !hasInvestments;
  const ticker = (value: number, variant: "display" | "figure" = "figure") => <Money value={value} variant={variant} masked={balancesHidden} animate />;

  const blankCard = <Card className="overview-empty lg:col-span-12 bg-[radial-gradient(120%_90%_at_100%_0%,var(--accent-primary-soft)_0%,transparent_60%)]" title="Seu painel começa aqui" titleId="overview-empty-title" icon={Wallet}
    caption="Cadastre uma conta para ver saldo, receitas e despesas.">
    <div className="flex flex-wrap gap-2">
      <Button variant="primary" onClick={props.onOpenAccounts}><Plus size={18} strokeWidth={1.75} aria-hidden="true" />Adicionar conta</Button>
      <Button variant="secondary" onClick={() => props.onNewTransaction("expense")}>Registrar lançamento</Button>
    </div>
  </Card>;

  return <section className="overview-grid grid min-w-0 gap-2.5 lg:grid-cols-12 lg:gap-5" aria-label="Resumo financeiro">
    {props.briefing && !loading && <BriefingCard briefing={props.briefing} dateLabel={formatDateBR(currentDate)} onAction={props.onBriefingAction} />}
    {!loading && <BriefingShortcuts onNewTransaction={props.onNewTransaction} onOpenAccounts={props.onOpenAccounts} onOpenReceivables={props.onOpenReceivables} onOpenGoals={props.onOpenGoals} />}
    {props.briefing && !loading && <WhatMattersCard briefing={props.briefing} />}
    {!loading && <FirstStepsCard hasAccount={accounts.length > 0} hasTransaction={transactions.length > 0} hasGoal={goals.length > 0} onOpenAccounts={props.onOpenAccounts} onNewTransaction={props.onNewTransaction} onOpenGoals={props.onOpenGoals} />}
    {!isBlank && <MonthSelector selected={selectedMonthKey} current={currentMonthKey} onSelect={setSelectedMonthKey} />}
    {!isBlank && !loading && <Card className="overview-patrimony gap-2.5 p-3 lg:col-span-12 lg:gap-4 lg:p-6" title="Patrimônio total" titleId="overview-patrimony-title" icon={Landmark} caption={<span className="max-lg:hidden">Saldo das contas + investido · valores atuais</span>}>
      <div className="flex min-w-0 flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <Money className="text-[clamp(26px,12cqi,34px)] leading-[1.05]" variant="display" value={totalPatrimony} masked={balancesHidden} animate />
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 text-caption text-muted-foreground tabular-nums">
          <span>Saldo em contas <Money value={balance} variant="inline" masked={balancesHidden} /></span>
          <span>Investido <Money value={investedBrl} variant="inline" masked={balancesHidden} />{investedUsd > 0 && <> · <Money value={investedUsd} currency="USD" variant="inline" masked={balancesHidden} /> em USD</>}</span>
        </div>
      </div>
    </Card>}
    {isBlank ? blankCard : isDesktop ? <div className="kpi-grid grid min-w-0 gap-4 lg:col-span-12 lg:grid-cols-2 xl:grid-cols-4" aria-busy={loading ? "true" : "false"}>
      {loading ? <><KpiSkeleton /><KpiSkeleton /><KpiSkeleton /><KpiSkeleton /></> : <>
        <KpiCard className="overview-balance" valueClassName="overview-balance-value text-[clamp(28px,14cqi,38px)] leading-[1.05]" label="Saldo atual" icon={Wallet} highlight
          spark={!balancesHidden ? balanceSpark : null} sparkLabel="Resultado acumulado dos últimos meses"
          value={ticker(balance, "display")}
          hint={<>{liquidAccounts.length} {liquidAccounts.length === 1 ? "conta" : "contas"} · resultado do mês <Money className="font-semibold" value={current.net} sign="always" tone={current.net >= 0 ? "positive" : "negative"} variant="inline" masked={balancesHidden} /></>} />
        <KpiCard label="Receitas do mês" icon={ArrowDownLeft} value={ticker(current.income)}
          spark={!balancesHidden ? incomeSpark : null} sparkTone="income" sparkLabel="Receitas dos últimos meses"
          trend={!balancesHidden && incomeTrend !== null ? { percent: incomeTrend, higherIsBetter: true, caption: "vs. mês anterior" } : null} />
        <KpiCard label="Despesas do mês" icon={ArrowUpRight} value={ticker(current.expense)}
          spark={!balancesHidden ? expenseSpark : null} sparkTone="expense" sparkLabel="Despesas dos últimos meses"
          trend={!balancesHidden && expenseTrend !== null ? { percent: expenseTrend, higherIsBetter: false, caption: "vs. mês anterior" } : null} />
        {hasInvestments
          ? <KpiCard label="Patrimônio investido" icon={TrendingUp} value={ticker(investedBrl)}
            hint={investedUsd > 0 ? <><Money value={investedUsd} currency="USD" variant="inline" masked={balancesHidden} /> em USD</> : "Separado do saldo livre"} />
          : <KpiCard label="Patrimônio investido" icon={TrendingUp} valueClassName="text-section text-muted-foreground font-semibold" value="Nenhum ainda"
            hint={<button type="button" className="inline-flex min-h-8 cursor-pointer items-center gap-0.5 border-0 bg-transparent p-0 font-semibold text-primary hover:text-primary-hover" onClick={props.onOpenInvestments}>Adicionar investimento<ChevronRight size={14} strokeWidth={1.75} aria-hidden="true" /></button>} />}
      </>}
    </div> : <div className="overview-top grid min-w-0 gap-3" aria-busy={loading ? "true" : "false"}>
      <OverviewHero loading={loading} balancesHidden={balancesHidden} balance={balance} accountCount={liquidAccounts.length} monthNet={current.net}
        income={current.income} expense={current.expense}
        incomeTrend={incomeTrend !== null ? { percent: incomeTrend, higherIsBetter: true } : null}
        expenseTrend={expenseTrend !== null ? { percent: expenseTrend, higherIsBetter: false } : null}
        balanceSpark={balanceSpark} investedBrl={investedBrl} investedUsd={investedUsd}
        onOpenInvestments={props.onOpenInvestments} onNewTransaction={props.onNewTransaction} />
    </div>}

    <Card className="overview-flow lg:col-span-7 xl:col-span-8" title="Fluxo mensal" titleId="overview-flow-title" icon={BarChart3} caption={`Receitas e despesas realizadas · ${flowRange} meses`}
      action={<CardLink onClick={props.onOpenReports}>Relatório</CardLink>}>
      {!loading && (flowHasData || flowRange === "12") && <Tabs value={flowRange} onValueChange={(value) => setFlowRange(value as FlowRange)} className="-mt-1 justify-self-end">
        <TabsList aria-label="Período do fluxo mensal">
          <TabsTrigger value="6">6 meses</TabsTrigger>
          <TabsTrigger value="12">12 meses</TabsTrigger>
        </TabsList>
      </Tabs>}
      {loading ? <FlowSkeleton bars={6} /> : flowHasData
        ? <CashflowChart key={flowRange} data={chartFlow} hidden={balancesHidden} />
        : <EmptyState icon={BarChart3} title="Sem movimentação realizada" action={<Button variant="secondary" onClick={() => props.onNewTransaction("expense")}>Registrar lançamento</Button>}>O gráfico aparece quando houver receitas ou despesas realizadas.</EmptyState>}
    </Card>

    <Card className="overview-categories lg:col-span-5 xl:col-span-4" title="Despesas por categoria" titleId="overview-categories-title" icon={PieChart} caption={`${selectedMonthName} · realizadas`}>
      {loading ? <DonutSkeleton /> : categoryTotal > 0 ? <div className="category-breakdown grid grid-cols-[auto_minmax(0,1fr)] items-center gap-5 lg:grid-cols-1 lg:justify-items-center">
        <DonutChart segments={visibleDonut} label={"Despesas de " + selectedMonthName + " por categoria, total " + (balancesHidden ? "oculto" : formatBRL(visibleTotal))}
          centerValue={balancesHidden ? "••••" : formatCompactCurrency(visibleTotal)} centerCaption={hiddenSlices.length ? "selecionadas" : "no mês"} />
        <ul className={cn(LIST, "w-full")}>{donutRows.map((item) => { const off = hiddenSlices.includes(item.key); return <li key={item.key} className="border-t border-border py-0.5 first:border-t-0">
          <button type="button" aria-pressed={!off} onClick={() => toggleSlice(item.key)} title={`${balancesHidden ? "" : formatBRL(item.value) + " · "}${off ? "Mostrar" : "Ocultar"} ${item.label}`}
            className={cn("flex min-h-9 w-full cursor-pointer items-center gap-2 rounded-lg border-0 bg-transparent px-2 text-left text-[13px] text-foreground transition-colors hover:bg-elevated", off && "line-through")}>
            <i className={cn("inline-block size-2 shrink-0 rounded-[3px]", off && "opacity-25")} style={{ background: item.color }} />
            <span className="min-w-0 flex-auto truncate">{item.label}</span>
            <span className="flex shrink-0 items-baseline gap-1.5 tabular-nums">
              <span className="font-semibold">{balancesHidden ? "••••" : formatBRL(item.value)}</span>
              <span className="text-caption text-muted-foreground">{Math.round(item.value / categoryTotal * 100)}%</span>
            </span>
          </button>
        </li>; })}</ul>
      </div> : <EmptyState icon={PieChart} compact title="Nada por aqui ainda">As categorias aparecem quando houver despesas realizadas em {selectedMonthName}.</EmptyState>}
    </Card>

    <Card className="overview-recent lg:col-span-7 lg:self-start" title="Últimos lançamentos" titleId="overview-recent-title" icon={ReceiptText} caption={selectedMonthName}
      action={<CardLink onClick={props.onOpenTransactions}>Ver todos</CardLink>}>
      {loading ? <ListSkeleton rows={5} /> : monthTransactions.length === 0
        ? <EmptyState icon={ReceiptText} title={transactions.length === 0 ? "Nenhum lançamento ainda" : "Nenhum lançamento neste mês"} action={<Button variant="primary" onClick={() => props.onNewTransaction("expense")}>Registrar lançamento</Button>}>{transactions.length === 0 ? "Seus lançamentos aparecerão aqui assim que você registrar receitas ou despesas." : `Não há lançamentos em ${selectedMonthName}.`}</EmptyState>
        : <ul className={cn("recent-list", LIST)}>{monthTransactions.slice(0, isDesktop ? 8 : 6).map((item) => {
          const category = categories.find((entry) => entry.id === item.category_id);
          return <li key={item.id} className="flex min-w-0 items-center gap-3 border-t border-border py-2.5 first:border-t-0 first:pt-0">
            <TransactionGlyph kind={item.kind} description={item.description} category={category} />
            <span className="grid min-w-0 flex-1 gap-px">
              <strong className="truncate text-body font-medium text-foreground">{item.description}</strong>
              <small className="truncate text-caption text-muted-foreground">{item.kind === "transfer" ? "Transferência" : category?.name ?? (item.kind === "income" ? "Receita" : "Despesa")} · <span className="tabular-nums">{formatDateBR(item.transaction_date)}</span></small>
            </span>
            <span className="grid justify-items-end gap-[3px]">
              <Money className="text-amount" value={flowCents(item.kind, item.amount)} sign={item.kind === "transfer" ? "never" : "always"} tone={item.kind === "income" ? "positive" : item.kind === "transfer" ? "foreground" : "negative"} masked={balancesHidden} />
              {item.status === "planned" && <Badge tone="warning">Previsto</Badge>}
              {item.status === "cancelled" && <Badge>Cancelado</Badge>}
            </span>
          </li>;
        })}</ul>}
    </Card>

    <div className="overview-side grid min-w-0 content-start gap-3 lg:col-span-5 lg:gap-5">
      <Card className="overview-cards" title="Faturas e cartões" titleId="overview-cards-title" icon={CreditCard}
        action={<CardLink onClick={props.onOpenAccounts}>Gerenciar</CardLink>}>
        {loading ? <SummarySkeleton rows={2} /> : cards.length === 0
          ? <EmptyState icon={CreditCard} compact title="Nenhum cartão" action={<Button variant="secondary" onClick={props.onOpenAccounts}>Adicionar cartão</Button>}>Cadastre um cartão para acompanhar limite, fechamento e vencimento.</EmptyState>
          : <ul className={SUMMARY_LIST}>{cards.map((card) => {
            const used = cardCommittedAmounts[card.id] ?? 0;
            const total = Number(card.credit_limit);
            const available = Math.max(0, total - used);
            const usage = total > 0 ? Math.min(100, used / total * 100) : 0;
            return <li key={card.id} className="grid gap-2">
              <div className={SUMMARY_ROW}><strong className={SUMMARY_TITLE}>{card.name} <small className="text-caption font-normal text-muted-foreground">final {card.last_four}</small></strong><Money className={SUMMARY_VALUE} value={used} tone="foreground" masked={balancesHidden} /></div>
              <ProgressBar value={usage} label={`Limite usado do cartão ${card.name}`} tone={usage >= 90 ? "negative" : usage >= 70 ? "warning" : "accent"} />
              <div className={SUMMARY_META}><span>Disponível <Money value={available} variant="inline" masked={balancesHidden} /></span><span>Fecha dia {card.closing_day} · vence dia {card.due_day}</span></div>
            </li>;
          })}</ul>}
      </Card>

      <Card className="overview-budgets" title="Orçamentos do mês" titleId="overview-budgets-title" icon={PiggyBank}
        action={props.onOpenBudgets && <CardLink onClick={props.onOpenBudgets}>Ajustar</CardLink>}>
        {loading ? <SummarySkeleton rows={2} /> : !isCurrentMonth
          ? <EmptyState icon={PiggyBank} compact title="Orçamentos do mês atual" action={<Button variant="secondary" onClick={() => setSelectedMonthKey(currentMonthKey)}>Voltar ao mês atual</Button>}>Os orçamentos valem para o mês atual — aqui você está vendo {selectedMonthName}.</EmptyState>
          : budgetRows.length === 0
          ? <EmptyState icon={PiggyBank} compact title="Sem limites definidos" action={props.onOpenBudgets && <Button variant="secondary" onClick={props.onOpenBudgets}>Definir orçamento</Button>}>Defina um limite por categoria para ver aqui quanto já foi usado no mês.</EmptyState>
          : <ul className={SUMMARY_LIST}>{budgetRows.slice(0, 5).map((row) => <li key={row.id} className="grid gap-2">
            <div className={SUMMARY_ROW}><strong className={cn(SUMMARY_TITLE, "flex items-center gap-2")}>{row.category && <CategoryIcon category={row.category} size={24} />}<span className="truncate">{row.category?.name ?? "Categoria"}</span></strong><b className={cn(SUMMARY_VALUE, row.ratio > 1 && "text-negative-on-soft")}>{Math.round(row.ratio * 100)}%</b></div>
            <GoalProgress mode="budget" hidePercent current={row.spent} target={row.limit} label={`Uso do orçamento de ${row.category?.name ?? "categoria"}`} format={centsLabel} />
          </li>)}</ul>}
      </Card>

      <Card className="overview-due" title="A pagar este mês" titleId="overview-due-title" icon={CalendarClock} caption={`${selectedMonthName} · previstos`}
        action={<CardLink onClick={props.onOpenTransactions}>Ver todos</CardLink>}>
        {loading ? <SummarySkeleton rows={2} /> : planned.expenseCount === 0
          ? <EmptyState icon={CalendarClock} compact title="Nada previsto">Nenhuma despesa prevista para {selectedMonthName}.</EmptyState>
          : <>
            <div className={SUMMARY_ROW}><strong className={SUMMARY_TITLE}>Total a pagar</strong><Money className={SUMMARY_VALUE} value={planned.expense} masked={balancesHidden} /></div>
            <ul className={cn(LIST, "mt-1")}>{dueItems.slice(0, 5).map((item) => {
              const category = categories.find((entry) => entry.id === item.category_id);
              return <li key={item.id} className="flex min-w-0 items-center gap-3 border-t border-border py-2 first:border-t-0">
                <span className="grid min-w-0 flex-1 gap-px">
                  <strong className="truncate text-body font-medium text-foreground">{item.description}</strong>
                  <small className="truncate text-caption text-muted-foreground">{category?.name ?? "Despesa"} · <span className="tabular-nums">{formatDateBR(item.transaction_date)}</span></small>
                </span>
                <Money className="text-amount" value={Number(decimalToCents(item.amount)) / 100} masked={balancesHidden} />
              </li>;
            })}</ul>
            {planned.expenseCount > 5 && <p className="m-0 mt-1 text-caption text-muted-foreground">+ {planned.expenseCount - 5} {planned.expenseCount - 5 === 1 ? "outro previsto" : "outros previstos"}</p>}
            {planned.incomeCount > 0 && <p className="m-0 mt-2 text-caption text-muted-foreground">A receber: <Money value={planned.income} variant="inline" masked={balancesHidden} /> · {planned.incomeCount} {planned.incomeCount === 1 ? "previsto" : "previstos"}</p>}
          </>}
      </Card>

      <Card className="overview-goals" title="Metas" titleId="overview-goals-title" icon={Target}
        action={<CardLink onClick={props.onOpenGoals}>Ver metas</CardLink>}>
        {loading ? <SummarySkeleton rows={2} /> : goals.length === 0
          ? <EmptyState icon={Target} compact title="Nenhuma meta" action={<Button variant="secondary" onClick={props.onOpenGoals}>Criar meta</Button>}>Crie uma meta e acompanhe as contribuições até o objetivo.</EmptyState>
          : <ul className={SUMMARY_LIST}>{goals.slice(0, 3).map((goal) => {
            const saved = decimalToCents(goal.current_amount);
            const target = decimalToCents(goal.target_amount);
            const percent = target > 0n ? Number((saved * 100n) / target) : 0;
            return <li key={goal.id} className="grid gap-2">
              <div className={SUMMARY_ROW}><strong className={SUMMARY_TITLE}>{goal.name}</strong><b className={SUMMARY_VALUE}>{Math.min(100, percent)}%</b></div>
              <GoalProgress mode="goal" compact current={Number(saved)} target={Number(target)} label={`Progresso da meta ${goal.name}`} format={centsLabel} />
              <div className={SUMMARY_META}><span><Money value={saved} variant="inline" masked={balancesHidden} /> de <Money value={target} variant="inline" masked={balancesHidden} /></span></div>
            </li>;
          })}</ul>}
      </Card>

      <div className="grid grid-cols-2 gap-3">
        {[{ label: "Contas", icon: Landmark, onClick: props.onOpenAccounts }, { label: "Carteira", icon: TrendingUp, onClick: props.onOpenInvestments }].map(({ label, icon: Icon, onClick }) =>
          <button key={label} type="button" onClick={onClick}
            className="flex min-h-12 cursor-pointer items-center gap-2 rounded-card border border-border-soft bg-surface shadow-surface px-4 text-[13px] font-semibold text-foreground transition-colors hover:border-ring">
            <Icon className="text-primary" size={18} strokeWidth={1.75} aria-hidden="true" /><span className="flex-1 text-left">{label}</span><ChevronRight className="text-muted-foreground" size={16} strokeWidth={1.75} aria-hidden="true" />
          </button>)}
      </div>
    </div>
  </section>;
}
