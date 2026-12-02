import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, ChevronRight, Minus, Plus, TrendingUp, Wallet } from "lucide-react";
import type { ReactNode } from "react";
import { Sparkline } from "../../components/ui/sparkline";
import { NumberTicker, Skeleton } from "../../components/ui";
import { formatBRL } from "../../lib/money";
import { formatSignedPercent } from "../../lib/format";
import { cn } from "../../lib/utils";

type Trend = { percent: number; higherIsBetter: boolean } | null;

type OverviewHeroProps = {
  loading: boolean;
  balancesHidden: boolean;
  balance: number;
  accountCount: number;
  monthNet: number;
  income: number;
  expense: number;
  incomeTrend: Trend;
  expenseTrend: Trend;
  balanceSpark: readonly number[] | null;
  investedBrl: number;
  investedUsd: number;
  onOpenInvestments: () => void;
  onNewTransaction: (kind: "income" | "expense" | "transfer") => void;
};

const MASK = "R$ ••••••";

/** Cartão do topo: superfície com brilho esmeralda no canto superior direito. */
const HERO_SURFACE = "grid min-w-0 gap-3 rounded-card border border-border bg-surface bg-[radial-gradient(120%_80%_at_100%_0%,var(--accent-primary-soft)_0%,transparent_60%)] p-4";

/** Variação contra o mês anterior; só aparece quando existe base de comparação. */
function TrendChip({ trend, hidden }: { trend: Trend; hidden: boolean }) {
  if (!trend || hidden) return null;
  const direction = trend.percent > 0 ? "up" : trend.percent < 0 ? "down" : "flat";
  const good = direction === "flat" ? null : (direction === "up") === trend.higherIsBetter;
  return <span className={cn("hero-trend text-[11px] font-semibold tabular-nums", good === null ? "text-muted-foreground" : good ? "text-positive" : "text-negative-on-soft")}>
    {formatSignedPercent(trend.percent)}<span className="sr-only"> vs. mês anterior</span>
  </span>;
}

function HeroStat({ label, tone, icon, value, trend, hidden }: { label: string; tone: "income" | "expense"; icon: ReactNode; value: number; trend: Trend; hidden: boolean }) {
  return <div className={cn("hero-stat grid min-w-0 gap-1", tone === "expense" && "border-l border-border pl-3")}>
    <span className="flex min-w-0 items-center gap-1.5 overflow-hidden text-caption font-medium whitespace-nowrap text-muted-foreground">
      <span className={cn("grid size-5 shrink-0 place-items-center rounded-md", tone === "income" ? "bg-positive-soft text-positive" : "bg-negative-soft text-negative-on-soft")} aria-hidden="true">{icon}</span>
      <span className="min-w-0 truncate">{label}<span className="max-[359.98px]:hidden"> do mês</span></span>
    </span>
    <span className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-1">
      <NumberTicker className="hero-stat-value text-[18px] leading-tight font-bold tracking-[-.01em] whitespace-nowrap text-foreground max-[359.98px]:text-base" value={value} format={formatBRL} masked={hidden} mask={MASK} />
      <TrendChip trend={trend} hidden={hidden} />
    </span>
  </div>;
}

/** Ações rápidas logo abaixo do cartão: despesa, receita e transferência. */
function QuickActions({ onNewTransaction }: { onNewTransaction: OverviewHeroProps["onNewTransaction"] }) {
  const action = "quick-action inline-flex min-h-11 min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-control border border-border bg-surface px-1.5 text-[13px] font-semibold whitespace-nowrap text-foreground transition-colors hover:bg-elevated focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary max-[359.98px]:min-h-[52px] max-[359.98px]:flex-col max-[359.98px]:gap-0.5 max-[359.98px]:px-1 max-[359.98px]:text-caption [&_svg]:shrink-0";
  return <div className="overview-quick-actions grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.3fr)] gap-2 max-[359.98px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.35fr)] max-[359.98px]:gap-1.5" role="group" aria-label="Registrar rapidamente">
    <button type="button" className={action} onClick={() => onNewTransaction("expense")}><Minus className="text-negative-on-soft" size={16} strokeWidth={2} aria-hidden="true" />Despesa</button>
    <button type="button" className={action} onClick={() => onNewTransaction("income")}><Plus className="text-positive" size={16} strokeWidth={2} aria-hidden="true" />Receita</button>
    <button type="button" className={action} onClick={() => onNewTransaction("transfer")}><ArrowLeftRight className="text-secondary-text" size={16} strokeWidth={1.75} aria-hidden="true" />Transferência</button>
  </div>;
}

