import { toast } from "sonner";

type UndoToastOptions = {
  /** Mensagem principal, ex.: "Lançamento excluído". */
  message: string;
  description?: string;
  /** Desfaz a ação (chamado só se o usuário tocar em "Desfazer" a tempo). */
  onUndo: () => void;
  /** Confirma a ação quando o tempo acaba ou o aviso é dispensado sem desfazer. */
  onCommit: () => void;
  /** Janela para desfazer, em ms (padrão 5 s). */
  duration?: number;
};

/**
 * Mostra "… · Desfazer". Exatamente um de onUndo/onCommit é chamado. Devolve o id do aviso.
 * A confirmação usa um temporizador próprio: o do sonner pausa enquanto a pilha está "expandida",
 * e no iPhone um toque em "Desfazer" deixa a pilha expandida (mouseenter sem mouseleave), o que
 * adiaria a exclusão seguinte indefinidamente.
 */
export function toastWithUndo({ message, description, onUndo, onCommit, duration = 5000 }: UndoToastOptions): string | number {
  let settled = false;
  // Os callbacks do aviso só rodam depois que `timer` existe (nunca durante a chamada de toast()).
  const settle = (undo: boolean) => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    if (undo) onUndo(); else onCommit();
  };
  const id = toast(message, {
    description,
    duration: duration + 1000,
    action: { label: "Desfazer", onClick: () => settle(true) },
    onAutoClose: () => settle(false),
    onDismiss: () => settle(false),
  });
  const timer = setTimeout(() => { settle(false); toast.dismiss(id); }, duration);
  return id;
}

export { toast };
