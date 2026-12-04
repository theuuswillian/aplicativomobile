import { useEffect, useRef, useState } from "react";
import { formatBRL } from "../../lib/money";
import { formatCompactCurrency } from "../../lib/format";
import type { MonthlyFlowPoint } from "../../lib/finance-metrics";
import { cn } from "@/lib/utils";
import { Money } from "@/components/ui/money";

type CashflowChartProps = {
  data: readonly MonthlyFlowPoint[];
  hidden: boolean;
  height?: number;
};

const PAD = { top: 12, right: 8, bottom: 28, left: 68 };
const AXIS = "fill-muted-foreground text-[12px] font-medium tabular-nums";
const AXIS_VALUE = "fill-muted-foreground font-mono text-[11px] font-medium tabular-nums tracking-[-0.02em]";
const BAR = "origin-bottom animate-bar-grow transition-opacity duration-150 [transform-box:fill-box] motion-reduce:animate-none";
const SWATCH = "inline-block size-2 shrink-0 rounded-[3px] transition-opacity duration-150";
const TOOLTIP_ROW = "flex items-center gap-1.5";
const TOOLTIP_VALUE = "ml-auto text-foreground";

function niceMax(value: number): number {
  if (value <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 2.5, 5, 10].find((candidate) => candidate * magnitude >= value) ?? 10;
  return step * magnitude;
}

/** Receitas x despesas realizadas por mês, em SVG: dica por mouse/toque/teclado, legenda que liga/desliga séries e animação de entrada. */
export function CashflowChart({ data, hidden, height = 220 }: CashflowChartProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(560);
  const [active, setActive] = useState<number | null>(null);
  const [visible, setVisible] = useState({ income: true, expense: true });
  const toggle = (series: "income" | "expense") => setVisible((current) => {
    const next = { ...current, [series]: !current[series] };
    return next.income || next.expense ? next : current; // mantém ao menos uma série visível
  });

  useEffect(() => {
    const element = wrapperRef.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, Math.floor(entry.contentRect.width))));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const max = niceMax(Math.max(0, ...data.flatMap((point) => [visible.income ? point.income : 0, visible.expense ? point.expense : 0])));
  const innerWidth = width - PAD.left - PAD.right;
  const innerHeight = height - PAD.top - PAD.bottom;
  const groupWidth = innerWidth / Math.max(1, data.length);
  const barWidth = Math.max(6, Math.min(18, groupWidth * 0.24));
  const gap = 4;
  const y = (value: number) => PAD.top + innerHeight - (value / max) * innerHeight;
  const ticks = [0, max / 2, max];
  const money = (value: number) => hidden ? "R$ ••••" : formatBRL(value);
  const activePoint = active === null ? null : data[active];
  const tooltipLeft = active === null ? 0 : Math.min(Math.max(PAD.left + groupWidth * active + groupWidth / 2, 90), width - 90);

  return <div className="relative w-full min-w-0 overflow-hidden" ref={wrapperRef} onMouseLeave={() => setActive(null)}>
    <svg width={width} height={height} role="group" aria-label="Receitas e despesas realizadas nos últimos meses" className="block max-w-full overflow-visible">
      {ticks.map((tick) => <g key={tick} aria-hidden="true">
        <line x1={PAD.left} x2={width - PAD.right} y1={y(tick)} y2={y(tick)} className={tick === 0 ? "stroke-border [stroke-width:1]" : "stroke-chart-grid [stroke-dasharray:2_4] [stroke-width:1]"} />
        {!hidden && <text x={PAD.left - 8} y={y(tick)} dy="0.32em" textAnchor="end" className={AXIS_VALUE}>{formatCompactCurrency(tick)}</text>}
      </g>)}
      {data.map((point, index) => {
        const center = PAD.left + groupWidth * index + groupWidth / 2;
        const incomeHeight = Math.max(point.income > 0 ? 3 : 0, y(0) - y(point.income));
        const expenseHeight = Math.max(point.expense > 0 ? 3 : 0, y(0) - y(point.expense));
        const label = `${point.label}: receitas ${money(point.income)}, despesas ${money(point.expense)}`;
        return <g key={point.key} role="img" aria-label={label} tabIndex={0} className="group/column cursor-pointer outline-none"
          onMouseEnter={() => setActive(index)} onFocus={() => setActive(index)} onBlur={() => setActive(null)} onClick={() => setActive(active === index ? null : index)}>
          <rect x={center - groupWidth / 2} y={PAD.top} width={groupWidth} height={innerHeight} className={cn("fill-transparent group-focus-visible/column:stroke-focus group-focus-visible/column:[stroke-width:2]", active === index && "fill-elevated")} />
          {visible.income && <rect x={visible.expense ? center - barWidth - gap / 2 : center - barWidth / 2} y={y(0) - incomeHeight} width={barWidth} height={incomeHeight} rx={Math.min(4, barWidth / 2)} className={cn(BAR, "fill-chart-income")} style={{ animationDelay: `${index * 50}ms` }} />}
          {visible.expense && <rect x={visible.income ? center + gap / 2 : center - barWidth / 2} y={y(0) - expenseHeight} width={barWidth} height={expenseHeight} rx={Math.min(4, barWidth / 2)} className={cn(BAR, "fill-chart-expense")} style={{ animationDelay: `${index * 50 + 25}ms` }} />}
          <text x={center} y={height - 8} textAnchor="middle" className={cn(AXIS, "capitalize")}>{point.label}</text>
        </g>;
      })}
    </svg>
    {activePoint && <div className="pointer-events-none absolute top-1 z-[2] grid min-w-[168px] -translate-x-1/2 gap-1 rounded-control border border-border bg-elevated px-3 py-2.5 text-caption text-muted-foreground shadow-overlay" style={{ left: tooltipLeft }} aria-hidden="true">
      <strong className="text-[13px] capitalize text-foreground">{activePoint.label}</strong>
      {visible.income && <span className={TOOLTIP_ROW}><i className={cn(SWATCH, "bg-chart-income")} />Receitas <Money className={TOOLTIP_VALUE} value={activePoint.income} masked={hidden} /></span>}
      {visible.expense && <span className={TOOLTIP_ROW}><i className={cn(SWATCH, "bg-chart-expense")} />Despesas <Money className={TOOLTIP_VALUE} value={activePoint.expense} masked={hidden} /></span>}
      <span className={cn(TOOLTIP_ROW, "border-t border-border pt-1")}>Resultado <Money className="ml-auto" value={activePoint.income - activePoint.expense} tone="auto" masked={hidden} /></span>
    </div>}
    <div className="flex flex-wrap gap-4 text-caption font-medium text-muted-foreground" role="group" aria-label="Séries do gráfico">
      {(["income", "expense"] as const).map((series) => <button key={series} type="button" aria-pressed={visible[series]} onClick={() => toggle(series)}
        className={cn("inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-pill border border-transparent bg-transparent px-2 text-caption text-muted-foreground transition-[opacity,background-color] duration-150 hover:bg-elevated lg:min-h-8", !visible[series] && "line-through")}>
        <i className={cn(SWATCH, series === "income" ? "bg-chart-income" : "bg-chart-expense", !visible[series] && "opacity-25")} />{series === "income" ? "Receitas" : "Despesas"}
      </button>)}
    </div>
  </div>;
}
