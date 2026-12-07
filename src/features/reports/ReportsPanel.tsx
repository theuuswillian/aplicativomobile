import { useState } from "react";
import { ArrowDownLeft, ArrowUpRight, BarChart3, ChevronLeft, ChevronRight, PieChart, Scale } from "lucide-react";
import type { CategoryRow, TransactionRow } from "../../types/app";
import { categoryComparison, monthKeyOf, monthLabel, monthlyFlow, monthTotals, nextMonthKey, percentChange, previousMonthKey, trendSeries, type CategoryComparison } from "../../lib/finance-metrics";
import { formatBRL } from "../../lib/money";
import { formatCompactCurrency, formatSignedPercent } from "../../lib/format";
import { isIsoMonth } from "../../lib/date";
import { Card, EmptyState, InfoTip, KpiCard, Money, ProgressBar, Tabs, TabsList, TabsTrigger } from "../../components/ui";
import { CategoryIcon } from "../../components/categories/CategoryIcon";
import { CashflowChart } from "../../components/charts/CashflowChart";
import { DonutChart } from "../../components/charts/DonutChart";
import { CHART_PALETTE } from "../../components/charts/palette";
import { cn } from "../../lib/utils";

type ReportsPanelProps = {
  hidden: boolean;
  currentDate: string;
  transactions: readonly TransactionRow[];
  categories: readonly CategoryRow[];
};

type FlowRange = "6" | "12";

/** Seletor do mês do relatório: anterior/próximo sem sair da tela, volta ao mês atual e salto direto. */
function MonthSelector({ selected, current, onSelect }: { selected: string; current: string; onSelect: (key: string) => void }) {
  const isCurrent = selected === current;
  const stepButton = "inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-control border border-border bg-surface text-foreground transition-colors hover:bg-elevated disabled:cursor-default disabled:opacity-40";
  return <div className="report-month flex min-w-0 flex-wrap items-center gap-2 rounded-card border border-border-soft bg-surface px-2 py-2 shadow-surface" role="group" aria-label="Mês do relatório">
    <button type="button" className={stepButton} onClick={() => onSelect(previousMonthKey(selected))} aria-label="Mês anterior"><ChevronLeft size={18} strokeWidth={1.75} aria-hidden="true" /></button>
    <span className="min-w-0 flex-1 text-center text-body font-semibold text-foreground" aria-live="polite">{monthLabel(selected)}</span>
    <button type="button" className={stepButton} onClick={() => onSelect(nextMonthKey(selected))} disabled={isCurrent} aria-label="Próximo mês"><ChevronRight size={18} strokeWidth={1.75} aria-hidden="true" /></button>
    <input type="month" className="min-h-11 shrink-0 rounded-control border border-border bg-surface px-2 text-[13px] font-medium text-foreground" value={selected} max={current}
      onChange={(event) => { if (isIsoMonth(event.target.value) && event.target.value <= current) onSelect(event.target.value); }} aria-label="Ir para um mês" />
    {isCurrent
      ? <span className="shrink-0 rounded-pill bg-positive-soft px-2 py-1 text-caption font-semibold text-positive">Mês atual</span>
      : <button type="button" className="inline-flex min-h-11 shrink-0 cursor-pointer items-center rounded-control border-0 bg-transparent px-2 text-[13px] font-semibold text-primary hover:text-primary-hover" onClick={() => onSelect(current)}>Voltar ao mês atual</button>}
  </div>;
}

/** Variação em R$ e % contra o mês anterior, com o sentido (bom/ruim) conforme o contexto. */
function Delta({ delta, percent, previous, higherIsBetter }: { delta: number; percent: number | null; previous: number; higherIsBetter: boolean }) {
  if (delta === 0) return <span className="text-muted-foreground">Sem variação vs. mês anterior</span>;
  const good = (delta > 0) === higherIsBetter;
  const tone = good ? "positive" : "negative";
  return <span className={cn("inline-flex flex-wrap items-center gap-x-1 tabular-nums", good ? "text-positive" : "text-negative-on-soft")}>
    <Money value={delta} variant="inline" sign="always" tone={tone} />
    {percent !== null
      ? <span>({formatSignedPercent(percent)})</span>
      : previous === 0
        ? <span>· mês anterior sem movimento</span>
        : null}
    <span className="text-muted-foreground">vs. mês anterior</span>
  </span>;
}

