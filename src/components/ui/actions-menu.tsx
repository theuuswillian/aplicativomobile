import { MoreHorizontal, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "./dropdown-menu";

export type ActionsMenuItem = {
  label: string;
  icon?: LucideIcon;
  onSelect: () => void;
  destructive?: boolean;
  disabled?: boolean;
};

type ActionsMenuProps = {
  /** Nome acessível do botão, ex.: "Ações da conta Nubank". */
  label: string;
  items: ActionsMenuItem[];
  disabled?: boolean;
  className?: string;
};

/** Botão "⋯" (44px de toque) que abre um menu com as ações de um item (editar, excluir…). */
export function ActionsMenu({ label, items, disabled, className }: ActionsMenuProps) {
  return <DropdownMenu modal={false}>
    <DropdownMenuTrigger asChild disabled={disabled}>
      <button type="button" aria-label={label} data-slot="actions-menu-trigger"
        className={cn("relative z-[1] inline-grid size-11 shrink-0 cursor-pointer place-items-center rounded-full border-0 bg-transparent text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 data-[state=open]:bg-accent data-[state=open]:text-foreground -my-2 -mr-2", className)}>
        <MoreHorizontal size={20} strokeWidth={1.75} aria-hidden="true" />
      </button>
    </DropdownMenuTrigger>
    <DropdownMenuContent>
      {items.map((item) => {
        const Icon = item.icon;
        return <DropdownMenuItem key={item.label} variant={item.destructive ? "destructive" : "default"} disabled={item.disabled} onSelect={item.onSelect}>
          {Icon && <Icon size={16} strokeWidth={1.75} aria-hidden="true" />}{item.label}
        </DropdownMenuItem>;
      })}
    </DropdownMenuContent>
  </DropdownMenu>;
}
