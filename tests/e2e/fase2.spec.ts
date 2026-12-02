import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Fase 2 da migração para Tailwind: Lançamentos agrupados por dia, filtros, menu ⋯, esqueletos
// e as demais telas migradas com dados fictícios (Supabase simulado). Capturas em GRANAVIVA_SHOTS_DIR.
test.use({ serviceWorkers: "block" });

const USER_ID = "11111111-1111-4111-8111-111111111111";
const ACCOUNT_ID = "40000000-0000-4000-8000-000000000001";
const ACCOUNT_2 = "40000000-0000-4000-8000-000000000002";
const CARD_ID = "50000000-0000-4000-8000-000000000001";
const CAT_MERCADO = "60000000-0000-4000-8000-000000000001";
const CAT_TRANSPORTE = "60000000-0000-4000-8000-000000000002";
const CAT_SALARIO = "60000000-0000-4000-8000-000000000003";
const SHOTS = process.env.GRANAVIVA_SHOTS_DIR;

const now = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
const iso = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const daysAgo = (days: number) => iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - days));
const today = daysAgo(0);

let txSeq = 0;
const tx = (day: number, kind: "income" | "expense" | "transfer", description: string, amount: number, extra: Record<string, unknown> = {}) => ({
  id: `70000000-0000-4000-8000-${String(++txSeq).padStart(12, "0")}`, kind, status: "paid", payment_method: kind === "expense" ? "pix" : null, amount,
  transaction_date: daysAgo(day), description, account_id: kind === "transfer" ? null : ACCOUNT_ID, card_id: null,
  transfer_from_account_id: kind === "transfer" ? ACCOUNT_ID : null, transfer_to_account_id: kind === "transfer" ? ACCOUNT_2 : null, category_id: null, ...extra,
});

const TRANSACTIONS = [
  tx(0, "expense", "iFood *Restaurante", 45.9, { category_id: CAT_MERCADO }),
  tx(0, "expense", "Uber *Viagem", 18.4, { category_id: CAT_TRANSPORTE }),
  tx(1, "income", "Salário Empresa Exemplo", 6500, { category_id: CAT_SALARIO }),
  tx(1, "expense", "Supermercado Bom Preço", 312.75, { category_id: CAT_MERCADO, payment_method: "credit", account_id: null, card_id: CARD_ID }),
  tx(3, "transfer", "Reserva mensal", 800),
  tx(3, "expense", "Conta de luz", 189.3, { status: "planned" }),
  tx(6, "expense", "Netflix", 55.9),
];

type Options = { holdTransactions?: Promise<void> };

