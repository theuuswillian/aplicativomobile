import type { CSSProperties } from "react";
import { resolveCategoryVisual, type CategoryLike } from "./category-icons";
import { cn } from "@/lib/utils";

/** Selo quadrado com o ícone da categoria, na cor da categoria. */
export function CategoryIcon({ category, size = 36, className }: { category: CategoryLike; size?: number; className?: string }) {
  const { Icon, color } = resolveCategoryVisual(category);
  const style = { "--category-color": color, width: size, height: size } as CSSProperties;
  return <span className={cn("category-icon inline-grid shrink-0 place-items-center rounded-[10px] bg-[color-mix(in_srgb,var(--category-color)_18%,transparent)] text-[color-mix(in_srgb,var(--category-color)_70%,var(--text-primary))]", className)} style={style} aria-hidden="true">
    <Icon size={Math.round(size * 0.5)} strokeWidth={1.9} />
  </span>;
}
