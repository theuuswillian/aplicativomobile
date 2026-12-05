import type { ComponentProps, ReactNode, RefObject } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { portalContainer } from "./portal";

/* Primitivas no padrão shadcn/ui (Radix Dialog). */
export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

export function DialogPortal(props: ComponentProps<typeof DialogPrimitive.Portal>) {
  return <DialogPrimitive.Portal container={portalContainer()} {...props} />;
}

export function DialogOverlay({ className, ...props }: ComponentProps<typeof DialogPrimitive.Overlay>) {
  return <DialogPrimitive.Overlay data-slot="dialog-overlay" className={cn("fixed inset-0 z-[70] bg-overlay backdrop-blur-[4px] data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in motion-reduce:data-[state]:animate-none", className)} {...props} />;
}

type DialogContentProps = ComponentProps<typeof DialogPrimitive.Content> & {
  /** Mostra o botão X no canto (padrão: sim). */
  showClose?: boolean;
  /** Folha inferior no celular (padrão do app) ou centralizado sempre. */
  placement?: "sheet" | "center";
};

/**
 * Conteúdo do diálogo: folha presa embaixo no celular (&lt;560px) e centralizado a partir daí.
 * aria-modal é explícito para o gesto da gaveta lateral reconhecer a camada modal.
 */
export function DialogContent({ className, children, showClose = true, placement = "sheet", ...props }: DialogContentProps) {
  return <DialogPortal>
    <DialogOverlay />
    <DialogPrimitive.Content data-slot="dialog-content" aria-modal="true"
      className={cn(
        "fixed z-[70] grid w-[min(calc(100%-24px),460px)] gap-4 rounded-card border border-border bg-card p-5 text-card-foreground shadow-overlay outline-none",
        "left-1/2 -translate-x-1/2 data-[state=closed]:animate-sheet-out data-[state=open]:animate-sheet-in motion-reduce:data-[state]:animate-none",
        placement === "sheet" ? "bottom-3 pb-[max(20px,env(safe-area-inset-bottom,0px))] min-[560px]:top-1/2 min-[560px]:bottom-auto min-[560px]:-translate-y-1/2" : "top-1/2 -translate-y-1/2",
        className,
      )} {...props}>
      {children}
      {showClose && <DialogPrimitive.Close className="absolute top-4 right-4 inline-grid size-9 cursor-pointer place-items-center rounded-control border border-border bg-elevated text-foreground transition-colors hover:border-ring" aria-label="Fechar">
        <X size={18} strokeWidth={1.75} aria-hidden="true" />
      </DialogPrimitive.Close>}
    </DialogPrimitive.Content>
  </DialogPortal>;
}

export function DialogHeader({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="dialog-header" className={cn("grid gap-0.5 pr-11", className)} {...props} />;
}
export function DialogFooter({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="dialog-footer" className={cn("flex flex-col-reverse gap-2 sm:flex-row sm:justify-end", className)} {...props} />;
}
export function DialogTitle({ className, ...props }: ComponentProps<typeof DialogPrimitive.Title>) {
  return <DialogPrimitive.Title data-slot="dialog-title" className={cn("text-section leading-tight font-semibold text-foreground", className)} {...props} />;
}
export function DialogDescription({ className, ...props }: ComponentProps<typeof DialogPrimitive.Description>) {
  return <DialogPrimitive.Description data-slot="dialog-description" className={cn("text-[13px] text-muted-foreground", className)} {...props} />;
}

type ModalProps = {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  /** "form": mais largo e com rolagem interna, para formulários longos. */
  size?: "default" | "form";
  /** Elemento que recebe o foco ao fechar (ex.: o botão que abriu um diálogo controlado). */
  returnFocusRef?: RefObject<HTMLElement | null>;
};

/**
 * Diálogo modal do app (API antiga mantida): fecha com Esc, clique fora ou botão; prende o foco e
 * devolve-o ao elemento anterior. Agora sobre Radix Dialog.
 */
export function Modal({ open, title, description, onClose, children, size = "default", returnFocusRef }: ModalProps) {
  const form = size === "form";
  return <Dialog open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
    <DialogContent showClose={false}
      onCloseAutoFocus={returnFocusRef ? (event) => { const target = returnFocusRef.current; if (target?.isConnected) { event.preventDefault(); target.focus({ preventScroll: true }); } } : undefined}
      {...(description ? {} : { "aria-describedby": undefined })}
      className={cn(form && "flex max-h-[min(92dvh,880px)] w-[min(calc(100%-24px),640px)] flex-col overflow-y-auto overscroll-contain min-[640px]:top-1/2 min-[640px]:bottom-auto min-[640px]:-translate-y-1/2", form ? "gap-0" : "gap-4")}
>
      <header className={cn("flex items-start justify-between gap-3", form && "sticky -top-5 z-[2] -mx-5 -mt-5 mb-3 border-b border-border bg-card px-5 pt-5 pb-3")}>
        <div className="grid min-w-0 gap-0.5">
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </div>
        <DialogPrimitive.Close className="inline-grid size-10 shrink-0 cursor-pointer place-items-center rounded-control border border-border bg-elevated text-foreground transition-colors hover:border-ring" aria-label="Fechar">
          <X size={18} strokeWidth={1.75} aria-hidden="true" />
        </DialogPrimitive.Close>
      </header>
      {children}
    </DialogContent>
  </Dialog>;
}