/** Esqueleto no mesmo formato do cartão real (cabeçalho, saldo, resultado, receitas/despesas e investido). */
function HeroSkeleton() {
  return <div className={cn("overview-hero is-loading", HERO_SURFACE)} aria-hidden="true">
    <div className="flex items-center justify-between gap-2"><Skeleton width={96} height={14} /><Skeleton width={58} height={20} radius={999} /></div>
    <div className="grid gap-1.5"><Skeleton width="62%" height={32} /><Skeleton width={128} height={20} radius={999} /></div>
    <div className="grid grid-cols-2 gap-3 border-t border-border pt-3">
      <div className="grid gap-1.5"><Skeleton width="70%" height={14} /><Skeleton width="85%" height={22} /></div>
      <div className="grid gap-1.5 border-l border-border pl-3"><Skeleton width="70%" height={14} /><Skeleton width="85%" height={22} /></div>
    </div>
    <Skeleton height={44} radius={10} />
  </div>;
}

/**
 * Topo da Visão Geral no mobile (&lt;1024px): um único cartão com saldo, resultado do mês,
 * receitas/despesas lado a lado e o patrimônio investido numa linha que leva à Carteira.
 * Logo abaixo, atalhos para registrar despesa, receita ou transferência.
 */
export function OverviewHero(props: OverviewHeroProps) {
  const { loading, balancesHidden: hidden, balance, accountCount, monthNet } = props;
  if (loading) return <><HeroSkeleton /><QuickActions onNewTransaction={props.onNewTransaction} /></>;

  const netClass = monthNet > 0 ? "bg-positive-soft text-positive" : monthNet < 0 ? "bg-negative-soft text-negative-on-soft" : "bg-elevated text-muted-foreground";
  const netText = hidden ? "••••" : (monthNet > 0 ? "+" : monthNet < 0 ? "−" : "") + formatBRL(Math.abs(monthNet));
  const usd = props.investedUsd > 0 ? (hidden ? "US$ ••••" : new Intl.NumberFormat("pt-BR", { style: "currency", currency: "USD" }).format(props.investedUsd)) : null;
  const hasInvestments = props.investedBrl > 0 || props.investedUsd > 0;

  return <>
    <article className={cn("overview-hero overview-balance", HERO_SURFACE)} aria-labelledby="overview-hero-label">
      <div className="flex min-w-0 items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-caption font-medium text-muted-foreground" id="overview-hero-label"><Wallet className="text-primary" size={16} strokeWidth={1.75} aria-hidden="true" />Saldo atual</span>
        <span className="shrink-0 rounded-pill bg-elevated px-2 py-0.5 text-caption font-medium text-muted-foreground tabular-nums">{accountCount} {accountCount === 1 ? "conta" : "contas"}</span>
      </div>
      <div className="flex min-w-0 items-end justify-between gap-3">
        <div className="grid min-w-0 flex-auto justify-items-start gap-1.5">
          <NumberTicker className="hero-balance overview-balance-value text-[clamp(26px,8vw,30px)] leading-[1.1] font-bold tracking-tight whitespace-nowrap text-foreground" value={balance} format={formatBRL} masked={hidden} mask={MASK} />
          <span className={cn("hero-net inline-flex items-baseline gap-1 rounded-pill px-2 py-0.5 text-caption font-semibold whitespace-nowrap", netClass)}>
            <span className="tabular-nums">{netText}</span><span className="font-medium opacity-85">no mês</span>
          </span>
        </div>
        {!hidden && props.balanceSpark && <Sparkline className="hero-spark mb-1 shrink-0 text-primary max-[374.98px]:hidden" values={props.balanceSpark} label="Resultado acumulado dos últimos meses" width={84} height={36} />}
      </div>
      <div className="grid grid-cols-2 gap-3 border-t border-border pt-3">
        <HeroStat label="Receitas" tone="income" icon={<ArrowDownLeft size={14} strokeWidth={2} />} value={props.income} trend={props.incomeTrend} hidden={hidden} />
        <HeroStat label="Despesas" tone="expense" icon={<ArrowUpRight size={14} strokeWidth={2} />} value={props.expense} trend={props.expenseTrend} hidden={hidden} />
      </div>
      <button type="button" className="hero-invested m-0 flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-control border border-border bg-elevated px-2.5 py-2 text-left text-muted-foreground transition-colors hover:border-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary" onClick={props.onOpenInvestments}>
        <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-secondary-soft text-secondary-text" aria-hidden="true"><TrendingUp size={16} strokeWidth={1.75} /></span>
        <span className="grid min-w-0 flex-auto text-caption font-medium">Patrimônio investido{usd && <small className="text-[11px] font-normal text-muted-foreground tabular-nums">{usd} em USD</small>}</span>
        {hasInvestments
          ? <b className="shrink-0 text-body font-semibold text-foreground tabular-nums">{hidden ? MASK : formatBRL(props.investedBrl)}</b>
          : <span className="shrink-0 text-caption font-semibold text-primary">Adicionar</span>}
        <ChevronRight size={16} strokeWidth={1.75} aria-hidden="true" />
      </button>
    </article>
    <QuickActions onNewTransaction={props.onNewTransaction} />
  </>;
}
