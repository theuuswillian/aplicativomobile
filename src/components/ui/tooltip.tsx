import { useRef, useState, type ComponentProps, type ReactNode } from "react";
import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import { Info } from "lucide-react";
import { cn } from "@/lib/utils";
import { portalContainer } from "./portal";

/* Dica no padrão shadcn/ui (Radix). O app já envolve tudo em <TooltipProvider>. */
export const TooltipProvider = TooltipPrimitive.Provider;
export const Tooltip = TooltipPrimitive.Root;
export const TooltipTrigger = TooltipPrimitive.Trigger;

export function TooltipContent({ className, sideOffset = 6, children, ...props }: ComponentProps<typeof TooltipPrimitive.Content>) {
  return <TooltipPrimitive.Portal container={portalContainer()}>
    <TooltipPrimitive.Content data-slot="tooltip-content" sideOffset={sideOffset} collisionPadding={8}
      className={cn("z-[90] max-w-[min(280px,calc(100vw-24px))] rounded-lg border border-border bg-popover px-3 py-2 text-[13px] leading-snug font-normal text-popover-foreground shadow-overlay data-[state=closed]:animate-pop-out data-[state=delayed-open]:animate-pop-in motion-reduce:data-[state]:animate-none data-[state=instant-open]:animate-pop-in", className)}
      {...props}>
      {children}
    </TooltipPrimitive.Content>
  </TooltipPrimitive.Portal>;
}

/**
 * Botão ⓘ com explicação curta. Abre com mouse, foco do teclado e também com toque
 * (a dica do Radix sozinha não abre no celular), e fecha com Esc ou tocando de novo.
 */
export function InfoTip({ label = "Mais informações", children, className }: { label?: string; children: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);
  // O Radix fecha a dica no pointerdown do gatilho; guardamos o estado anterior para o toque alternar.
  const wasOpen = useRef(false);
  return <Tooltip open={open} onOpenChange={setOpen} delayDuration={150}>
    <TooltipTrigger asChild>
      <button type="button" aria-label={label}
        onPointerDown={() => { wasOpen.current = open; }}
        onClick={(event) => { event.preventDefault(); setOpen(event.detail === 0 ? !open : !wasOpen.current); }}
        className={cn("inline-grid size-7 shrink-0 cursor-pointer place-items-center rounded-full border-0 bg-transparent align-middle text-muted-foreground transition-colors hover:bg-accent hover:text-foreground", className)}>
        <Info size={16} strokeWidth={1.75} aria-hidden="true" />
      </button>
    </TooltipTrigger>
    <TooltipContent>{children}</TooltipContent>
  </Tooltip>;
}
