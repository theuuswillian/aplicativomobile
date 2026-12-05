import type { CSSProperties, HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

type SkeletonProps = HTMLAttributes<HTMLSpanElement> & {
  width?: number | string;
  height?: number | string;
  radius?: number;
};

/** Bloco de carregamento com brilho. Decorativo: o estado é anunciado por quem o usa (aria-busy). */
export function Skeleton({ width, height, radius, className, style, ...props }: SkeletonProps) {
  const sized: CSSProperties = { width: width ?? (className ? undefined : "100%"), height: height ?? (className ? undefined : 14), borderRadius: radius, ...style };
  return <span data-slot="skeleton" className={cn("block rounded-lg skeleton-shimmer", className)} style={sized} aria-hidden="true" {...props} />;
}

/** Cartão de KPI em carregamento, no formato do cartão real. */
export function KpiSkeleton({ className }: { className?: string }) {
  return <div className={cn("kpi-card grid content-start gap-3 rounded-card border border-border-soft bg-card shadow-surface p-5", className)} aria-hidden="true">
    <div className="flex items-center justify-between"><Skeleton width="45%" height={12} /><Skeleton width={32} height={32} radius={10} /></div>
    <Skeleton width="70%" height={30} />
    <Skeleton width="55%" height={12} />
  </div>;
}

/** Linhas de lista em carregamento (ícone, duas linhas de texto e valor). */
export function ListSkeleton({ rows = 4, className }: { rows?: number; className?: string }) {
  return <div className={cn("grid gap-3", className)} aria-hidden="true">
    {Array.from({ length: rows }, (_, index) => <div className="flex items-center gap-3" key={index}>
      <Skeleton width={36} height={36} radius={10} />
      <span className="grid flex-1 gap-1.5"><Skeleton width="60%" height={12} /><Skeleton width="35%" height={10} /></span>
      <Skeleton width={72} height={12} />
    </div>)}
  </div>;
}
