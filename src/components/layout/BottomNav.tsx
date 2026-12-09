import { BOTTOM_NAV, isSidebarActive, type DashboardTab, type GastosView, type NavDestination } from "./navigation";

type BottomNavProps = {
  activeTab: DashboardTab;
  gastosView: GastosView;
  onNavigate: (item: NavDestination) => void;
};

/**
 * Barra inferior fixa do mobile (<1024px, ver .bottom-nav em app.css):
 * 5 destinos principais, ativo verde com bolinha sob o rótulo.
 * No desktop a navegação é a sidebar; a barra some por CSS.
 */
export function BottomNav({ activeTab, gastosView, onNavigate }: BottomNavProps) {
  return <nav className="bottom-nav" aria-label="Navegação principal">
    {BOTTOM_NAV.map((item) => {
      const active = isSidebarActive(item, activeTab, gastosView);
      const Icon = item.icon;
      return <button key={item.id} type="button" aria-current={active ? "page" : undefined} onClick={() => onNavigate(item)}>
        <Icon size={22} strokeWidth={1.75} aria-hidden="true" />
        <span>{item.label}</span>
        <span className="bottom-nav-dot" aria-hidden="true" />
      </button>;
    })}
  </nav>;
}
