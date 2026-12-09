import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { settleAnimations } from "./support/fake-app";

// "Apagar todos os dados" na Zona de perigo de Ajustes, com Supabase simulado e dados fictícios.
// Captura do diálogo aberto em GRANAVIVA_SHOTS_DIR (perfil chromium-iphone, 390px).
test.use({ serviceWorkers: "block" });

const USER_ID = "11111111-1111-4111-8111-111111111111";
const ACCOUNT_ID = "40000000-0000-4000-8000-000000000001";
const CAT_MERCADO = "60000000-0000-4000-8000-000000000001";
const SHOTS = process.env.GRANAVIVA_SHOTS_DIR;

const now = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
const iso = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const daysAgo = (days: number) => iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - days));

const TRANSACTIONS = [
  { id: "70000000-0000-4000-8000-000000000001", kind: "expense", status: "paid", payment_method: "pix", amount: 45.9, transaction_date: daysAgo(0), description: "Padaria Pão Quente", account_id: ACCOUNT_ID, card_id: null, transfer_from_account_id: null, transfer_to_account_id: null, category_id: CAT_MERCADO },
  { id: "70000000-0000-4000-8000-000000000002", kind: "income", status: "paid", payment_method: null, amount: 4200, transaction_date: daysAgo(1), description: "Salário Empresa Exemplo", account_id: ACCOUNT_ID, card_id: null, transfer_from_account_id: null, transfer_to_account_id: null, category_id: null },
];

type MockState = { resetDone: boolean; resetBodies: unknown[]; exportCalls: number; failReset: boolean };

