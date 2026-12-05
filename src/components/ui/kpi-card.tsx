import type { ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight, type LucideIcon } from "lucide-react";
import { formatSignedPercent } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Sparkline } from "./sparkline";

type Trend = {
  /** Variação percentual já calculada a partir de dados reais. */
  percent: number;
  /** Quando subir é bom (receita, saldo) ou ruim (despesa). */
  higherIsBetter: boolean;
  caption: string;
};

type KpiCardProps = {
  label: string;
  value: ReactNode;
  icon?: LucideIcon;
  trend?: Trend | null;
  hint?: ReactNode;
  action?: ReactNode;
  className?: string;
  valueClassName?: string;
  /** Série dos últimos meses para a minilinha de tendência (null/undefined = sem minilinha). */
  spark?: readonly number[] | null;
  sparkTone?: "income" | "expense" | "neutral";
  sparkLabel?: string;
  /** Destaca o ícone com a cor principal (cartão de saldo). */
  highlight?: boolean;
};

/** Indicador principal: rótulo, valor em destaque (28–32px), variação e dica. */
export function KpiCard({ label, value, icon: Icon, trend, hint, action, className, valueClassName, spark, sparkTone = "neutral", sparkLabel, highlight }: KpiCardProps) {
  const direction = trend ? (trend.percent > 0 ? "up" : trend.percent < 0 ? "down" : "flat") : null;
  const good = trend && direction !== "flat" ? (direction === "up") === trend.higherIsBetter : null;
  return <article className={cn("kpi-card grid min-w-0 content-start gap-2 rounded-card border border-border-soft bg-card shadow-surface p-5 @container", className)}>
    <div className="flex items-center justify-between gap-2">
      <span className="min-w-0 truncate text-caption font-medium text-muted-foreground">{label}</span>
      {action ?? (Icon && <span className={cn("grid size-8 shrink-0 place-items-center rounded-control", highlight ? "bg-primary-soft text-primary" : "bg-elevated text-muted-foreground")} aria-hidden="true"><Icon size={18} strokeWidth={1.75} /></span>)}
    </div>
    <strong className={cn("text-[clamp(24px,12cqi,30px)] leading-[1.15] font-semibold tracking-tight whitespace-nowrap text-foreground tabular-nums", valueClassName)}>{value}</strong>
    <div className={cn("flex min-h-[22px] items-center gap-1.5 text-caption font-medium text-muted-foreground", spark && spark.length > 1 ? "flex-nowrap items-end" : "flex-wrap")}>
      {trend && <span className={cn("inline-flex items-center gap-0.5 rounded-pill px-1.5 py-0.5 font-semibold tabular-nums", good === null ? "bg-elevated text-muted-foreground" : good ? "bg-positive-soft text-positive" : "bg-negative-soft text-negative-on-soft")}>
        {direction === "up" ? <ArrowUpRight size={14} strokeWidth={1.75} aria-hidden="true" /> : direction === "down" ? <ArrowDownRight size={14} strokeWidth={1.75} aria-hidden="true" /> : null}
        {formatSignedPercent(trend.percent)}
        <span className="sr-only"> {trend.caption}</span>
      </span>}
      {trend && <span className="min-w-0 flex-1 truncate" aria-hidden="true">{trend.caption}</span>}
      {!trend && hint && <span className="min-w-0 flex-1 [&_b]:font-semibold">{hint}</span>}
      {spark && spark.length > 1 && <Sparkline className="ml-auto shrink-0 opacity-85" values={spark} tone={sparkTone} width={72} height={24} label={sparkLabel ?? `Tendência de ${label.toLowerCase()}`} />}
    </div>
  </article>;
}
