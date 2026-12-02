import { Toaster as Sonner, toast } from "sonner";
import { useMediaQuery } from "@/lib/use-media-query";

/**
 * Notificações flutuantes (sonner) com o visual do app: embaixo e centralizadas no celular,
 * no canto inferior direito a partir de 1024px. Montado uma vez dentro de .app-shell.
 */
export function Toaster() {
  const desktop = useMediaQuery("(min-width: 1024px)");
  return <Sonner
    position={desktop ? "bottom-right" : "bottom-center"}
    containerAriaLabel="Notificações"
    offset={desktop ? 24 : 16}
    mobileOffset={{ bottom: "calc(env(safe-area-inset-bottom, 0px) + 16px)", left: 12, right: 12 }}
    gap={8}
    style={{ fontFamily: "inherit" }}
    toastOptions={{
      unstyled: true,
      classNames: {
        toast: "flex w-full items-center gap-3 rounded-card border border-border bg-elevated py-3 pr-2 pl-4 text-[13px] font-medium text-foreground shadow-overlay",
        content: "min-w-0 flex-1",
        title: "leading-snug",
        description: "text-caption font-normal text-muted-foreground",
        actionButton: "min-h-8 shrink-0 cursor-pointer rounded-pill border border-border bg-primary-soft px-3 text-[13px] font-semibold text-primary-on-soft transition-colors hover:border-primary",
        cancelButton: "min-h-8 shrink-0 cursor-pointer rounded-pill border border-border bg-transparent px-3 text-[13px] font-medium text-muted-foreground",
        error: "border-ring",
      },
    }}
  />;
}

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
