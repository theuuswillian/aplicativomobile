import type { HTMLAttributes } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

export type BadgeTone = "neutral" | "positive" | "negative" | "warning" | "accent";

export const badgeVariants = cva(
  "inline-flex min-h-[22px] shrink-0 items-center gap-1 whitespace-nowrap rounded-pill border border-transparent px-2 py-0.5 text-caption font-medium [&_svg]:size-3",
  {
    variants: {
      tone: {
        neutral: "bg-elevated text-muted-foreground",
        positive: "bg-positive-soft text-positive",
        negative: "bg-negative-soft text-negative-on-soft",
        warning: "bg-warning-soft text-warning",
        accent: "bg-primary-soft text-primary-on-soft",
      },
      /** Nomes do shadcn/ui, para componentes do 21st.dev. */
      variant: {
        default: "bg-primary-soft text-primary-on-soft",
        secondary: "bg-elevated text-muted-foreground",
        destructive: "bg-negative-soft text-negative-on-soft",
        outline: "border-border bg-transparent text-foreground",
      },
    },
  },
);

type BadgeProps = HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>;

/** Selo curto de estado (12px/500). `tone` (GranaViva) ou `variant` (shadcn); sem nenhum, é neutro. */
export function Badge({ tone, variant, className, ...props }: BadgeProps) {
  return <span data-slot="badge" className={cn(badgeVariants({ tone: tone ?? (variant ? undefined : "neutral"), variant }), className)} {...props} />;
}
