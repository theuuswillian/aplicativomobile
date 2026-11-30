/**
 * Regras puras do gesto da gaveta lateral (abaixo de 1024px).
 *
 * O Safari do iPhone usa a borda esquerda (~20px) para o gesto de "voltar"; por isso a gaveta não
 * depende mais dessa faixa: um arraste da esquerda para a direita que começa em qualquer ponto dos
 * 40% esquerdos do conteúdo abre o menu, e no restante da tela também, desde que o toque não comece
 * em algo que já usa o arraste horizontal (carrosséis, gráficos, campos, sliders, modais).
 */

/** Faixa histórica da borda esquerda; continua valendo, mas deixou de ser a única zona. */
export const DRAWER_EDGE_PX = 24;
/** Fração esquerda da largura do conteúdo onde o arraste sempre pode abrir a gaveta. */
export const DRAWER_OPEN_ZONE_RATIO = 0.4;
/** Deslocamento mínimo (px) antes de decidir a direção do gesto. */
export const DRAWER_LOCK_SLOP_PX = 10;
/** O gesto só é horizontal quando |dx| supera 1,5 × |dy|. */
export const DRAWER_DIRECTION_RATIO = 1.5;
/** Distância (px) que, ao soltar, já decide abrir/fechar. */
export const DRAWER_SNAP_DISTANCE_PX = 50;
/** Velocidade (px/ms) que, sozinha, decide o encaixe — um "flick". */
export const DRAWER_FLICK_VELOCITY = 0.45;

export type DrawerDirection = "horizontal" | "vertical" | null;

/** Ainda indefinido (null) até passar da folga; depois, horizontal só com dominância clara. */
export function lockDrawerDirection(dx: number, dy: number): DrawerDirection {
  if (Math.hypot(dx, dy) < DRAWER_LOCK_SLOP_PX) return null;
  return Math.abs(dx) > DRAWER_DIRECTION_RATIO * Math.abs(dy) ? "horizontal" : "vertical";
}

/** O toque começou na zona esquerda em que o arraste sempre pode abrir a gaveta? */
export function isInOpenZone(x: number, viewportWidth: number): boolean {
  return x <= Math.max(DRAWER_EDGE_PX, viewportWidth * DRAWER_OPEN_ZONE_RATIO);
}

/**
 * Decide se a gaveta termina aberta ao soltar o dedo: um flick rápido vence; senão basta passar de
 * 50px (ou de 40% da largura, se a gaveta for estreita) no sentido do gesto.
 */
export function decideDrawerSnap({ fromOpen, dx, velocity, width }: { fromOpen: boolean; dx: number; velocity: number; width: number }): boolean {
  if (velocity >= DRAWER_FLICK_VELOCITY) return true;
  if (velocity <= -DRAWER_FLICK_VELOCITY) return false;
  const threshold = Math.min(DRAWER_SNAP_DISTANCE_PX, Math.max(1, width) * 0.4);
  return fromOpen ? dx > -threshold : dx >= threshold;
}

/** Posição (translateX) da gaveta enquanto segue o dedo, sempre entre -largura e 0. */
export function drawerOffset({ fromOpen, dx, width }: { fromOpen: boolean; dx: number; width: number }): number {
  const base = fromOpen ? 0 : -width;
  return Math.max(-width, Math.min(0, base + dx));
}

const FIELD_SELECTOR = "input, textarea, select, [contenteditable=''], [contenteditable='true'], [role='slider'], [data-no-drawer-swipe]";
const BLOCKING_LAYER_SELECTOR = ".modal-backdrop, [role='dialog'][aria-modal='true']:not(#app-sidebar), dialog[open]";
const HORIZONTAL_GESTURE_SELECTOR = "svg, canvas, [data-swipe-x], .chart-scroll, .segmented";

/** Elemento com rolagem horizontal própria que ainda pode rolar quando o dedo vai para a direita. */
function consumesRightwardSwipe(element: Element): boolean {
  if (!(element instanceof HTMLElement)) return false;
  if (element.scrollWidth <= element.clientWidth + 1 || element.scrollLeft <= 0) return false;
  const overflowX = getComputedStyle(element).overflowX;
  return overflowX === "auto" || overflowX === "scroll";
}

/**
 * O toque começou em algo que não pode virar gesto de abrir a gaveta?
 * Campos, sliders, camadas modais e listas com rolagem horizontal que ainda podem voltar sempre
 * bloqueiam. Fora da zona esquerda, gráficos e controles de arraste horizontal também bloqueiam.
 */
export function isDrawerSwipeBlocked(target: EventTarget | null, inOpenZone: boolean): boolean {
  if (typeof document === "undefined") return true;
  if (document.querySelector(BLOCKING_LAYER_SELECTOR)) return true;
  if (!(target instanceof Element)) return false;
  if (target.closest(FIELD_SELECTOR)) return true;
  for (let node: Element | null = target; node && node !== document.body; node = node.parentElement) {
    if (consumesRightwardSwipe(node)) return true;
  }
  if (!inOpenZone && target.closest(HORIZONTAL_GESTURE_SELECTOR)) return true;
  return false;
}