async function signIn(page: Page, options: { failReset?: boolean } = {}): Promise<MockState> {
  const state: MockState = { resetDone: false, resetBodies: [], exportCalls: 0, failReset: Boolean(options.failReset) };
  const user = { id: USER_ID, aud: "authenticated", role: "authenticated", email: "ana@granaviva.invalid", app_metadata: { provider: "email" }, user_metadata: { name: "Ana Exemplo" }, created_at: "2026-01-01T09:00:00.000Z" };
  const b64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const token = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: USER_ID, role: "authenticated", aud: "authenticated", exp: Math.floor(Date.now() / 1000) + 3600 })}.sig`;
  const tables: Record<string, unknown[]> = {
    accounts: [{ id: ACCOUNT_ID, name: "Conta principal", account_type: "checking", opening_balance: 1000, opening_balance_date: "2026-01-01", is_primary: true, institution_name: "Nubank", institution_code: "260", institution_logo_key: "nubank" }],
    categories: [{ id: CAT_MERCADO, name: "Mercado", kind: "expense", color: null, icon: "ShoppingCart" }],
    transactions: TRANSACTIONS,
    goals: [{ id: "80000000-0000-4000-8000-000000000001", name: "Reserva de emergência", target_amount: "10000.00", current_amount: "2500.00", monthly_contribution: "500.00", target_month: null }],
  };
  await page.route("https://test.supabase.co/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "content-range" };
    const json = (body: unknown, status = 200) => route.fulfill({ status, headers: { ...cors, "content-range": "0-0/*" }, contentType: "application/json", body: JSON.stringify(body) });
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (url.pathname === "/auth/v1/user") return json(user);
    if (url.pathname === "/functions/v1/apagar-dados") {
      state.resetBodies.push(request.postDataJSON());
      if (state.failReset) return json({ error: { code: "INTERNAL_ERROR", message: "Erro interno." } }, 500);
      state.resetDone = true;
      return json({ data: { reset: true, removed_receipts: 2, pending_receipts: 0 } });
    }
    if (url.pathname === "/functions/v1/exportar-dados") {
      state.exportCalls += 1;
      return json({ data: { user: { id: USER_ID }, tables: { transactions: state.resetDone ? [] : TRANSACTIONS } } });
    }
    if (url.pathname.startsWith("/functions/v1/")) {
      return json({ data: url.pathname.endsWith("minhas-preferencias") ? { theme: "dark" } : url.pathname.endsWith("whatsapp-vincular") ? { linked: false } : url.pathname.endsWith("minha-conta") ? { profile: { id: USER_ID, display_name: "Ana Exemplo" } } : [] });
    }
    if (url.pathname === "/rest/v1/rpc/get_account_balances") return json(state.resetDone ? [] : [{ account_id: ACCOUNT_ID, balance: 5154.1 }]);
    if (url.pathname.startsWith("/rest/v1/rpc/")) return json({});
    const table = url.pathname.split("/").pop() ?? "";
    if (request.method() !== "GET") return json([], 201);
    return json(state.resetDone ? [] : tables[table] ?? []);
  });
  await page.addInitScript(({ sessionUser, accessToken }) => {
    localStorage.setItem("sb-test-auth-token", JSON.stringify({ access_token: accessToken, token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "r", user: sessionUser }));
  }, { sessionUser: user, accessToken: token });
  return state;
}

const navigate = async (page: Page, id: string) => {
  const menu = page.getByRole("button", { name: "Abrir menu" });
  if (await menu.isVisible()) await menu.click();
  await page.locator(`.sidebar [data-nav="${id}"]`).click();
};

async function expectAccessible(page: Page, label: string) {
  await settleAnimations(page);
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(results.violations.map((violation) => ({ id: violation.id, impact: violation.impact, help: violation.help, targets: violation.nodes.map((node) => node.target) })), label).toEqual([]);
}

async function openResetDialog(page: Page) {
  await navigate(page, "ajustes");
  const zone = page.locator("#conta section", { has: page.getByRole("heading", { name: "Zona de perigo" }) });
  await expect(zone).toBeVisible();
  await zone.getByRole("button", { name: "Apagar todos os dados" }).click();
  const dialog = page.getByRole("dialog", { name: "Apagar todos os dados?" });
  await expect(dialog).toBeVisible();
  await dialog.evaluate((element) => Promise.all(element.getAnimations({ subtree: true }).map((animation) => animation.finished.catch(() => undefined))));
  return dialog;
}

test("zona de perigo: fica entre privacidade e sair, explica o que é apagado e exige APAGAR", async ({ page }, testInfo) => {
  test.setTimeout(60_000);
  const state = await signIn(page);
  await page.goto("/");
  await expect(page.locator(".overview-balance-value")).toBeVisible();
  await navigate(page, "ajustes");

  // Ordem em Ajustes: "Dados e privacidade" → "Zona de perigo" → "Sair da conta".
  const order = await page.locator("#conta").evaluate((section) => {
    const headings = [...section.querySelectorAll("h2, h3")];
    const privacy = headings.find((node) => node.textContent?.includes("Dados e privacidade"));
    const danger = headings.find((node) => node.textContent?.includes("Zona de perigo"));
    const signOut = [...section.querySelectorAll("button")].find((node) => node.textContent?.includes("Sair da conta"));
    const before = (a?: Element, b?: Element) => Boolean(a && b && (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING));
    return { privacyBeforeDanger: before(privacy, danger), dangerBeforeSignOut: before(danger, signOut) };
  });
  expect(order).toEqual({ privacyBeforeDanger: true, dangerBeforeSignOut: true });

  const dialog = await openResetDialog(page);
  await expect(dialog.getByRole("list", { name: "Será apagado" })).toContainText("Lançamentos");
  await expect(dialog.getByRole("list", { name: "Continua" })).toContainText("WhatsApp");
  const field = dialog.getByLabel("Digite APAGAR para confirmar");
  const confirm = dialog.getByRole("button", { name: "Apagar dados" });
  await expect(field).toHaveAttribute("autocapitalize", "characters");
  await expect(field).toHaveCSS("font-size", "16px");
  expect(Math.round((await field.boundingBox())?.height ?? 0)).toBeGreaterThanOrEqual(44);
  expect(Math.round((await confirm.boundingBox())?.height ?? 0)).toBeGreaterThanOrEqual(40);
  await expect(confirm).toBeDisabled();
  await field.fill("apagar");
  await expect(confirm).toBeDisabled();
  await field.fill("APAGA");
  await expect(confirm).toBeDisabled();
  await field.fill("APAGAR");
  await expect(confirm).toBeEnabled();
  await expectAccessible(page, "Diálogo Apagar todos os dados");
  if (SHOTS && testInfo.project.name === "chromium-iphone") {
    await field.blur();
    await dialog.evaluate((element) => { element.scrollTop = 0; });
    await page.screenshot({ path: `${SHOTS}/r11-${page.viewportSize()?.width ?? 0}-apagar-dados.png` });
  }

  // A exportação continua disponível de dentro do diálogo.
  await dialog.getByRole("button", { name: "Exportar meus dados" }).click();
  await expect.poll(() => state.exportCalls).toBe(1);

  // Cancelar fecha sem chamar o servidor e limpa a confirmação.
  await dialog.getByRole("button", { name: "Cancelar" }).click();
  await expect(dialog).toBeHidden();
  expect(state.resetBodies).toEqual([]);
  const reopened = await openResetDialog(page);
  await expect(reopened.getByLabel("Digite APAGAR para confirmar")).toHaveValue("");
  await page.keyboard.press("Escape");
  await expect(reopened).toBeHidden();
  await expect(page.getByRole("button", { name: "Apagar todos os dados" })).toBeFocused();
});

test("apagar todos os dados: confirma com APAGAR e volta para a Visão geral vazia", async ({ page }) => {
  test.setTimeout(60_000);
  const state = await signIn(page);
  await page.goto("/");
  await expect(page.locator(".overview-balance-value")).toBeVisible();
  await navigate(page, "lancamentos");
  // A massa inclui o dia anterior, que pode cair no mês anterior no dia 1º.
  await page.locator("#gastos-lancamentos").getByRole("button", { name: "Todos os meses" }).click();
  await expect(page.locator("#gastos-lancamentos .transaction-list li")).toHaveCount(TRANSACTIONS.length);

  const dialog = await openResetDialog(page);
  await dialog.getByLabel("Digite APAGAR para confirmar").fill("APAGAR");
  await dialog.getByRole("button", { name: "Apagar dados" }).click();
  await expect(dialog).toBeHidden();
  expect(state.resetBodies).toEqual([{ confirmation: "APAGAR" }]);
  await expect(page.getByText("Dados apagados. Você pode recomeçar do zero.")).toBeVisible();
  await expect(page.locator("#screen-title")).toHaveText("Visão Geral");
  // Conta zerada: a inicial enxuta mostra o cartão de boas-vindas, não a linha de último lançamento.
  await expect(page.getByRole("region", { name: "Resumo financeiro" }).getByText("Seu painel começa aqui")).toBeVisible();
  await expect(page.getByText("Padaria Pão Quente")).toHaveCount(0);
  await navigate(page, "lancamentos");
  await expect(page.locator("#gastos-lancamentos .transaction-list li")).toHaveCount(0);
  await navigate(page, "metas");
  await expect(page.getByText("Reserva de emergência")).toHaveCount(0);
  await expectAccessible(page, "Metas depois de apagar");
});

test("apagar todos os dados: falha no servidor mantém o diálogo aberto e os dados na tela", async ({ page }) => {
  test.setTimeout(60_000);
  const state = await signIn(page, { failReset: true });
  await page.goto("/");
  await expect(page.locator(".overview-balance-value")).toBeVisible();

  const dialog = await openResetDialog(page);
  const field = dialog.getByLabel("Digite APAGAR para confirmar");
  await field.fill("APAGAR");
  await field.press("Enter");
  const alert = dialog.getByRole("alert");
  await expect(alert).toHaveText("Não foi possível apagar seus dados agora. Tente novamente em instantes.");
  await expect(dialog).toBeVisible();
  await expect(field).toHaveValue("APAGAR");
  await expect(dialog.getByRole("button", { name: "Apagar dados" })).toBeEnabled();
  expect(state.resetBodies).toHaveLength(1);
  await expectAccessible(page, "Diálogo com erro");

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await navigate(page, "lancamentos");
  // A massa inclui o dia anterior, que pode cair no mês anterior no dia 1º.
  await page.locator("#gastos-lancamentos").getByRole("button", { name: "Todos os meses" }).click();
  await expect(page.locator("#gastos-lancamentos .transaction-list li")).toHaveCount(TRANSACTIONS.length);
  await expect(page.getByText("Padaria Pão Quente")).toBeVisible();
});
