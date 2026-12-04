import type { HTMLAttributes, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type CardProps = Omit<HTMLAttributes<HTMLElement>, "title"> & {
  title?: ReactNode;
  titleId?: string;
  icon?: LucideIcon;
  caption?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
};

/**
 * Superfície padrão: fundo de superfície, borda sutil, raio 14px.
 * Com `title`, desenha o cabeçalho de seção do app (ícone + título 18px + legenda + ação).
 * Sem `title`, é um contêiner simples compatível com o Card do shadcn (use CardHeader/CardContent).
 */
export function Card({ title, titleId, icon, caption, action, className, children, ...rest }: CardProps) {
  return <section data-slot="card" className={cn("grid min-w-0 content-start gap-3 rounded-card border border-border-soft bg-card shadow-surface p-4 text-card-foreground lg:gap-4 lg:p-6", className)}
    aria-labelledby={title && titleId ? titleId : undefined} {...rest}>
    {(title || action) && <SectionHeader title={title} titleId={titleId} icon={icon} caption={caption} action={action} />}
    {children}
  </section>;
}

type SectionHeaderProps = {
  title?: ReactNode;
  titleId?: string;
  icon?: LucideIcon;
  caption?: ReactNode;
  action?: ReactNode;
  /** Nível do título (padrão h2). */
  as?: "h2" | "h3";
  className?: string;
};

/** Cabeçalho de seção padronizado: ícone 32/36px, título 18px semibold, legenda 12px e ação à direita. */
export function SectionHeader({ title, titleId, icon: Icon, caption, action, as: Heading = "h2", className }: SectionHeaderProps) {
  return <header className={cn("flex min-w-0 items-center justify-between gap-3", className)}>
    <div className="flex min-w-0 items-center gap-3">
      {Icon && <span className="grid size-8 shrink-0 place-items-center rounded-control bg-elevated text-primary lg:size-9" aria-hidden="true"><Icon size={18} strokeWidth={1.75} /></span>}
      <div className="grid min-w-0">
        {title && <Heading id={titleId} className="truncate text-section font-semibold tracking-tight text-foreground">{title}</Heading>}
        {caption && <p className="text-caption font-medium text-muted-foreground">{caption}</p>}
      </div>
    </div>
    {action && <div className="shrink-0">{action}</div>}
  </header>;
}

/* Partes no padrão shadcn/ui, para colar componentes do 21st.dev sem adaptação. */
export function CardHeader({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div data-slot="card-header" className={cn("grid auto-rows-min items-start gap-1 has-[[data-slot=card-action]]:grid-cols-[1fr_auto]", className)} {...props} />;
}
export function CardTitle({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div data-slot="card-title" className={cn("text-section leading-tight font-semibold text-foreground", className)} {...props} />;
}
export function CardDescription({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div data-slot="card-description" className={cn("text-sm text-muted-foreground", className)} {...props} />;
}
export function CardAction({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div data-slot="card-action" className={cn("col-start-2 row-span-2 row-start-1 self-start justify-self-end", className)} {...props} />;
}
export function CardContent({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div data-slot="card-content" className={cn("min-w-0", className)} {...props} />;
}
export function CardFooter({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div data-slot="card-footer" className={cn("flex items-center gap-2", className)} {...props} />;
}
