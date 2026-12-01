/**
 * Contêiner dos portais (diálogos, menus, popovers, dicas).
 * Os tokens de cor vivem em .app-shell (e o tema claro em .app-shell[data-theme="light"]), então o
 * conteúdo flutuante é montado dentro dele, e não no <body>, para herdar cores e tema.
 */
export function portalContainer(): HTMLElement | undefined {
  if (typeof document === "undefined") return undefined;
  return document.querySelector<HTMLElement>(".app-shell") ?? undefined;
}