async function signIn(page: Page, options: Options = {}) {
  const user = { id: USER_ID, aud: "authenticated", role: "authenticated", email: "ana@granaviva.invalid", app_metadata: { provider: "email" }, user_metadata: { name: "Ana Exemplo" }, created_at: "2025-12-31T21:00:00Z" };
  const b64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const token = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: USER_ID, role: "authenticated", aud: "authenticated", exp: Math.floor(Date.now() / 1000) + 3600 })}.sig`;
  const tables: Record<string, unknown[]> = {
    accounts: [
      { id: ACCOUNT_ID, name: "Conta principal", account_type: "checking", opening_balance: 1000, opening_balance_date: "2026-01-01", is_primary: true, institution_name: "Nubank", institution_code: "260", institution_logo_key: "nubank" },
      { id: ACCOUNT_2, name: "Reserva", account_type: "savings", opening_balance: 5000, opening_balance_date: "2026-01-01", is_primary: false, institution_name: null, institution_code: null, institution_logo_key: null },
    ],
    cards: [{ id: CARD_ID, name: "Cartão roxo", institution_name: "Nubank", last_four: "4321", brand: "Mastercard", credit_limit: 5000, closing_day: 5, due_day: 12, is_archived: false }],
    categories: [
      { id: CAT_MERCADO, name: "Mercado", kind: "expense", color: null, icon: "ShoppingCart" },
      { id: CAT_TRANSPORTE, name: "Transporte", kind: "expense", color: null, icon: "Bus" },
      { id: CAT_SALARIO, name: "Salário", kind: "income", color: null, icon: null },
    ],
    transactions: TRANSACTIONS,
    budgets: [
      { id: "61000000-0000-4000-8000-000000000001", category_id: CAT_MERCADO, year: now.getFullYear(), month: now.getMonth() + 1, limit_amount: "800.00" },
      { id: "61000000-0000-4000-8000-000000000002", category_id: CAT_TRANSPORTE, year: now.getFullYear(), month: now.getMonth() + 1, limit_amount: "15.00" },
    ],
    recurrence_rules: [{ id: "62000000-0000-4000-8000-000000000001", name: "Aluguel", kind: "expense", amount: "1800.00", frequency: "monthly", interval_count: 1, weekday: null, month_day: 5, month_of_year: null, starts_on: "2026-01-05", ends_on: null, next_occurrence_on: daysAgo(-10), account_id: ACCOUNT_ID, card_id: null, is_active: true }],
    goals: [{ id: "80000000-0000-4000-8000-000000000001", name: "Reserva de emergência", target_amount: "10000.00", current_amount: "2500.00", monthly_contribution: "500.00", target_month: null }],
    investment_assets: [{ id: "90000000-0000-4000-8000-000000000001", symbol: "PETR4", name: "Petrobras PN", asset_class: "stock", currency: "BRL", current_price: "38.50", price_as_of: today, price_source: "manual", metadata: {} }],
    investment_operations: [{ id: "91000000-0000-4000-8000-000000000001", asset_id: "90000000-0000-4000-8000-000000000001", operation_type: "buy", operation_date: "2026-03-10", quantity: "100.00000000", unit_price: "35.00", gross_amount: "3500.00", fees: "0.00" }],
  };
  await page.route("https://test.supabase.co/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "content-range" };
    const json = (body: unknown, status = 200) => route.fulfill({ status, headers: { ...cors, "content-range": "0-0/*" }, contentType: "application/json", body: JSON.stringify(body) });
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (url.pathname === "/auth/v1/user") return json(user);
    if (url.pathname.startsWith("/functions/v1/")) {
      return json({ data: url.pathname.endsWith("minhas-preferencias") ? { theme: "dark" } : url.pathname.endsWith("whatsapp-vincular") ? { linked: false } : [] });
    }
    if (url.pathname === "/rest/v1/rpc/get_account_balances") return json([{ account_id: ACCOUNT_ID, balance: 4210.35 }, { account_id: ACCOUNT_2, balance: 5800 }]);
    if (url.pathname.startsWith("/rest/v1/rpc/")) return json({});
    const table = url.pathname.split("/").pop() ?? "";
    if (request.method() !== "GET") return json([], 201);
    if (table === "transactions" && options.holdTransactions) await options.holdTransactions;
    return json(tables[table] ?? []);
  });
  await page.addInitScript(({ sessionUser, accessToken }) => {
    localStorage.setItem("sb-test-auth-token", JSON.stringify({ access_token: accessToken, token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "r", user: sessionUser }));
  }, { sessionUser: user, accessToken: token });
}

const navigate = async (page: Page, id: string) => {
  const menu = page.getByRole("button", { name: "Abrir menu" });
  if (await menu.isVisible()) await menu.click();
  await page.locator(`.sidebar [data-nav="${id}"]`).click();
};

async function expectAccessible(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(results.violations.map((violation) => ({ id: violation.id, impact: violation.impact, help: violation.help, targets: violation.nodes.map((node) => node.target) })), label).toEqual([]);
}

async function noHorizontalScroll(page: Page) {
  const size = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, content: document.documentElement.scrollWidth }));
  expect(size.content).toBeLessThanOrEqual(size.viewport);
}

test("lançamentos: grupos por dia com total, filtros, menu ⋯ e acessibilidade", async ({ page }) => {
  test.setTimeout(60_000);
  await signIn(page);
  await page.goto("/");
  await expect(page.locator(".overview-balance-value")).toBeVisible();
  await navigate(page, "lancamentos");
  const section = page.locator("#gastos-lancamentos");
  await expect(section).toBeVisible();

  const days = section.locator(".transaction-day");
  await expect(days).toHaveCount(4);
  await expect(days.first().locator("h3")).toContainText("Hoje");
  await expect(days.nth(1).locator("h3")).toContainText("Ontem");
  // Hoje: −45,90 −18,40 = −64,30. Ontem: +6.500,00 −312,75 = +6.187,25. Transferência não entra no saldo do dia.
  await expect(days.first().locator(".day-total")).toHaveText(/−R\$\s?64,30/);
  await expect(days.nth(1).locator(".day-total")).toHaveText(/\+R\$\s?6\.187,25/);
  const header = days.first().locator(".transaction-day-header");
  expect(await header.evaluate((element) => getComputedStyle(element).position)).toBe("sticky");
  const amount = section.locator(".transaction-main").first().locator("strong").last();
  expect(await amount.evaluate((element) => getComputedStyle(element).fontVariantNumeric)).toContain("tabular-nums");

  const filters = section.getByRole("group", { name: "Filtrar lançamentos" });
  await expect(filters.getByRole("button", { name: /Todos/ })).toHaveAttribute("aria-pressed", "true");
  await filters.getByRole("button", { name: /Receitas/ }).click();
  await expect(filters.getByRole("button", { name: /Receitas/ })).toHaveAttribute("aria-pressed", "true");
  await expect(section.locator(".transaction-list li")).toHaveCount(1);
  await expect(section.locator(".transaction-list li")).toContainText("Salário Empresa Exemplo");
  await filters.getByRole("button", { name: /Previstos/ }).click();
  await expect(section.locator(".transaction-list li")).toHaveCount(1);
  await expect(section.locator(".transaction-list li")).toContainText("Previsto");
  await filters.getByRole("button", { name: /Transferências/ }).click();
  await expect(section.locator(".transaction-list li")).toHaveCount(1);
  await expect(section.locator(".transaction-list li")).toContainText("Conta principal → Reserva");
  await filters.getByRole("button", { name: /Todos/ }).click();
  await expect(section.locator(".transaction-list li")).toHaveCount(TRANSACTIONS.length);

  // Tocar na linha mostra os detalhes; o menu ⋯ tem Editar e Excluir.
  const row = section.locator(".transaction-list li", { hasText: "Supermercado Bom Preço" });
  await row.locator(".transaction-main").click();
  await expect(row.locator(".transaction-main")).toHaveAttribute("aria-expanded", "true");
  await expect(row.locator(".transaction-details")).toContainText("Cartão roxo");
  await row.getByRole("button", { name: "Ações do lançamento Supermercado Bom Preço" }).click();
  await expect(page.getByRole("menuitem", { name: "Excluir" })).toBeVisible();
  await page.getByRole("menuitem", { name: "Editar" }).click();
  await expect(row.locator(".transaction-edit-form").getByLabel("Valor (R$)")).toHaveValue("312,75");
  const touch = await row.getByRole("button", { name: /^Ações do lançamento/ }).boundingBox();
  expect(Math.round(touch?.height ?? 0)).toBeGreaterThanOrEqual(44);
  await noHorizontalScroll(page);
  await expectAccessible(page, "Lançamentos");
});

test("lançamentos: esqueleto no formato da lista enquanto os dados carregam", async ({ page }) => {
  test.setTimeout(45_000);
  // A resposta de lançamentos fica retida até o teste liberar: o esqueleto é conferido sem depender de tempo.
  let release: () => void = () => undefined;
  const holdTransactions = new Promise<void>((resolve) => { release = resolve; });
  await signIn(page, { holdTransactions });
  await page.goto("/");
  await navigate(page, "lancamentos");
  const section = page.locator("#gastos-lancamentos");
  await expect(section).toHaveAttribute("aria-busy", "true");
  await expect(section.locator("[data-slot=skeleton]").first()).toBeVisible();
  await expect(section.locator(".transaction-day")).toHaveCount(0);
  release();
  await expect(section).not.toHaveAttribute("aria-busy", "true", { timeout: 15_000 });
  await expect(section.locator(".transaction-day")).toHaveCount(4);
});

const SCREENS: Array<{ nav: string; name: string; ready: (page: Page) => Promise<void> }> = [
  { nav: "lancamentos", name: "lancamentos", ready: async (page) => { await expect(page.locator("#gastos-lancamentos .transaction-day").first()).toBeVisible(); } },
  { nav: "cartoes", name: "contas", ready: async (page) => { await expect(page.locator("#gastos-contas .finance-account-card").first()).toBeVisible(); } },
  { nav: "orcamentos", name: "orcamentos", ready: async (page) => { await expect(page.locator("#gastos-orcamentos")).toBeVisible(); } },
  { nav: "conexoes", name: "conexoes", ready: async (page) => { await expect(page.locator("#gastos-integracoes")).toBeVisible(); } },
  { nav: "investimentos", name: "investimentos", ready: async (page) => { await expect(page.locator("#patrimonio-investimentos")).toBeVisible(); } },
  { nav: "metas", name: "metas", ready: async (page) => { await expect(page.locator("#planejamento-metas")).toBeVisible(); } },
  { nav: "ajustes", name: "ajustes", ready: async (page) => { await expect(page.locator("#conta")).toBeVisible(); } },
];

test("telas migradas: sem rolagem horizontal, acessíveis e capturas com dados fictícios", async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  await signIn(page);
  await page.goto("/");
  await expect(page.locator(".overview-balance-value")).toBeVisible();
  const width = page.viewportSize()?.width ?? 0;
  for (const screen of SCREENS) {
    await navigate(page, screen.nav);
    await screen.ready(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    await noHorizontalScroll(page);
    await expectAccessible(page, screen.name);
    if (SHOTS && testInfo.project.name === "chromium-iphone") await page.screenshot({ path: `${SHOTS}/r9-${width}-${screen.name}.png`, fullPage: true });
  }
  if (SHOTS && testInfo.project.name === "chromium-desktop") {
    await page.setViewportSize({ width: 1440, height: 900 });
    await navigate(page, "lancamentos");
    await SCREENS[0].ready(page);
    await page.screenshot({ path: `${SHOTS}/r9-1440-lancamentos.png`, fullPage: true });
  }
});
