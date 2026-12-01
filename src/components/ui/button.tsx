import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Botão do design system no formato shadcn/ui (cva + asChild).
 * Aceita as variantes do shadcn (default, destructive, outline, secondary, ghost, link), para que
 * componentes do 21st.dev funcionem sem adaptação, e as do GranaViva (primary, quiet, danger).
 */
export const buttonVariants = cva(
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-control border border-transparent text-sm font-semibold leading-tight no-underline transition-[background-color,border-color,color,transform] duration-150 select-none active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary-hover",
        primary: "bg-primary text-primary-foreground hover:bg-primary-hover",
        secondary: "border-border bg-elevated text-foreground hover:border-ring",
        outline: "border-border bg-transparent text-foreground hover:bg-accent",
        ghost: "bg-transparent text-muted-foreground hover:bg-accent hover:text-foreground",
        quiet: "border-border bg-elevated text-[13px] font-medium text-foreground hover:border-ring",
        danger: "border-border bg-elevated text-[13px] font-medium text-negative hover:border-ring",
        destructive: "bg-negative-soft text-negative-on-soft hover:border-negative",
        link: "h-auto min-h-8 border-0 bg-transparent px-0.5 text-primary hover:text-primary-hover active:scale-100",
      },
      size: {
        default: "min-h-10 px-4 py-2",
        sm: "min-h-9 px-3 py-1.5 text-[13px]",
        lg: "min-h-11 px-5 py-2.5 text-base",
        icon: "size-10 p-0",
        "icon-sm": "size-8 p-0",
      },
    },
    compoundVariants: [
      { variant: ["quiet", "danger"], size: "default", className: "min-h-9 px-3" },
      { variant: "link", className: "px-0.5 py-0" },
    ],
    defaultVariants: { variant: "secondary", size: "default" },
  },
);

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
