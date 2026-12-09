import { expect, test } from "@playwright/test";
import { noHorizontalScroll, signIn } from "./support/fake-app";

// Inicial enxuta (variante 4 — grade compacta): briefing curto, grade 2 colunas com um
// número por cartão, último lançamento e linha Orçamentos · Radar. Sem gráfico de fluxo,
// sem atalhos e sem "Registrar rapidamente"; a única entrada de lançamento é o "+" do cabeçalho.
test.use({ serviceWorkers: "block" });

test("inicial compacta: 6 cartões, nenhum número repetido, sem gráfico de fluxo", async ({ page }) => {
  await signIn(page);
  await page.goto("/");
  const grid = page.locator(".overview-grid");
  await expect(page.locator(".overview-balance-value")).toContainText("10.010,35");

  // Manchete do Pierre: o orçamento de Transporte estourou o limite de R$ 15,00.
  await expect(page.locator(".briefing-card")).toContainText("Orçamento de Transporte estourou em 23%");

  // Grade compacta: 6 cartões, um número por cartão.
  const cards = grid.locator(".overview-compact-grid .compact-card");
  await expect(cards).toHaveCount(6);
  await expect(cards.nth(0)).toContainText("10.010,35");
  await expect(cards.nth(0)).toContainText("Patrimônio total R$ 13.860,35");
  await expect(cards.nth(1)).toContainText("6.500,00");
  await expect(cards.nth(1)).toContainText("4 despesas no mês");
  await expect(cards.nth(2)).toContainText("R$ 0,00");
  await expect(cards.nth(2)).toContainText("Nada a receber no mês");
  await expect(cards.nth(3)).toContainText("312,75");
  await expect(cards.nth(3)).toContainText("Vence dia 12 · disponível R$ 4.687,25");
  // Maior categoria: Mercado (R$ 358,65 de R$ 377,05) — a Netflix, sem categoria, não entra.
  await expect(cards.nth(4)).toContainText("95%");
  await expect(cards.nth(4)).toContainText("Mercado · R$ 358,65");
  await expect(cards.nth(5)).toContainText("25%");
  await expect(cards.nth(5)).toContainText("R$ 2.500,00 de R$ 10.000,00");

  // Nenhum número repetido na inicial: cada valor aparece uma única vez.
  const text = (await grid.innerText()).replace(/\s+/g, " ");
  for (const value of ["10.010,35", "13.860,35", "6.500,00", "312,75", "4.687,25", "358,65"]) {
    expect(text.split(value).length - 1).toBe(1);
  }

  // Sem gráfico de fluxo, herói, atalhos nem "Registrar rapidamente" na inicial.
  await expect(grid.locator(".overview-hero")).toHaveCount(0);
  await expect(grid.locator(".kpi-card")).toHaveCount(0);
  await expect(grid.locator(".briefing-shortcut")).toHaveCount(0);
  await expect(page.getByRole("group", { name: "Registrar rapidamente" })).toHaveCount(0);
  await expect(page.getByRole("group", { name: "Receitas e despesas realizadas nos últimos meses" })).toHaveCount(0);

  // Último lançamento e linha Orçamentos · Radar.
  await expect(page.locator(".overview-last-tx")).toContainText("iFood *Restaurante");
  await expect(page.locator(".overview-budgets-radar")).toContainText("2 limites · 0 alertas");

  // Uma só entrada de lançamento: o "+" do cabeçalho.
  await expect(page.getByRole("button", { name: "Novo lançamento" })).toHaveCount(1);
  await noHorizontalScroll(page);
});

test("inicial compacta: cabe em ~1,5 rolagem e sem overflow horizontal em 390px e 320px", async ({ page }) => {
  await signIn(page);
  await page.goto("/");
  await expect(page.locator(".overview-balance-value")).toBeVisible();
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(page.locator(".overview-compact-grid .compact-card")).toHaveCount(6);
    await noHorizontalScroll(page);
  }
  // ~1,5 rolagem de celular: o conteúdo cabe em pouco mais de uma altura de tela.
  const ratio = await page.evaluate(() => document.documentElement.scrollHeight / window.innerHeight);
  expect(ratio).toBeLessThanOrEqual(1.6);
});
