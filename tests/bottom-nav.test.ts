import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { decideBottomNavHidden } from "../src/components/layout/bottom-nav-visibility";

describe("barra inferior some ao rolar para baixo e volta ao rolar para cima", () => {
  it("some ao rolar para baixo além do topo", () => {
    expect(decideBottomNavHidden({ hidden: false, lastY: 0 }, 200).hidden).toBe(true);
  });

  it("não some no topo da página nem em rolagem curta", () => {
    expect(decideBottomNavHidden({ hidden: false, lastY: 0 }, 0).hidden).toBe(false);
    expect(decideBottomNavHidden({ hidden: true, lastY: 0 }, 0).hidden).toBe(false);
    expect(decideBottomNavHidden({ hidden: false, lastY: 100 }, 105).hidden).toBe(false);
    expect(decideBottomNavHidden({ hidden: false, lastY: 0 }, 50).hidden).toBe(false);
  });

  it("reaparece ao rolar para cima", () => {
    expect(decideBottomNavHidden({ hidden: true, lastY: 500 }, 400).hidden).toBe(false);
  });

  it("ignora tremida pequena (zona morta)", () => {
    expect(decideBottomNavHidden({ hidden: false, lastY: 200 }, 204)).toEqual({ hidden: false, lastY: 200 });
    expect(decideBottomNavHidden({ hidden: true, lastY: 200 }, 196)).toEqual({ hidden: true, lastY: 200 });
  });

  it("o CSS esconde a barra com translate e transição suave", () => {
    const css = readFileSync(resolve(process.cwd(), "src/styles/app.css"), "utf8");
    expect(css).toContain(".bottom-nav--hidden");
    expect(css).toContain("translateY(110%)");
    expect(css).toContain("transition: transform");
  });
});

describe("cartão visual sem sobreposição e sem cores de marca", () => {
  it("o chip é plano e escuro, sem gradiente dourado", () => {
    const css = readFileSync(resolve(process.cwd(), "src/styles/app.css"), "utf8");
    const chip = css.match(/\.finance-visual-chip \{[^}]*\}/)?.[0] ?? "";
    expect(chip).not.toContain("linear-gradient");
    expect(chip).not.toContain("#d4af37");
    expect(chip).toContain("#26262b");
  });

  it("o cartão visual não usa bloco absoluto no rodapé", () => {
    const src = readFileSync(resolve(process.cwd(), "src/features/accounts/FinanceCards.tsx"), "utf8");
    expect(src).not.toContain("absolute right-4 bottom-4");
    expect(src).toContain("flex-col justify-between");
  });

  it("a marca Mastercard não usa círculos brancos preenchidos", () => {
    const src = readFileSync(resolve(process.cwd(), "src/features/accounts/FinanceCards.tsx"), "utf8");
    expect(src).not.toMatch(/rounded-full bg-current/);
    expect(src).toContain("border-current");
  });

  it("os logos de banco são exibidos em monocromático", () => {
    const src = readFileSync(resolve(process.cwd(), "src/features/accounts/FinanceCards.tsx"), "utf8");
    expect(src.match(/grayscale/g)?.length).toBeGreaterThanOrEqual(2);
  });
});
