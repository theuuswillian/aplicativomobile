import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type EmptyStateProps = {
  icon?: LucideIcon;
  title?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
  className?: string;
};

/** Estado vazio com ícone, título, explicação e ação opcional. */
export function EmptyState({ icon: Icon, title, children, action, compact, className }: EmptyStateProps) {
  return <div data-slot="empty-state" className={cn("empty-state grid content-center justify-items-center gap-2 rounded-card border border-dashed border-border text-center text-[13px] text-muted-foreground", compact ? "px-4 py-5" : "px-4 py-6", className)}>
    {Icon && <span className="grid size-10 place-items-center rounded-full bg-elevated text-muted-foreground" aria-hidden="true"><Icon size={20} strokeWidth={1.75} /></span>}
    {title && <strong className="text-sm font-semibold text-foreground">{title}</strong>}
    {children && <p className="max-w-[42ch] text-muted-foreground">{children}</p>}
    {action && <div className="mt-1">{action}</div>}
  </div>;
}
