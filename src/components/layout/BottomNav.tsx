import { useEffect, useRef, useState } from "react";
import { cn } from "../../lib/utils";
import { decideBottomNavHidden, type BottomNavScrollState } from "./bottom-nav-visibility";
import { BOTTOM_NAV, isSidebarActive, type DashboardTab, type GastosView, type NavDestination } from "./navigation";

type BottomNavProps = {
  activeTab: DashboardTab;
  gastosView: GastosView;
  onNavigate: (item: NavDestination) => void;
};

/**
 * Barra inferior fixa do mobile (<1024px, ver .bottom-nav em app.css):
 * 5 destinos principais, ativo verde com bolinha sob o rótulo.
 * Some sozinha ao rolar para baixo e reaparece ao rolar para cima; ao navegar
 * para outra tela ela sempre volta visível. No desktop a navegação é a
 * sidebar; a barra some por CSS.
 */
export function BottomNav({ activeTab, gastosView, onNavigate }: BottomNavProps) {
  const [hidden, setHidden] = useState(false);
  const scrollStateRef = useRef<BottomNavScrollState>({ hidden: false, lastY: 0 });

  // Ao navegar, a barra sempre reaparece — mesmo que estivesse escondida.
  useEffect(() => {
    scrollStateRef.current = { hidden: false, lastY: window.scrollY };
    setHidden(false);
  }, [activeTab, gastosView]);

  useEffect(() => {
    scrollStateRef.current = { hidden: false, lastY: window.scrollY };
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const next = decideBottomNavHidden(scrollStateRef.current, window.scrollY);
        scrollStateRef.current = next;
        setHidden(next.hidden);
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return <nav className={cn("bottom-nav", hidden && "bottom-nav--hidden")} aria-label="Navegação principal">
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
