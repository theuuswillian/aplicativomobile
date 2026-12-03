import { useEffect, useState } from "react";
import { PartyPopper } from "lucide-react";
import { progressPercent, progressState, projectCompletionMonth, type ProgressMode } from "../../lib/progress";
import { cn } from "@/lib/utils";

type GoalProgressProps = {
  mode: ProgressMode;
  /** Valores em centavos. */
  current: number;
  target: number;
  label: string;
  format: (cents: number) => string;
  /** Contribuição mensal (centavos) para prever a conclusão de metas. */
  monthly?: number;
  today?: string;
  compact?: boolean;
  /** Texto do restante (ex.: "/mês" em metas de renda). */
  remainingSuffix?: string;
  /** Esconde o percentual quando ele já aparece ao lado do título. */
  hidePercent?: boolean;
};

const monthLabel = (yyyyMm: string) => new Date(`${yyyyMm}-01T12:00:00`).toLocaleDateString("pt-BR", { month: "short", year: "numeric" }).replace(".", "");

/**
 * Barra de progresso animada com marcas em 25/50/75/100%.
 * Metas: índigo → esmeralda, estado de conquista em 100%. Orçamentos: âmbar acima de 80%, vermelho acima de 100%.
 */
export function GoalProgress({ mode, current, target, label, format, monthly, today, compact, remainingSuffix = "", hidePercent }: GoalProgressProps) {
  const percent = progressPercent(current, target);
  const state = progressState(mode, percent);
  const [mounted, setMounted] = useState(false);
  useEffect(() => { const frame = window.requestAnimationFrame(() => setMounted(true)); return () => window.cancelAnimationFrame(frame); }, []);
  const width = mounted ? Math.min(100, percent) : 0;
  const remaining = Math.max(0, target - current);
  const projection = mode === "goal" && monthly && today ? projectCompletionMonth(current, target, monthly, today) : null;
  const shown = Math.floor(percent);

  let caption: string;
  if (mode === "goal") caption = state === "reached" ? "Meta alcançada!" : `Faltam ${format(remaining)}${remainingSuffix}`;
  else caption = state === "over" ? `Estourou ${format(current - target)}` : `Restam ${format(remaining)}`;

  const fill = state === "over" ? "bg-negative" : state === "warning" ? "bg-warning" : state === "reached" ? "bg-primary shadow-[0_0_12px_var(--accent-primary-soft)]" : mode === "budget" ? "bg-primary" : "bg-linear-to-r from-secondary to-primary";
  const captionTone = state === "reached" ? "text-primary" : state === "warning" ? "text-warning" : state === "over" ? "text-negative-on-soft" : "text-muted-foreground";
  return <div className="grid min-w-0 gap-1.5" data-state={state}>
    <div className={cn("relative overflow-hidden rounded-pill bg-elevated", compact ? "h-1.5" : "h-2.5")} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round(percent))} aria-valuetext={`${shown}% · ${caption}`}>
      <span className={cn("absolute inset-y-0 left-0 block rounded-[inherit] transition-[width,background-color] duration-[900ms,200ms] ease-out-soft motion-reduce:transition-none", fill)} style={{ width: `${width}%` }} />
      {[25, 50, 75].map((tick) => <i key={tick} className={cn("absolute inset-y-0.5 -ml-px w-0.5 rounded-[1px]", percent >= tick ? "bg-foreground/35" : "bg-border")} style={{ left: `${tick}%` }} aria-hidden="true" />)}
    </div>
    {!compact && <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 text-caption">
      <span className={cn("inline-flex items-center gap-1 font-semibold tabular-nums", state === "reached" ? "text-primary" : "text-foreground")}>{state === "reached" && <PartyPopper size={14} strokeWidth={1.9} aria-hidden="true" className="animate-celebrate motion-reduce:animate-none" />}{hidePercent ? (state === "reached" ? "Conquistada" : "") : `${shown}%`}</span>
      <span className={cn("tabular-nums", captionTone)}>{caption}{projection ? ` · previsão ${monthLabel(projection)}` : ""}</span>
    </div>}
  </div>;
}
