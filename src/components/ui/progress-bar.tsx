import { cn } from "@/lib/utils";

type ProgressTone = "accent" | "secondary" | "warning" | "negative";

const FILL: Record<ProgressTone, string> = {
  accent: "bg-primary",
  secondary: "bg-secondary",
  warning: "bg-warning",
  negative: "bg-negative",
};

/** Barra de progresso acessível (0–100). */
export function ProgressBar({ value, label, tone = "accent", className }: { value: number; label: string; tone?: ProgressTone; className?: string }) {
  const clamped = Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;
  return <div className={cn("h-1.5 w-full overflow-hidden rounded-pill bg-elevated", className)} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(clamped)}>
    <span className={cn("block h-full rounded-[inherit] transition-[width] duration-300 ease-out", FILL[tone])} style={{ width: clamped + "%" }} />
  </div>;
}
