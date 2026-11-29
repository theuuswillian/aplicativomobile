import { useEffect, useState } from "react";
import { Bell, Eye, EyeOff, Menu, Plus } from "lucide-react";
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
  return <header className="screen-header" data-scrolled={scrolled ? "true" : "false"}>
    <IconButton icon={Menu} iconSize={HEADER_ICON_SIZE} label="Abrir menu" className="header-icon-button header-menu-button" aria-expanded={menuOpen} aria-controls="app-sidebar" aria-haspopup="dialog" onClick={onOpenMenu} />
    <div className="screen-header-title">
      {subtitle && <span className="screen-header-subtitle">{subtitle}</span>}
      <h1 className="screen-title" id="screen-title">{title}</h1>
      {description && <p className="screen-header-description">{description}</p>}
    </div>
    <div className="screen-header-actions">
      <IconButton icon={balancesHidden ? EyeOff : Eye} iconSize={HEADER_ICON_SIZE} className="header-icon-button" label={balancesHidden ? "Mostrar saldos" : "Ocultar saldos"} aria-pressed={balancesHidden} onClick={onToggleBalances} />
      <IconButton icon={Bell} iconSize={HEADER_ICON_SIZE} className="header-icon-button" label={alertsLabel} badge={hasActiveAlerts} onClick={onOpenAlerts} />
      <button type="button" className="header-add-button" aria-label="Novo lançamento" onClick={onQuickAdd}>
        <span className="header-add-pill">
          <Plus size={HEADER_ICON_SIZE} strokeWidth={2.25} aria-hidden="true" />
          <span className="header-add-label">Novo lançamento</span>
        </span>
      </button>
    </div>
  </header>;
}
