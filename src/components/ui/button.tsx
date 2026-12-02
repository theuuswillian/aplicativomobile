import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Slot } from "@radix-ui/react-slot";
import type { VariantProps } from "class-variance-authority";
import { buttonVariants } from "./button-variants";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof buttonVariants> & {
  /** Ícone lucide à esquerda do texto (18px). */
  icon?: LucideIcon;
  /** Renderiza o filho (ex.: <a>) com as classes do botão. */
  asChild?: boolean;
  children?: ReactNode;
};

export function Button({ variant, size, icon: Icon, asChild = false, className, children, type = "button", ...rest }: ButtonProps) {
  const classes = cn(buttonVariants({ variant, size }), className);
  if (asChild) return <Slot className={classes} {...rest}>{children}</Slot>;
  return <button type={type} data-slot="button" className={classes} {...rest}>
    {Icon && <Icon size={18} strokeWidth={1.75} aria-hidden="true" />}
    {children}
  </button>;
}

type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: LucideIcon;
  label: string;
  badge?: boolean;
  /** Tamanho do ícone em px (padrão 18). */
  iconSize?: number;
  /** "outline": quadrado com borda (padrão); "ghost": sem borda, fundo só no hover. */
  variant?: "outline" | "ghost";
};

/** Botão só com ícone: exige rótulo acessível. */
export function IconButton({ icon: Icon, label, badge, iconSize = 18, variant = "outline", className, type = "button", ...rest }: IconButtonProps) {
  return <button type={type} aria-label={label} data-slot="icon-button" className={cn(
    "relative inline-grid size-10 shrink-0 cursor-pointer place-items-center rounded-control border transition-[background-color,border-color,color] duration-150 disabled:cursor-not-allowed disabled:opacity-50",
    variant === "outline" ? "border-border bg-elevated text-foreground hover:border-ring" : "border-transparent bg-transparent text-muted-foreground hover:bg-accent hover:text-foreground active:bg-accent aria-pressed:text-foreground",
    className,
  )} {...rest}>
    <Icon size={iconSize} strokeWidth={1.75} aria-hidden="true" />
    {badge && <span className={cn("absolute size-[7px] rounded-full bg-primary", variant === "ghost" ? "top-[11px] right-[11px] shadow-[0_0_0_2px_var(--bg-app)]" : "top-2 right-2 shadow-[0_0_0_2px_var(--bg-elevated)]")} aria-hidden="true" />}
  </button>;
}
