import { useEffect, type ReactNode } from "react";
import { ArrowDownLeft, ArrowLeft, ArrowLeftRight, ArrowUpRight, HandCoins } from "lucide-react";
import { Button, Modal } from "../../components/ui";
import { cn } from "@/lib/utils";

const OPTION = "flex min-h-14 cursor-pointer items-center gap-3 rounded-control border border-border bg-elevated p-3 text-left text-[13px] font-semibold text-foreground transition-colors hover:border-ring";
const ICON = "grid size-9 shrink-0 place-items-center rounded-control";

type EntryKind = "income" | "expense" | "transfer";

type QuickEntryModalProps = {
  open: boolean;
  /** "choose" mostra os tipos; "form" mostra o formulário completo de lançamento. */
  step: "choose" | "form";
  kind: EntryKind;
  form: ReactNode;
  onBack: () => void;
  onClose: () => void;
  onSelect: (kind: EntryKind) => void;
  onOpenPlanning: () => void;
};

const TITLES: Record<EntryKind, string> = { expense: "Nova despesa", income: "Nova receita", transfer: "Nova transferência" };

/** Novo lançamento em um só lugar: escolha do tipo e, em seguida, o formulário completo no próprio modal. */
export function QuickEntryModal({ open, step, kind, form, onBack, onClose, onSelect, onOpenPlanning }: QuickEntryModalProps) {
  useEffect(() => {
    if (!open || step !== "form") return;
    const frame = window.requestAnimationFrame(() => document.getElementById("tx-description")?.focus({ preventScroll: true }));
    return () => window.cancelAnimationFrame(frame);
  }, [open, step]);

  if (step === "form") {
    return <Modal open={open} title={TITLES[kind]} description="Preencha os dados do lançamento" onClose={onClose} size="form">
      <Button variant="link" className="mb-3 min-h-11 self-start" onClick={onBack}><ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" /> Trocar tipo</Button>
      {form}
    </Modal>;
  }
  return <Modal open={open} title="Novo lançamento" description="Escolha o que deseja registrar" onClose={onClose}>
    <div className="grid grid-cols-2 gap-2">
      <button type="button" className={OPTION} onClick={() => onSelect("expense")}><span className={cn(ICON, "bg-negative-soft text-negative-on-soft")}><ArrowUpRight size={18} strokeWidth={1.75} aria-hidden="true" /></span>Despesa</button>
      <button type="button" className={OPTION} onClick={() => onSelect("income")}><span className={cn(ICON, "bg-positive-soft text-positive")}><ArrowDownLeft size={18} strokeWidth={1.75} aria-hidden="true" /></span>Receita</button>
      <button type="button" className={OPTION} onClick={() => onSelect("transfer")}><span className={cn(ICON, "bg-secondary-soft text-secondary-text")}><ArrowLeftRight size={18} strokeWidth={1.75} aria-hidden="true" /></span>Transferência</button>
      <button type="button" className={OPTION} onClick={onOpenPlanning}><span className={cn(ICON, "bg-warning-soft text-warning")}><HandCoins size={18} strokeWidth={1.75} aria-hidden="true" /></span>Empréstimo ou hora extra</button>
    </div>
  </Modal>;
}
