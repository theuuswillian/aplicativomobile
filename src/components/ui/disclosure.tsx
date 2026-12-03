import type { DetailsHTMLAttributes, ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

type DisclosureProps = Omit<DetailsHTMLAttributes<HTMLDetailsElement>, "children"> & {
  /** Texto (e ícone opcional) da linha que abre e fecha. */
  summary: ReactNode;
  children: ReactNode;
  /** "boxed": caixa com borda e cabeçalho de 48px; "inline": só a linha de texto, para detalhes discretos. */
  variant?: "boxed" | "inline";
  /** Classe do conteúdo aberto. */
  contentClassName?: string;
};

/** Seção recolhível nativa (details/summary), acessível pelo teclado, sem JavaScript de estado. */
export function Disclosure({ summary, children, variant = "boxed", className, contentClassName, ...rest }: DisclosureProps) {
  const boxed = variant === "boxed";
  return <details data-slot="disclosure" className={cn("group/disclosure min-w-0", boxed && "rounded-control border border-border bg-background", className)} {...rest}>
    <summary className={cn(
      "flex cursor-pointer list-none items-center gap-2 rounded-[inherit] transition-colors [&::-webkit-details-marker]:hidden",
      boxed
        ? "min-h-12 px-4 text-sm font-semibold text-foreground hover:bg-elevated group-open/disclosure:rounded-b-none group-open/disclosure:border-b group-open/disclosure:border-border [&>svg:first-child]:text-primary"
        : "min-h-11 text-[13px] font-medium text-muted-foreground hover:text-foreground",
    )}>
      {summary}
      <ChevronDown size={16} strokeWidth={1.75} aria-hidden="true" className={cn("shrink-0 text-muted-foreground transition-transform duration-150 group-open/disclosure:rotate-180 motion-reduce:transition-none", boxed ? "ml-auto" : "ml-1")} />
    </summary>
    <div className={cn("grid min-w-0 gap-3", boxed ? "p-4" : "pt-1", contentClassName)}>{children}</div>
  </details>;
}
