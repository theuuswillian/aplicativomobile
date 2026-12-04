import { expect, test, type Page } from "@playwright/test";
import { SHOTS, expectAccessible, navigate, noHorizontalScroll, signIn } from "./support/fake-app";

// Polimento premium: componente Money (hierarquia, máscara, algarismos tabulares), fonte Geist
// auto-hospedada (inclusive offline) e capturas r11 com dados fictícios em GRANAVIVA_SHOTS_DIR.

const fontSize = (page: Page, selector: string) => page.locator(selector).first().evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize));

test.describe("autenticado", () => {
  test.use({ serviceWorkers: "block" });

  test("Money: saldo com hierarquia tipográfica, algarismos tabulares, Geist e máscara de saldos", async ({ page }) => {
    test.setTimeout(60_000);
    await signIn(page);
    await page.goto("/");
    const balance = page.locator(".overview-balance-value");
    await expect(balance).toBeVisible();
    // 4.210,35 + 5.800,00 dos saldos simulados.
    await expect(balance).toHaveText(/^R\$\s10\.010,35$/);
    expect(await balance.evaluate((element) => getComputedStyle(element).fontVariantNumeric)).toContain("tabular-nums");
    expect(await balance.evaluate((element) => getComputedStyle(element).whiteSpace)).toBe("nowrap");
    const integer = await fontSize(page, ".overview-balance-value .money-int");
    expect(await fontSize(page, ".overview-balance-value .money-cents")).toBeLessThan(integer);
    expect(await fontSize(page, ".overview-balance-value .money-symbol")).toBeLessThan(integer);

    expect(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).toMatch(/^"?Geist"?/);
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.fonts.check('600 16px "Geist"'))).toBe(true);
    expect(await page.evaluate(() => [...document.fonts].some((face) => face.family.replace(/"/g, "") === "Geist" && face.status === "loaded"))).toBe(true);

    const toggle = page.getByRole("button", { name: "Ocultar saldos" });
    if (await toggle.isVisible()) {
      await toggle.click();
      await expect(balance).toHaveText(/^R\$\s•+$/);
      await expect(balance).not.toContainText("10.010");
      await page.getByRole("button", { name: "Mostrar saldos" }).click();
      await expect(balance).toHaveText(/^R\$\s10\.010,35$/);
    }
  });

  test("Money: valores de lançamentos, investimentos e orçamentos usam o mesmo componente", async ({ page }) => {
    test.setTimeout(60_000);
    await signIn(page);
    await page.goto("/");
    await expect(page.locator(".overview-balance-value")).toBeVisible();

    await navigate(page, "lancamentos");
    const section = page.locator("#gastos-lancamentos");
    await expect(section.locator(".transaction-day")).not.toHaveCount(0);
    const negative = section.locator('.money[data-money="negative"]').first();
    await expect(negative).toContainText("−R$");
    expect(await negative.evaluate((element) => getComputedStyle(element).fontVariantNumeric)).toContain("tabular-nums");

    await navigate(page, "investimentos");
    const portfolio = page.locator("#patrimonio-investimentos");
    await expect(portfolio.locator(".portfolio-total .money")).toHaveText(/R\$\s3\.850,00/);
    await expect(portfolio.locator(".investment-asset-card", { hasText: "PETR4" }).locator(".money").first()).toHaveText(/R\$\s3\.500,00/);

    await navigate(page, "orcamentos");
    await expect(page.locator("#gastos-orcamentos .money").first()).toBeVisible();
    await expect(page.locator("#gastos-recorrencias .money", { hasText: "1.800,00" }).first()).toHaveText(/^−R\$\s1\.800,00$/);
  });

  test("capturas r11 com dados fictícios", async ({ page }, testInfo) => {
    test.skip(!SHOTS || !["chromium-iphone", "chromium-desktop"].includes(testInfo.project.name), "capturas só com GRANAVIVA_SHOTS_DIR");
    test.setTimeout(90_000);
    await signIn(page);
    await page.goto("/");
    await expect(page.locator(".overview-balance-value")).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    if (testInfo.project.name === "chromium-desktop") {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${SHOTS}/r11-1440-home.png`, fullPage: true });
      return;
    }
    const width = page.viewportSize()?.width ?? 0;
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${SHOTS}/r11-${width}-home.png`, fullPage: true });
    await navigate(page, "lancamentos");
    await expect(page.locator("#gastos-lancamentos .transaction-day")).not.toHaveCount(0);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOTS}/r11-${width}-lancamentos.png`, fullPage: true });
    await navigate(page, "investimentos");
    await expect(page.locator("#patrimonio-investimentos .portfolio-total")).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOTS}/r11-${width}-investimentos.png`, fullPage: true });
    await navigate(page, "lancamentos");
    await page.locator("#gastos-lancamentos").getByRole("button", { name: "Novo lançamento" }).click();
    const form = page.getByRole("dialog", { name: "Nova despesa" });
    await expect(form.getByLabel("Descrição")).toBeFocused();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${SHOTS}/r11-${width}-novo-lancamento.png` });
  });
});

test("Geist fica no cache do Service Worker e carrega offline", async ({ page, context }) => {
  await page.goto("/");
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  const fonts = await page.evaluate(async () => {
    const source = await fetch("/sw.js", { cache: "no-store" }).then((response) => response.text());
    const cacheName = source.match(/const CACHE_NAME = "([^"]+)"/)?.[1] ?? "";
    const cache = await caches.open(cacheName);
    return (await cache.keys()).map((request) => new URL(request.url).pathname).filter((path) => path.endsWith(".woff2"));
  });
  expect(fonts.some((path) => /\/assets\/geist-latin-wght-normal-[\w-]+\.woff2$/.test(path))).toBe(true);
  expect(fonts.some((path) => /\/assets\/geist-mono-latin-wght-normal-[\w-]+\.woff2$/.test(path))).toBe(true);
  const preload = await page.locator('link[rel="preload"][as="font"]').getAttribute("href");
  expect(preload).toMatch(/^\/assets\/geist-latin-wght-normal-[\w-]+\.woff2$/);

  await context.setOffline(true);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator("#welcome-title")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const loaded = await page.evaluate(async () => {
    await document.fonts.load('600 16px "Geist"');
    return [...document.fonts].some((face) => face.family.replace(/"/g, "") === "Geist" && face.status === "loaded");
  });
  expect(loaded).toBe(true);
  await context.setOffline(false);
});

test("telas públicas continuam acessíveis com a nova fonte", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#welcome-title")).toBeVisible();
  await noHorizontalScroll(page);
  await expectAccessible(page, "Boas-vindas");
});
