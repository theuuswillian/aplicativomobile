import { useCallback, useEffect, useRef, useState } from "react";
import { ChartNoAxesColumn, X } from "lucide-react";
import { SIDEBAR_GROUPS, isSidebarActive, type DashboardTab, type GastosView, type NavDestination } from "./navigation";
import { decideDrawerSnap, drawerOffset, isDrawerSwipeBlocked, isInOpenZone, lockDrawerDirection } from "./drawer-gesture";

type SidebarProps = {
  activeTab: DashboardTab;
  gastosView: GastosView;
  onNavigate: (item: NavDestination) => void;
  userName: string;
  userEmail?: string;
  /** Gaveta aberta (apenas abaixo de 1024px). */
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

const MOBILE_QUERY = "(max-width: 1023.98px)";
const FOCUSABLE = "button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex='-1'])";

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(query).matches);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [query]);
  return matches;
}

type Drag = {
  startX: number; startY: number; startT: number; lastX: number; lastT: number;
  fromOpen: boolean; direction: "horizontal" | "vertical" | null; width: number; offset: number;
};

/**
 * Navegação lateral. ≥1024px: fixa (240px). <1024px: gaveta off-canvas que abre pelo botão de menu
 * ou arrastando da esquerda para a direita (em qualquer ponto dos 40% esquerdos do conteúdo, ou em
 * qualquer lugar fora de gráficos, campos e listas horizontais); fecha arrastando para a esquerda,
 * tocando fora, com Esc ou ao escolher um destino. Mantém o foco preso enquanto aberta e trava a
 * rolagem da página.
 */
