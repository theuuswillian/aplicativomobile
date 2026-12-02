import { useCallback, useEffect, useRef, useState } from "react";
import { useMediaQuery } from "@/lib/use-media-query";
import { ChartNoAxesColumn, X } from "lucide-react";
import { SIDEBAR_GROUPS, isSidebarActive, type DashboardTab, type GastosView, type NavDestination } from "./navigation";
import { cn } from "@/lib/utils";
import { IconButton } from "../ui";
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
    {drawerMode && <div ref={overlayRef} aria-hidden="true" onClick={() => setOpen(false)}
      className={cn("sidebar-overlay fixed inset-0 z-[65] bg-overlay",
        open ? "visible opacity-100 [transition:opacity_260ms_ease,visibility_0s]" : "invisible opacity-0 [transition:opacity_260ms_ease,visibility_0s_linear_260ms]",
        open && "is-open", dragging && "is-dragging visible [transition:none]")} />}
    <aside
      ref={asideRef}
      id="app-sidebar"
      className={cn(
        "sidebar fixed inset-y-0 left-0 flex flex-col overflow-y-auto overscroll-contain border-r border-border bg-sidebar",
        // Gaveta (<1024px): fora da tela por transform; o gesto escreve o transform inline enquanto arrasta.
        "z-[70] w-[min(86vw,300px)] pt-[max(16px,env(safe-area-inset-top,0px))] pr-3 pb-[max(16px,env(safe-area-inset-bottom,0px))] pl-[max(12px,env(safe-area-inset-left,0px))] shadow-overlay will-change-transform",
        open ? "is-open visible [transform:translate3d(0,0,0)] [transition:transform_260ms_cubic-bezier(.2,.8,.2,1),visibility_0s]" : "invisible [transform:translate3d(-100%,0,0)] [transition:transform_260ms_cubic-bezier(.2,.8,.2,1),visibility_0s_linear_260ms]",
        dragging && "is-dragging visible [transition:none]",
        // Desktop (≥1024px): fixa, 240px, sempre visível.
        "lg:visible lg:z-30 lg:w-60 lg:px-3 lg:pt-6 lg:pb-4 lg:shadow-none lg:will-change-auto lg:[transform:none] lg:[transition:none]",
      )}
      data-dragging={dragging ? "true" : undefined}
      role={drawerMode ? "dialog" : undefined}
      aria-modal={drawerMode && open ? "true" : undefined}
      aria-label={drawerMode ? "Menu de navegação" : undefined}
      aria-hidden={hiddenDrawer ? "true" : undefined}
      inert={hiddenDrawer || undefined}
    >
      <div className="mb-6 flex items-center justify-between gap-2">
        <a className="brand mx-2 inline-flex items-center gap-2.5 rounded-lg text-base font-bold tracking-tight text-foreground no-underline" href="/" onClick={(event) => { event.preventDefault(); onNavigate(SIDEBAR_GROUPS[0].items[0]); }}>
          <span className="grid size-[30px] place-items-center rounded-control bg-primary text-primary-foreground" aria-hidden="true"><ChartNoAxesColumn size={18} strokeWidth={2} /></span>
          <span>Grana<span className="text-primary">Viva</span></span>
        </a>
        {drawerMode && <IconButton icon={X} label="Fechar menu" onClick={() => setOpen(false)} />}
      </div>
      <nav className="grid gap-5" aria-label="Navegação principal">
        {SIDEBAR_GROUPS.map((group) => <div className="grid gap-0.5" key={group.label}>
          <span className="px-3 pb-2 text-caption font-medium tracking-[.04em] text-muted-foreground uppercase">{group.label}</span>
          {group.items.map((item) => {
            const active = isSidebarActive(item, activeTab, gastosView);
            const Icon = item.icon;
            return <button key={item.id} type="button" data-nav={item.id} aria-current={active ? "page" : undefined} onClick={() => onNavigate(item)}
              className={cn("sidebar-item flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-control border-0 px-3 text-left text-sm font-medium transition-colors duration-150 lg:min-h-10",
                active ? "active bg-elevated text-foreground [&>svg]:text-primary" : "bg-transparent text-muted-foreground hover:bg-elevated hover:text-foreground")}>
              <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
              <span>{item.label}</span>
            </button>;
          })}
        </div>)}
      </nav>
      <div className="mt-auto flex items-center gap-3 rounded-card border border-border p-3">
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary-soft text-caption font-bold text-primary-on-soft" aria-hidden="true">{initials}</span>
        <span className="grid min-w-0">
          <strong className="truncate text-sm font-semibold">{userName || "Minha conta"}</strong>
          {userEmail && <small className="truncate text-caption text-muted-foreground">{userEmail}</small>}
        </span>
      </div>
    </aside>
  </>;
}
