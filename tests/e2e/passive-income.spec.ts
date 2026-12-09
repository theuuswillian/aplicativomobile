import { expect, test, type Page, type Route } from "@playwright/test";
import { daysAgo, navigate, noHorizontalScroll, signIn } from "./support/fake-app";

// Renda passiva: projeção mensal por ativo e por caixinha, próximos recebimentos,
// "o que essa renda já paga" e simulação — com dados simulados mais ricos que o
// padrão do fake-app (FIIs com e sem provento, ação com dividendo, caixinha com taxa).
test.use({ serviceWorkers: "block" });

const PETR4 = "90000000-0000-4000-8000-000000000001";
const MXRF11 = "90000000-0000-4000-8000-000000000002";
const TRXF11 = "90000000-0000-4000-8000-000000000003";

const baseAssets = [
  { id: PETR4, symbol: "PETR4", name: "Petrobras PN", asset_class: "stock", currency: "BRL", current_price: "38.50", price_as_of: daysAgo(0), price_source: "manual", metadata: {} },
  { id: MXRF11, symbol: "MXRF11", name: "Maxi Renda", asset_class: "fii", currency: "BRL", current_price: "8.69", price_as_of: daysAgo(0), price_source: "manual", metadata: {} },
  { id: TRXF11, symbol: "TRXF11", name: "TRX Real Estate", asset_class: "fii", currency: "BRL", current_price: "54.75", price_as_of: daysAgo(0), price_source: "manual", metadata: {} },
];
const baseOperations = [
  { id: "91000000-0000-4000-8000-000000000001", asset_id: PETR4, operation_type: "buy", operation_date: "2026-03-10", quantity: "100.00000000", unit_price: "35.00", gross_amount: "3500.00", fees: "0.00" },
  { id: "91000000-0000-4000-8000-000000000002", asset_id: MXRF11, operation_type: "buy", operation_date: daysAgo(60), quantity: "525.00000000", unit_price: "8.69", gross_amount: "4562.25", fees: "0.00" },
  { id: "91000000-0000-4000-8000-000000000003", asset_id: TRXF11, operation_type: "buy", operation_date: daysAgo(60), quantity: "31.00000000", unit_price: "54.75", gross_amount: "1697.25", fees: "0.00" },
];
const baseEvents = [
  { id: "92000000-0000-4000-8000-000000000001", asset_id: PETR4, event_type: "dividend", reference_date: "2026-05-10", payment_date: "2026-05-15", announced_amount: "120.00", received_amount: "120.00", status: "received" },
  { id: "92000000-0000-4000-8000-000000000002", asset_id: MXRF11, event_type: "distribution", reference_date: daysAgo(14), payment_date: daysAgo(10), announced_amount: "47.25", received_amount: "47.25", status: "received" },
  { id: "92000000-0000-4000-8000-000000000003", asset_id: MXRF11, event_type: "distribution", reference_date: daysAgo(2), payment_date: daysAgo(-5), announced_amount: "47.25", received_amount: "0.00", status: "announced" },
];
const baseGoals: { id: string; name: string; target_amount: string; current_amount: string; monthly_contribution: string; target_month: string | null; yield_assumption: string | null }[] = [
  { id: "80000000-0000-4000-8000-000000000001", name: "Reserva de emergência", target_amount: "10000.00", current_amount: "2500.00", monthly_contribution: "500.00", target_month: null, yield_assumption: "12" },
];

async function signInWithIncome(page: Page) {
  // Cópia nova por teste: o teste de salvamento altera os dados via PATCH e os
  // testes rodam em paralelo no mesmo worker — sem isso um teste contaminava o outro.
  const assets = structuredClone(baseAssets);
  const operations = structuredClone(baseOperations);
  const events = structuredClone(baseEvents);
  const goals = structuredClone(baseGoals);
  await signIn(page);
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "content-range" };
  const json = (route: Route, body: unknown, status = 200) =>
    route.fulfill({ status, headers: { ...cors, "content-range": "0-0/*" }, contentType: "application/json", body: JSON.stringify(body) });
  await page.route("**/rest/v1/investment_assets*", async (route) => {
    if (route.request().method() === "GET") return json(route, assets);
    if (route.request().method() === "PATCH") {
      const body = route.request().postDataJSON() as { metadata?: Record<string, unknown> };
      const id = new URL(route.request().url()).searchParams.get("id")?.replace("eq.", "");
      const asset = assets.find((item) => item.id === id);
      const metadata = { ...(asset?.metadata ?? {}), ...(body.metadata ?? {}) };
      if (asset) asset.metadata = metadata;
      return json(route, { id, metadata });
    }
    return json(route, []);
  });
  await page.route("**/rest/v1/investment_operations*", async (route) => {
    if (route.request().method() === "GET") return json(route, operations);
    return json(route, [], 201);
  });
  await page.route("**/rest/v1/income_events*", async (route) => {
    if (route.request().method() === "GET") return json(route, events);
    return json(route, [], 201);
  });
  await page.route("**/rest/v1/goals*", async (route) => {
    if (route.request().method() === "GET") return json(route, goals);
    if (route.request().method() === "PATCH") {
      const body = route.request().postDataJSON() as { yield_assumption?: number | null };
      const id = new URL(route.request().url()).searchParams.get("id")?.replace("eq.", "");
      const goal = goals.find((item) => item.id === id);
      if (goal) goal.yield_assumption = body.yield_assumption === null || body.yield_assumption === undefined ? null : String(body.yield_assumption);
      return json(route, goal ?? {});
    }
    return json(route, []);
  });
}

