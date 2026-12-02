import { cva } from "class-variance-authority";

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
