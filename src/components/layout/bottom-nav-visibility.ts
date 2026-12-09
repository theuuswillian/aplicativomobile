/**
 * Decisão pura de visibilidade da barra inferior do mobile: some ao rolar para
 * baixo, volte ao rolar para cima. Só some depois de passar do topo (para não
 * piscar no carregamento) e ignora tremidas menores que o limiar de direção.
 */
export type BottomNavScrollState = { hidden: boolean; lastY: number };

/** Abaixo desta rolagem a barra nunca some: no topo ela está sempre visível. */
export const BOTTOM_NAV_HIDE_AFTER_Y_PX = 72;
/** Variação mínima de rolagem para trocar de direção (zona morta anti-tremida). */
export const BOTTOM_NAV_DIRECTION_DELTA_PX = 8;

export function decideBottomNavHidden(state: BottomNavScrollState, y: number): BottomNavScrollState {
  if (y <= 0) return { hidden: false, lastY: y };
  if (y > state.lastY + BOTTOM_NAV_DIRECTION_DELTA_PX && y > BOTTOM_NAV_HIDE_AFTER_Y_PX) return { hidden: true, lastY: y };
  if (y < state.lastY - BOTTOM_NAV_DIRECTION_DELTA_PX) return { hidden: false, lastY: y };
  return state;
}
