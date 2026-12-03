import { useRef, type FormHTMLAttributes, type HTMLAttributes, type ReactNode } from "react";
import { ChevronRight, Plus, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "./button";
import { Modal } from "./dialog";

type FormSheetProps = {
  /** Controlado pelo pai: o formulário fecha sozinho quando o pai grava com sucesso. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Texto do botão que abre a folha. */
  label: ReactNode;
  /** Título da folha (nome acessível do diálogo). */
  title: string;
  description?: string;
  icon?: LucideIcon;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
};

/**
 * Padrão único dos formulários de cadastro: um botão de linha inteira abre o formulário numa folha
 * (presa embaixo no celular, centralizada a partir de 560px), com foco preso, Esc e botão Fechar.
 * A classe `management-drawer` fica no botão como gancho estável para testes.
 */
export function FormSheet({ open, onOpenChange, label, title, description, icon: Icon = Plus, disabled, className, children }: FormSheetProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  return <>
    <button ref={triggerRef} type="button" aria-haspopup="dialog" aria-expanded={open} disabled={disabled} onClick={() => onOpenChange(true)}
      className={cn("management-drawer flex min-h-12 w-full min-w-0 cursor-pointer items-center gap-2 rounded-control border border-border bg-background px-4 text-left text-sm font-semibold text-foreground transition-colors hover:bg-elevated disabled:cursor-not-allowed disabled:opacity-50", className)}>
      <Icon size={18} strokeWidth={1.75} aria-hidden="true" className="shrink-0 text-primary" />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <ChevronRight size={16} strokeWidth={1.75} aria-hidden="true" className="shrink-0 text-muted-foreground" />
    </button>
    <Modal open={open} title={title} description={description} onClose={() => onOpenChange(false)} size="form" returnFocusRef={triggerRef}>{children}</Modal>
  </>;
}

/** Formulário em grade: uma coluna no celular, duas a partir de 560px; `wide-field`, avisos e ações ocupam a linha toda. */
export function FormGrid({ className, ...props }: FormHTMLAttributes<HTMLFormElement>) {
  return <form className={cn("grid min-w-0 gap-3 min-[560px]:grid-cols-2 [&>.wide-field]:col-span-full [&>p]:col-span-full", className)} {...props} />;
}

/** Botão principal do formulário: largura total no celular, mínimo de 200px à esquerda a partir de 560px. */
export function FormSubmit({ className, children, disabled }: { className?: string; children: ReactNode; disabled?: boolean }) {
  return <Button variant="primary" type="submit" size="lg" disabled={disabled} className={cn("col-span-full mt-1 min-[560px]:min-w-[200px] min-[560px]:justify-self-start lg:min-h-10", className)}>{children}</Button>;
}

/** Linha de ações (salvar + cancelar) no fim do formulário. */
export function FormActions({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("col-span-full mt-1 flex flex-wrap gap-2 [&>*]:min-h-11 [&>*]:flex-[1_1_140px] lg:[&>*]:min-h-10", className)} {...props} />;
}

/** Lista de registros em linhas separadas por divisória (substitui a antiga `.account-list`). */
export function RowList({ className, ...props }: HTMLAttributes<HTMLUListElement>) {
  return <ul className={cn("m-0 grid min-w-0 list-none p-0", className)} {...props} />;
}

type RowItemProps = Omit<HTMLAttributes<HTMLLIElement>, "title"> & { title: ReactNode; value?: ReactNode; meta?: ReactNode };

/** Linha: título, valor (algarismos tabulares) e detalhes discretos. */
export function RowItem({ title, value, meta, className, children, ...rest }: RowItemProps) {
  return <li className={cn("grid min-w-0 gap-1 border-t border-border py-3 first:border-t-0 first:pt-0", className)} {...rest}>
    <strong className="text-body font-semibold text-foreground [overflow-wrap:anywhere]">{title}</strong>
    {value != null && <span className="text-[13px] text-foreground tabular-nums">{value}</span>}
    {meta != null && <small className="flex flex-wrap items-center gap-2 text-caption text-muted-foreground tabular-nums">{meta}</small>}
    {children}
  </li>;
}