export function Sidebar({ activeTab, gastosView, onNavigate, userName, userEmail, open, onOpenChange }: SidebarProps) {
  const initials = (userName || userEmail || "GV").split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase();
  const isMobile = useMediaQuery(MOBILE_QUERY);
  const asideRef = useRef<HTMLElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<Drag | null>(null);
  const frameRef = useRef(0);
  const [dragging, setDragging] = useState(false);
  const openRef = useRef(open);
  useEffect(() => { openRef.current = open; }, [open]);
  const setOpen = useCallback((next: boolean) => onOpenChange(next), [onOpenChange]);

  // Fecha a gaveta quando a tela passa para o layout de desktop.
  useEffect(() => { if (!isMobile && open) setOpen(false); }, [isMobile, open, setOpen]);

  // Gestos de toque. touchstart é passivo; touchmove só chama preventDefault depois que o gesto foi
  // travado como horizontal, para a página não rolar na vertical enquanto a gaveta segue o dedo.
  useEffect(() => {
    if (!isMobile) return;
    const drawerWidth = () => asideRef.current?.getBoundingClientRect().width || 280;
    const paintNow = (drag: Drag) => {
      const aside = asideRef.current;
      if (!aside) return;
      aside.style.transform = `translate3d(${drag.offset}px, 0, 0)`;
      if (overlayRef.current) overlayRef.current.style.opacity = String(Math.max(0, Math.min(1, 1 + drag.offset / drag.width)));
    };
    const paint = () => {
      frameRef.current = 0;
      const drag = dragRef.current;
      if (drag && drag.direction === "horizontal") paintNow(drag);
    };
    const clearInline = () => {
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
      frameRef.current = 0;
      if (asideRef.current) asideRef.current.style.transform = "";
      if (overlayRef.current) overlayRef.current.style.opacity = "";
    };
    const onStart = (event: TouchEvent) => {
      dragRef.current = null;
      if (event.touches.length !== 1) return;
      const touch = event.touches[0];
      const fromOpen = openRef.current;
      if (!fromOpen) {
        const viewport = document.documentElement.clientWidth || window.innerWidth;
        if (isDrawerSwipeBlocked(event.target, isInOpenZone(touch.clientX, viewport))) return;
      }
      const now = performance.now();
      dragRef.current = { startX: touch.clientX, startY: touch.clientY, startT: now, lastX: touch.clientX, lastT: now, fromOpen, direction: null, width: drawerWidth(), offset: fromOpen ? 0 : -drawerWidth() };
    };
    const onMove = (event: TouchEvent) => {
      const drag = dragRef.current;
      if (!drag || event.touches.length !== 1) return;
      const touch = event.touches[0];
      const dx = touch.clientX - drag.startX;
      const dy = touch.clientY - drag.startY;
      if (drag.direction === null) {
        const direction = lockDrawerDirection(dx, dy);
        if (direction === null) return;
        // Vertical, ou horizontal no sentido errado (abrir ← / fechar →): o gesto não é da gaveta.
        if (direction === "vertical" || (drag.fromOpen ? dx > 0 : dx < 0)) { dragRef.current = null; return; }
        drag.direction = "horizontal";
        setDragging(true);
      }
      if (event.cancelable) event.preventDefault();
      drag.lastX = touch.clientX; drag.lastT = performance.now();
      drag.offset = drawerOffset({ fromOpen: drag.fromOpen, dx, width: drag.width });
      if (!frameRef.current) frameRef.current = requestAnimationFrame(paint);
    };
    const onEnd = () => {
      const drag = dragRef.current;
      dragRef.current = null;
      if (!drag || drag.direction !== "horizontal") return;
      const dx = drag.lastX - drag.startX;
      const dt = Math.max(1, drag.lastT - drag.startT);
      if (frameRef.current) { cancelAnimationFrame(frameRef.current); frameRef.current = 0; }
      paintNow(drag);
      setDragging(false);
      setOpen(decideDrawerSnap({ fromOpen: drag.fromOpen, dx, velocity: dx / dt, width: drag.width }));
      // Espera o React aplicar a classe final; ao limpar o transform inline, a transição do CSS
      // leva a gaveta do ponto onde o dedo soltou até o encaixe (instantânea com movimento reduzido).
      requestAnimationFrame(() => requestAnimationFrame(clearInline));
    };
    document.addEventListener("touchstart", onStart, { passive: true });
    document.addEventListener("touchmove", onMove, { passive: false });
    document.addEventListener("touchend", onEnd, { passive: true });
    document.addEventListener("touchcancel", onEnd, { passive: true });
    return () => {
      document.removeEventListener("touchstart", onStart);
      document.removeEventListener("touchmove", onMove);
      document.removeEventListener("touchend", onEnd);
      document.removeEventListener("touchcancel", onEnd);
      clearInline();
      dragRef.current = null;
    };
  }, [isMobile, setOpen]);

  // Gaveta aberta: foco preso, Esc fecha, rolagem do corpo travada, foco devolvido ao fechar.
  useEffect(() => {
    if (!isMobile || !open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const aside = asideRef.current;
    const items = () => Array.from(aside?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
    (aside?.querySelector<HTMLElement>("[aria-current='page']") ?? items()[0])?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); setOpen(false); return; }
      if (event.key !== "Tab") return;
      const list = items();
      if (!list.length) return;
      const first = list[0], last = list[list.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      else if (!aside?.contains(document.activeElement)) { event.preventDefault(); first.focus(); }
    };
    const root = document.documentElement;
    const prevOverflow = root.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    root.style.overflow = "hidden"; document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      root.style.overflow = prevOverflow; document.body.style.overflow = prevBodyOverflow;
      previous?.focus();
    };
  }, [isMobile, open, setOpen]);

  const drawerMode = isMobile;
  const hiddenDrawer = drawerMode && !open && !dragging;

  return <>
    {drawerMode && <div ref={overlayRef} className={"sidebar-overlay" + (open ? " is-open" : "") + (dragging ? " is-dragging" : "")} aria-hidden="true" onClick={() => setOpen(false)} />}
    <aside
      ref={asideRef}
      id="app-sidebar"
      className={"sidebar" + (open ? " is-open" : "") + (dragging ? " is-dragging" : "")}
      data-dragging={dragging ? "true" : undefined}
      role={drawerMode ? "dialog" : undefined}
      aria-modal={drawerMode && open ? "true" : undefined}
      aria-label={drawerMode ? "Menu de navegação" : undefined}
      aria-hidden={hiddenDrawer ? "true" : undefined}
      inert={hiddenDrawer || undefined}
    >
      <div className="sidebar-top">
        <a className="brand sidebar-brand" href="/" onClick={(event) => { event.preventDefault(); onNavigate(SIDEBAR_GROUPS[0].items[0]); }}>
          <span className="brand-mark" aria-hidden="true"><ChartNoAxesColumn size={18} strokeWidth={2} /></span>
          <span>Grana<span className="brand-accent">Viva</span></span>
        </a>
        {drawerMode && <button type="button" className="icon-button sidebar-close" aria-label="Fechar menu" onClick={() => setOpen(false)}><X size={18} strokeWidth={1.75} aria-hidden="true" /></button>}
      </div>
      <nav className="sidebar-nav" aria-label="Navegação principal">
        {SIDEBAR_GROUPS.map((group) => <div className="sidebar-group" key={group.label}>
          <span className="sidebar-group-label">{group.label}</span>
          {group.items.map((item) => {
            const active = isSidebarActive(item, activeTab, gastosView);
            const Icon = item.icon;
            return <button key={item.id} type="button" data-nav={item.id} className={"sidebar-item" + (active ? " active" : "")} aria-current={active ? "page" : undefined} onClick={() => onNavigate(item)}>
              <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
              <span>{item.label}</span>
            </button>;
          })}
        </div>)}
      </nav>
      <div className="sidebar-user">
        <span className="account-avatar is-small" aria-hidden="true">{initials}</span>
        <span className="sidebar-user-text"><strong>{userName || "Minha conta"}</strong>{userEmail && <small>{userEmail}</small>}</span>
      </div>
    </aside>
  </>;
}
