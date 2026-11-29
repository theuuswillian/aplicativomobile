import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import * as navigation from "../src/components/layout/navigation";
import { SIDEBAR_GROUPS, isSidebarActive, screenTitle, type DashboardTab, type GastosView } from "../src/components/layout/navigation";
import { DRAWER_EDGE_PX, DRAWER_SNAP_DISTANCE_PX, decideDrawerSnap, drawerOffset, isInOpenZone, lockDrawerDirection } from "../src/components/layout/drawer-gesture";

const screens: Array<[DashboardTab, GastosView]> = [
  ["inicio", "lancamentos"], ["gastos", "lancamentos"], ["gastos", "contas"], ["gastos", "planejar"], ["gastos", "conexoes"],
  ["patrimonio", "lancamentos"], ["planejamento", "lancamentos"], ["relatorios", "lancamentos"], ["conta", "lancamentos"],
];

describe("navegação", () => {
  it("não tem mais barra inferior: a navegação mobile é a gaveta lateral", () => {
    expect("BOTTOM_NAV" in navigation).toBe(false);
    expect(existsSync(resolve(process.cwd(), "src/components/layout/BottomNav.tsx"))).toBe(false);
    const css = readFileSync(resolve(process.cwd(), "src/styles/app.css"), "utf8");
    expect(css).not.toContain(".bottom-nav");
    expect(css).not.toContain("--nav-height");
  });

  it("dá a cada tela um destino exato na barra lateral", () => {
    const items = SIDEBAR_GROUPS.flatMap((group) => group.items);
    for (const [tab, view] of screens) {
      expect(items.filter((item) => isSidebarActive(item, tab, view)), `${tab}/${view}`).toHaveLength(1);
    }
  });

  it("não oferece Categorias como destino de navegação", () => {
    const labels = SIDEBAR_GROUPS.flatMap((group) => group.items.map((item) => item.label.toLowerCase()));
    expect(labels.some((label) => label.includes("categoria"))).toBe(false);
  });

  it("nomeia todas as telas", () => {
    for (const [tab, view] of screens) expect(screenTitle(tab, view).length).toBeGreaterThan(3);
  });
});

describe("gesto da gaveta", () => {
  it("não depende só da borda: abre a partir dos 40% esquerdos do conteúdo", () => {
    expect(DRAWER_EDGE_PX).toBe(24);
    expect(isInOpenZone(10, 390)).toBe(true);
    expect(isInOpenZone(150, 390)).toBe(true);
    expect(isInOpenZone(160, 390)).toBe(false);
    expect(isInOpenZone(20, 40)).toBe(true);
  });
  it("trava a direção só com dominância horizontal clara (|dx| > 1,5 × |dy|)", () => {
    expect(lockDrawerDirection(4, 3)).toBeNull();
    expect(lockDrawerDirection(30, 10)).toBe("horizontal");
    expect(lockDrawerDirection(30, 20)).toBe("vertical");
    expect(lockDrawerDirection(-30, 5)).toBe("horizontal");
    expect(lockDrawerDirection(2, 40)).toBe("vertical");
  });
  it("encaixa a partir de ~50px quando o gesto é lento", () => {
    expect(DRAWER_SNAP_DISTANCE_PX).toBe(50);
    expect(decideDrawerSnap({ fromOpen: false, dx: 60, velocity: 0.1, width: 280 })).toBe(true);
    expect(decideDrawerSnap({ fromOpen: false, dx: 30, velocity: 0.1, width: 280 })).toBe(false);
    expect(decideDrawerSnap({ fromOpen: true, dx: -60, velocity: -0.1, width: 280 })).toBe(false);
    expect(decideDrawerSnap({ fromOpen: true, dx: -30, velocity: -0.1, width: 280 })).toBe(true);
  });
  it("um flick rápido decide mesmo com pouca distância", () => {
    expect(decideDrawerSnap({ fromOpen: false, dx: 20, velocity: 0.9, width: 280 })).toBe(true);
    expect(decideDrawerSnap({ fromOpen: true, dx: -20, velocity: -0.9, width: 280 })).toBe(false);
  });
  it("a gaveta segue o dedo sem passar dos limites", () => {
    expect(drawerOffset({ fromOpen: false, dx: 100, width: 280 })).toBe(-180);
    expect(drawerOffset({ fromOpen: false, dx: 400, width: 280 })).toBe(0);
    expect(drawerOffset({ fromOpen: true, dx: -50, width: 280 })).toBe(-50);
    expect(drawerOffset({ fromOpen: true, dx: 50, width: 280 })).toBe(0);
  });
});
