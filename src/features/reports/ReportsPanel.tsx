import { BarChart3 } from "lucide-react";
import type { CategoryRow, TransactionRow } from "../../types/app";
import { expensesByCategory, monthKeyOf, monthTotals } from "../../lib/finance-metrics";
import { Card, EmptyState, InfoTip, ProgressBar } from "../../components/ui";
import { cn } from "../../lib/utils";

type ReportsPanelProps = {
  hidden: boolean;
  currentDate: string;
  transactions: readonly TransactionRow[];
  categories: readonly CategoryRow[];
};

const currency = (value: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);

/** Valor de um indicador: nunca quebra ("R$ 10.300," / "00"); a fonte encolhe com a largura do cartão. */
function Metric({ label, value, tone, className }: { label: string; value: number; tone?: "income" | "expense"; className?: string }) {
  return <article className={cn("@container grid min-w-0 gap-0.5 rounded-card border border-border-soft bg-background p-4", className)}>
    <span className="text-caption font-medium text-muted-foreground">{label}</span>
    <strong className={cn("text-[clamp(15px,12.5cqi,22px)] leading-tight font-bold tracking-tight whitespace-nowrap tabular-nums",
      tone === "income" ? "text-positive" : tone === "expense" ? "text-negative-on-soft" : value < 0 ? "text-negative-on-soft" : "text-foreground")}>{currency(value)}</strong>
  </article>;
}

/** Relatório mensal: somente lançamentos realizados no mês atual. */
export function ReportsPanel({ hidden, currentDate, transactions, categories }: ReportsPanelProps) {
  const monthKey = monthKeyOf(currentDate);
  const { income, expense, net } = monthTotals(transactions, monthKey);
  const byCategory = expensesByCategory(transactions, categories, monthKey);
  const categoryTotal = byCategory.reduce((sum, item) => sum + item.amount, 0);
  const monthLabel = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" }).format(new Date(currentDate + "T12:00:00"));
  return <section className="reports-panel grid min-w-0 gap-4 lg:gap-5" id="conta-relatorios" hidden={hidden} aria-labelledby="reports-title">
    <header className="grid gap-1">
      <h2 id="reports-title" className="m-0 flex items-center gap-1 text-section font-semibold tracking-tight text-foreground">
        Relatório mensal
        <InfoTip label="Sobre o relatório">Só entram lançamentos realizados; previstos ficam de fora. É informativo e não substitui extrato bancário ou documento fiscal.</InfoTip>
      </h2>
      <p className="m-0 text-[13px] text-muted-foreground first-letter:uppercase">{monthLabel} · lançamentos realizados</p>
    </header>
    <div className="report-metrics grid grid-cols-2 gap-3 md:grid-cols-3">
      <Metric label="Receitas" value={income} tone="income" />
      <Metric label="Despesas" value={expense} tone="expense" />
      <Metric label="Resultado" value={net} className="col-span-2 md:col-span-1" />
    </div>
    <Card className="report-categories bg-background" title="Despesas por categoria" titleId="report-categories-title" icon={BarChart3}
      caption={`${byCategory.length} com movimento`}>
      {byCategory.length ? <ul className="m-0 grid list-none p-0">{byCategory.map((item) => {
        const share = categoryTotal > 0 ? item.amount / categoryTotal * 100 : 0;
        return <li key={item.id} className="grid gap-1.5 border-t border-border py-3 first:border-t-0 first:pt-0 last:pb-0">
          <div className="flex min-w-0 items-baseline justify-between gap-3 text-[13px]">
            <strong className="min-w-0 truncate font-medium text-foreground">{item.name}</strong>
            <span className="shrink-0 whitespace-nowrap text-muted-foreground tabular-nums">{Math.round(share)}% · <b className="font-semibold text-foreground">{currency(item.amount)}</b></span>
          </div>
          <ProgressBar value={share} label={`Participação de ${item.name} nas despesas`} />
        </li>;
      })}</ul> : <EmptyState icon={BarChart3} compact>Ainda não há despesas realizadas por categoria neste mês.</EmptyState>}
    </Card>
  </section>;
}