async function openPassiveIncome(page: Page) {
  await page.goto("/");
  await navigate(page, "investimentos");
  await expect(page.locator("#patrimonio-renda-passiva")).toBeVisible();
}

test.describe("renda passiva", () => {
  test("projeta a renda mensal por ativo e por caixinha, mostra próximos recebimentos e o que já paga", async ({ page }) => {
    await signInWithIncome(page);
    await openPassiveIncome(page);
    const panel = page.locator("#patrimonio-renda-passiva");

    // Total: MXRF11 R$ 47,25 (último provento) + PETR4 R$ 10,00 (média 12 meses)
    // + caixinha R$ 23,72 (R$ 2.500 a 12% a.a.) = R$ 80,97/mês.
    await expect(panel.getByText("R$ 80,97").first()).toBeVisible();
    await expect(panel.getByText("MXRF11", { exact: true })).toBeVisible();
    await expect(panel.getByText("525 cotas · R$ 0,09/cota · Último provento")).toBeVisible();
    await expect(panel.getByText("100 cotas · R$ 0,10/cota · Média de 12 meses")).toBeVisible();
    await expect(panel.getByText("Reserva de emergência", { exact: true })).toBeVisible();

    // Próximos 30 dias: 1 pagamento anunciado de R$ 47,25.
    await expect(panel.getByText("R$ 47,25 em 1 pagamento nos próximos 30 dias.")).toBeVisible();

    // Cobertura: despesa do mês R$ 432,95 (iFood + Uber + Supermercado + Netflix) → 19%;
    // a renda não cobre a fatura (R$ 312,75) e faltam R$ 231,78/mês para pagá-la.
    await expect(panel.getByText("Faltam R$ 351,98/mês")).toBeVisible();
    await expect(panel.getByText("Ainda não cobre nenhuma despesa listada abaixo.")).toBeVisible();
    await expect(panel.getByText("Fatura Nubank")).toBeVisible();
    await expect(panel.getByText("faltam R$ 231,78/mês de renda")).toBeVisible();
  });

  test("informar o dividendo esperado atualiza a projeção na hora", async ({ page }) => {
    await signInWithIncome(page);
    await openPassiveIncome(page);
    const panel = page.locator("#patrimonio-renda-passiva");

    // TRXF11 sem provento pede o dividendo esperado.
    const trxfRow = panel.locator("li", { hasText: "TRXF11" }).first();
    await trxfRow.getByRole("button", { name: "Informar dividendo esperado por cota" }).click();
    await trxfRow.getByLabel("Dividendo esperado por cota (R$)").fill("0,50");
    await trxfRow.getByRole("button", { name: "Salvar projeção" }).click();

    // 31 cotas × R$ 0,50 = R$ 15,50/mês a mais: total vai para R$ 96,47.
    await expect(panel.getByText("R$ 96,47").first()).toBeVisible();
    await expect(panel.getByText("31 cotas · R$ 0,50/cota · Dividendo esperado")).toBeVisible();
    await expect(panel.getByText("Dividendo esperado salvo. A projeção já foi atualizada.")).toBeVisible();
  });

  test("simulador mostra quanto a renda ficaria com mais cotas", async ({ page }) => {
    await signInWithIncome(page);
    await openPassiveIncome(page);
    const panel = page.locator("#patrimonio-renda-passiva");

    await panel.getByText("Simular: e se eu comprar mais?").click();
    await panel.getByLabel("Onde vai o dinheiro novo").selectOption({ label: "MXRF11 — R$ 0,09/cota por mês" });
    await panel.getByLabel("Cotas a mais").fill("100");
    await expect(panel.getByText("Renda mensal projetada: R$ 89,97 (hoje R$ 80,97 + R$ 9,00 com esse aporte).")).toBeVisible();
  });

  test.describe("celular", () => {
    test.use({ viewport: { width: 390, height: 844 } });
    test("não estoura a largura em 390px", async ({ page }) => {
      await signInWithIncome(page);
      await openPassiveIncome(page);
      await noHorizontalScroll(page);
    });
  });
});
