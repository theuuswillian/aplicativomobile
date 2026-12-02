import type { HTMLAttributes } from "react";
import type { VariantProps } from "class-variance-authority";
import { badgeVariants } from "./badge-variants";
import { cn } from "@/lib/utils";

type BadgeProps = HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>;

/** Selo curto de estado (12px/500). `tone` (GranaViva) ou `variant` (shadcn); sem nenhum, é neutro. */
export function Badge({ tone, variant, className, ...props }: BadgeProps) {
  return <span data-slot="badge" className={cn(badgeVariants({ tone: tone ?? (variant ? undefined : "neutral"), variant }), className)} {...props} />;
}