/** Linha de categoria com participação no total, barra e variação contra o mês anterior. */
function CategoryComparisonRow({ item, total, kind }: { item: CategoryComparison; total: number; kind: "income" | "expense" }) {
  const share = total > 0 ? item.current / total * 100 : 0;
  return <li className="grid gap-1.5 border-t border-border py-3 first:border-t-0 first:pt-0 last:pb-0">
    <div className="flex min-w-0 items-center gap-2.5">
      <CategoryIcon category={{ name: item.name, kind, icon: item.icon, color: null }} size={28} />
      <strong className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground">{item.name}</strong>
      <span className="shrink-0 whitespace-nowrap text-[13px] text-muted-foreground tabular-nums">{Math.round(share)}% · <b className="font-semibold text-foreground">{formatBRL(item.current)}</b></span>
    </div>
    <ProgressBar value={share} label={`Participação de ${item.name} nas ${kind === "income" ? "receitas" : "despesas"}`} />
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-caption text-muted-foreground tabular-nums">
      <span>Mês anterior {formatBRL(item.previous)}</span>
      <Delta delta={item.delta} percent={item.percent} previous={item.previous} higherIsBetter={kind === "income"} />
    </div>
  </li>;
}

/** Relatório mensal: resumo executivo, comparativo com o mês anterior, gráficos e detalhe por categoria. Somente lançamentos realizados. */
export function ReportsPanel({ hidden, currentDate, transactions, categories }: ReportsPanelProps) {
  const currentMonthKey = monthKeyOf(currentDate);
  // O mês exibido começa no atual e só muda pelo seletor; tudo na tela segue o mês selecionado.
  const [selectedMonthKey, setSelectedMonthKey] = useState(currentMonthKey);
  const selectedMonthDate = `${selectedMonthKey}-01`;
  const selectedMonthName = monthLabel(selectedMonthKey);
  const current = monthTotals(transactions, selectedMonthKey);
  const previous = monthTotals(transactions, previousMonthKey(selectedMonthKey));
  const flow = monthlyFlow(transactions, selectedMonthDate, 6);
  const [flowRange, setFlowRange] = useState<FlowRange>("6");
  const chartFlow = flowRange === "12" ? monthlyFlow(transactions, selectedMonthDate, 12) : flow;
  const flowHasData = chartFlow.some((point) => point.income > 0 || point.expense > 0);
  const incomeTrend = percentChange(current.income, previous.income);
  const expenseTrend = percentChange(current.expense, previous.expense);
  const netTrend = percentChange(current.net, previous.net);
  // Minilinhas só com 3+ meses de movimento; com pouca história elas mais confundem do que informam.
  const flowActivity = flow.map((point) => point.income + point.expense);
  const incomeSpark = trendSeries(flow.map((point) => point.income));
  const expenseSpark = trendSeries(flow.map((point) => point.expense));
  const netSpark = trendSeries(flow.map((point) => point.income - point.expense), flowActivity);
  const expenseComparison = categoryComparison(transactions, categories, selectedMonthKey, "expense");
  const incomeComparison = categoryComparison(transactions, categories, selectedMonthKey, "income");
  const expenseTotal = expenseComparison.reduce((sum, item) => sum + item.current, 0);
  const incomeTotal = incomeComparison.reduce((sum, item) => sum + item.current, 0);
  const expenseRows = expenseComparison.filter((item) => item.current > 0);
  const topExpenses = expenseRows.slice(0, 5);
  const otherExpenses = expenseRows.slice(5).reduce((sum, item) => sum + item.current, 0);
  const donutRows = [...topExpenses.map((item) => ({ key: item.id, label: item.name, value: item.current })), ...(otherExpenses > 0 ? [{ key: "outras", label: "Outras", value: otherExpenses }] : [])]
    .map((item, index) => ({ ...item, color: CHART_PALETTE[index % CHART_PALETTE.length] }));
  const totalsRows = [
    { key: "income", label: "Receitas", current: current.income, previous: previous.income, higherIsBetter: true },
    { key: "expense", label: "Despesas", current: current.expense, previous: previous.expense, higherIsBetter: false },
    { key: "net", label: "Resultado", current: current.net, previous: previous.net, higherIsBetter: true },
  ];
  return <section className="reports-panel grid min-w-0 gap-4 lg:gap-5" id="conta-relatorios" hidden={hidden} aria-labelledby="reports-title">
    <header className="grid gap-1">
      <h2 id="reports-title" className="m-0 flex items-center gap-1 text-section font-semibold tracking-tight text-foreground">
        Relatório mensal
        <InfoTip label="Sobre o relatório">Só entram lançamentos realizados; previstos ficam de fora. É informativo e não substitui extrato bancário ou documento fiscal.</InfoTip>
      </h2>
      <p className="m-0 text-[13px] text-muted-foreground">{selectedMonthName} · lançamentos realizados</p>
    </header>
    <MonthSelector selected={selectedMonthKey} current={currentMonthKey} onSelect={setSelectedMonthKey} />
    <div className="report-metrics grid gap-3 md:grid-cols-3" aria-label="Resumo executivo">
      <KpiCard label="Receitas do mês" icon={ArrowDownLeft}
        value={<Money value={current.income} tone="positive" animate />}
        trend={incomeTrend !== null ? { percent: incomeTrend, higherIsBetter: true, caption: "vs. mês anterior" } : null}
        spark={incomeSpark} sparkTone="income" sparkLabel="Receitas dos últimos meses" />
      <KpiCard label="Despesas do mês" icon={ArrowUpRight}
        value={<Money value={current.expense} tone="negative" animate />}
        trend={expenseTrend !== null ? { percent: expenseTrend, higherIsBetter: false, caption: "vs. mês anterior" } : null}
        spark={expenseSpark} sparkTone="expense" sparkLabel="Despesas dos últimos meses" />
      <KpiCard label="Resultado do mês" icon={Scale}
        value={<Money value={current.net} sign="always" tone={current.net >= 0 ? "positive" : "negative"} animate />}
        trend={netTrend !== null ? { percent: netTrend, higherIsBetter: true, caption: "vs. mês anterior" } : null}
        spark={netSpark} sparkLabel="Resultado dos últimos meses" />
    </div>
    <Card className="report-comparison bg-background" title="Comparativo com o mês anterior" titleId="report-comparison-title" icon={Scale}
      caption={`${monthLabel(previousMonthKey(selectedMonthKey))} → ${selectedMonthName}`}>
      <ul className="m-0 grid list-none p-0">{totalsRows.map((row) => {
        const delta = row.current - row.previous;
        return <li key={row.key} className="grid gap-1 border-t border-border py-3 first:border-t-0 first:pt-0 last:pb-0">
          <div className="flex min-w-0 items-baseline justify-between gap-3">
            <strong className="min-w-0 truncate text-[13px] font-medium text-foreground">{row.label}</strong>
            <Money className="shrink-0 text-amount" value={row.current} tone={row.key === "net" ? (row.current >= 0 ? "positive" : "negative") : row.key === "income" ? "positive" : "negative"} />
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-caption text-muted-foreground tabular-nums">
            <span>Mês anterior {formatBRL(row.previous)}</span>
            <Delta delta={delta} percent={percentChange(row.current, row.previous)} previous={row.previous} higherIsBetter={row.higherIsBetter} />
          </div>
        </li>;
      })}</ul>
    </Card>
    <Card className="report-flow bg-background" title="Evolução mensal" titleId="report-flow-title" icon={BarChart3} caption={`Receitas e despesas realizadas · ${flowRange} meses`}
      action={<Tabs value={flowRange} onValueChange={(value) => setFlowRange(value as FlowRange)} className="-mt-1 justify-self-end">
        <TabsList aria-label="Período da evolução mensal">
          <TabsTrigger value="6">6 meses</TabsTrigger>
          <TabsTrigger value="12">12 meses</TabsTrigger>
        </TabsList>
      </Tabs>}>
      {flowHasData
        ? <CashflowChart key={flowRange} data={chartFlow} hidden={false} />
        : <EmptyState icon={BarChart3} title="Sem movimentação realizada">O gráfico aparece quando houver receitas ou despesas realizadas.</EmptyState>}
    </Card>
    <div className="grid min-w-0 gap-4 lg:grid-cols-2 lg:gap-5">
      <Card className="report-categories bg-background" title="Despesas por categoria" titleId="report-categories-title" icon={PieChart}
        caption={`${expenseRows.length} com movimento · ${selectedMonthName}`}>
        {expenseComparison.length ? <>
          {expenseTotal > 0 && <div className="grid justify-items-center">
            <DonutChart segments={donutRows} label={`Despesas de ${selectedMonthName} por categoria, total ${formatBRL(expenseTotal)}`}
              centerValue={formatCompactCurrency(expenseTotal)} centerCaption="no mês" size={148} thickness={18} />
          </div>}
          <ul className="m-0 grid list-none p-0">{expenseComparison.map((item) => <CategoryComparisonRow key={item.id} item={item} total={expenseTotal} kind="expense" />)}</ul>
        </> : <EmptyState icon={PieChart} compact>Ainda não há despesas realizadas por categoria em {selectedMonthName}.</EmptyState>}
      </Card>
      <Card className="report-income-categories bg-background" title="Receitas por categoria" titleId="report-income-categories-title" icon={ArrowDownLeft}
        caption={`${incomeComparison.filter((item) => item.current > 0).length} com movimento · ${selectedMonthName}`}>
        {incomeComparison.length ? <ul className="m-0 grid list-none p-0">{incomeComparison.map((item) => <CategoryComparisonRow key={item.id} item={item} total={incomeTotal} kind="income" />)}</ul>
          : <EmptyState icon={ArrowDownLeft} compact>Ainda não há receitas realizadas por categoria em {selectedMonthName}.</EmptyState>}
      </Card>
    </div>
  </section>;
}
