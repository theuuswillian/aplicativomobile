import { useEffect, useState } from "react";
import { Bell, Eye, EyeOff, Menu, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { IconButton } from "../ui";

type HeaderProps = {
  title: string;
  subtitle?: string;
  description?: string;
  alertsLabel: string;
  hasActiveAlerts: boolean;
  balancesHidden: boolean;
  onToggleBalances: () => void;
  onOpenAlerts: () => void;
  onQuickAdd: () => void;
  menuOpen: boolean;
  onOpenMenu: () => void;
};

const HEADER_ICON_SIZE = 20;
/** Botões fantasma: 44px de área de toque, sem borda, fundo suave só no hover/toque. */
const GHOST = "size-11 rounded-xl focus-visible:outline-offset-[-2px]";

/** Indica se a página já rolou, para mostrar o divisor do cabeçalho só quando há conteúdo por baixo. */
function useScrolled(threshold = 4): boolean {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > threshold);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, [threshold]);
  return scrolled;
}

/** Cabeçalho da tela: fixo e translúcido no mobile (56px + área segura), com botões fantasma e menu que abre a gaveta; título de página com ações no desktop. */
export function MobileHeader({ title, subtitle, description, alertsLabel, hasActiveAlerts, balancesHidden, onToggleBalances, onOpenAlerts, onQuickAdd, menuOpen, onOpenMenu }: HeaderProps) {
  const scrolled = useScrolled();
  return <header data-scrolled={scrolled ? "true" : "false"}
    className={cn("screen-header sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-transparent bg-header backdrop-blur-[16px] backdrop-saturate-[1.4] transition-[border-color] duration-150 data-[scrolled=true]:border-border",
      "min-h-[calc(56px+env(safe-area-inset-top,0px))] pt-[env(safe-area-inset-top,0px)] pr-[max(12px,env(safe-area-inset-right,0px))] pl-[max(4px,env(safe-area-inset-left,0px))] md:pr-6 md:pl-3",
      // Desktop: cabeçalho de página estático, alinhado ao conteúdo (máx. 1280px).
      "lg:static lg:mx-auto lg:w-full lg:max-w-[calc(1280px+64px)] lg:items-end lg:border-b-0 lg:bg-transparent lg:px-8 lg:pt-8 lg:pb-2 lg:backdrop-blur-none lg:backdrop-saturate-100")}>
    <IconButton icon={Menu} iconSize={HEADER_ICON_SIZE} label="Abrir menu" variant="ghost" className={cn(GHOST, "lg:hidden")} aria-expanded={menuOpen} aria-controls="app-sidebar" aria-haspopup="dialog" onClick={onOpenMenu} />
    <div className="grid min-w-0 flex-1 lg:gap-1">
      {subtitle && <span className="truncate text-caption leading-tight font-medium text-muted-foreground lg:text-[13px] lg:whitespace-normal">{subtitle}</span>}
      <h1 className="truncate text-section leading-tight font-semibold tracking-[-.015em] lg:text-title lg:font-bold lg:tracking-[-.02em] lg:whitespace-normal" id="screen-title">{title}</h1>
      {description && <p className="hidden text-sm text-muted-foreground lg:block">{description}</p>}
    </div>
    <div className="flex shrink-0 items-center lg:pb-0.5">
      <IconButton icon={balancesHidden ? EyeOff : Eye} iconSize={HEADER_ICON_SIZE} variant="ghost" className={GHOST} label={balancesHidden ? "Mostrar saldos" : "Ocultar saldos"} aria-pressed={balancesHidden} onClick={onToggleBalances} />
      <IconButton icon={Bell} iconSize={HEADER_ICON_SIZE} variant="ghost" className={GHOST} label={alertsLabel} badge={hasActiveAlerts} onClick={onOpenAlerts} />
      <button type="button" aria-label="Novo lançamento" onClick={onQuickAdd}
        className="group ml-1 inline-grid h-11 min-w-11 shrink-0 cursor-pointer place-items-center rounded-pill border-0 bg-transparent p-0 text-primary-foreground focus-visible:outline-offset-[-2px]">
        <span className="inline-flex size-9 items-center justify-center gap-1.5 rounded-pill bg-primary text-[13px] font-semibold whitespace-nowrap transition-[background-color,transform] duration-150 group-hover:bg-primary-hover group-active:scale-[.96] md:w-auto md:pr-4 md:pl-3">
          <Plus size={HEADER_ICON_SIZE} strokeWidth={2.25} aria-hidden="true" />
          <span className="hidden md:inline">Novo lançamento</span>
        </span>
      </button>
    </div>
  </header>;
}
