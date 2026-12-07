import { expect, test, type Page } from "@playwright/test";

// Rodada 6: logos de operadoras/academia/varejo/aérea, "Novo lançamento" no cabeçalho da lista,
// campo de arquivo em português, valor do comprovante com máscara, metas antes de "valores a receber"
// e seletor de tipos de investimento em duas colunas no celular. Supabase simulado.
test.use({ serviceWorkers: "block" });

const USER_ID = "11111111-1111-4111-8111-111111111111";
const ACCOUNT_ID = "40000000-0000-4000-8000-000000000001";
const SHOTS = process.env.GRANAVIVA_SHOTS_DIR;

const TRANSACTIONS = [
  ["VIVO FIBRA 11/2026", "149.90"],
  ["CLARO S.A.", "59.90"],
  ["TIM CELULAR S.A.", "49.99"],
  ["SMARTFIT ESCOLA DE GINASTICA", "119.90"],
  ["MERCADOLIVRE*VENDEDOR", "230.00"],
  ["GOL LINHAS AEREAS", "689.40"],
].map(([description, amount], index) => ({
  id: `70000000-0000-4000-8000-00000000000${index + 1}`, kind: "expense", status: "paid", payment_method: "pix", amount,
  transaction_date: `2026-11-${String(20 + index).padStart(2, "0")}`, description, account_id: ACCOUNT_ID, card_id: null,
  transfer_from_account_id: null, transfer_to_account_id: null, category_id: null,
}));

async function signIn(page: Page, receiptAmount = "1234.5") {
  const user = { id: USER_ID, aud: "authenticated", role: "authenticated", email: "teste@granaviva.invalid", app_metadata: { provider: "email" }, user_metadata: { name: "Ana Teste" }, created_at: "2026-01-01T00:00:00Z" };
  const b64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const token = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: USER_ID, role: "authenticated", aud: "authenticated", exp: Math.floor(Date.now() / 1000) + 3600 })}.sig`;
  const tables: Record<string, unknown[]> = {
    accounts: [{ id: ACCOUNT_ID, name: "Conta principal", account_type: "checking", opening_balance: 1000, opening_balance_date: "2026-01-01", is_primary: true, institution_name: null, institution_code: null, institution_logo_key: null }],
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
    if (url.pathname.endsWith("/functions/v1/ler-comprovante")) {
      return json({ data: { draft: { sufficient: true, kind: "expense", amount: receiptAmount, date: "2026-11-20", description: "Padaria Central", category: null, payment_method: null, installment_count: null, card_last_four: null, confidence: 0.9, warnings: [] } } });
    }
    if (url.pathname.startsWith("/functions/v1/")) {
      return json({ data: url.pathname.endsWith("minhas-preferencias") ? { theme: "dark" } : url.pathname.endsWith("whatsapp-vincular") ? { linked: false } : [] });
    }
    if (url.pathname === "/rest/v1/rpc/get_account_balances") return json([{ account_id: ACCOUNT_ID, balance: 2500.75 }]);
    if (url.pathname.startsWith("/rest/v1/rpc/")) return json({});
    const table = url.pathname.split("/").pop() ?? "";
    if (request.method() !== "GET") return json([], 201);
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

const shot = async (page: Page, name: string, projectName: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/r6-${name}-${projectName}.png` });
};

test("lançamentos mostram os novos logos e o botão Novo lançamento fica no cabeçalho da lista", async ({ page }, testInfo) => {
  await signIn(page);
  await page.goto("/");
  await expect(page.locator(".overview-balance-value")).toContainText("2.500,75");
  await navigate(page, "lancamentos");
  const section = page.locator("#gastos-lancamentos");
  await expect(section).toBeVisible();
  // A massa de teste é de novembro de 2026; "Todos os meses" mostra a lista inteira.
  await section.getByRole("button", { name: "Todos os meses" }).click();
  const heading = section.locator(".transactions-heading");
  await expect(heading.getByText("Lançamentos", { exact: true })).toBeVisible();
  await expect(heading.getByRole("button", { name: "Novo lançamento" })).toBeVisible();
  for (const slug of ["vivo", "claro", "tim", "smartfit", "mercadolivre", "gol"]) {
    const logo = section.locator(`img.merchant-logo[src="/merchants/${slug}.svg"]`).first();
    await expect(logo, slug).toBeVisible();
    // O logo usa loading="lazy": fora da dobra o WebKit não o carrega até rolar
    // até ele (os últimos da lista ficam abaixo da dobra no iPhone).
    await logo.scrollIntoViewIfNeeded();
    await expect.poll(() => logo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0), { message: slug }).toBe(true);
  }
  await heading.evaluate((element) => element.scrollIntoView({ block: "center" }));
  await shot(page, "lancamentos", testInfo.project.name);
  await heading.getByRole("button", { name: "Novo lançamento" }).click();
  await expect(page.getByRole("dialog", { name: "Nova despesa" })).toBeVisible();
});

test("campo de arquivo em português e valor do comprovante com a máscara de reais", async ({ page }, testInfo) => {
  await signIn(page);
  await page.goto("/");
  await expect(page.locator(".overview-balance-value")).toContainText("2.500,75");
  await navigate(page, "ajustes");
  const panel = page.locator("#conta-comprovante");
  await panel.scrollIntoViewIfNeeded();
  await expect(panel.getByText("Escolher arquivo")).toBeVisible();
  await expect(panel.locator(".file-field-name")).toHaveText("Nenhum arquivo selecionado");
  const input = panel.locator('input[type="file"]');
  await input.setInputFiles({ name: "recibo-padaria.png", mimeType: "image/png", buffer: Buffer.from("89504e470d0a1a0a", "hex") });
  await expect(panel.locator(".file-field-name")).toHaveText("recibo-padaria.png");
  await panel.getByRole("checkbox").check();
  await panel.getByRole("button", { name: "Analisar comprovante" }).click();
  const amount = panel.getByLabel("Valor (R$)");
  await expect(amount).toHaveValue("1.234,50");
  await amount.fill("");
  await amount.pressSequentially("98765");
  await expect(amount).toHaveValue("987,65");
  await shot(page, "comprovante", testInfo.project.name);
});

test("Metas abre pelas metas; valores a receber vêm depois", async ({ page }) => {
  await signIn(page);
  await page.goto("/");
  await expect(page.locator(".overview-balance-value")).toContainText("2.500,75");
  await navigate(page, "metas");
  const goals = page.locator("#planejamento-metas");
  const receivables = page.locator("#planejamento .receivables-panel");
  await expect(goals).toBeVisible();
  await expect(goals.getByText("Reserva de emergência")).toBeVisible();
  await expect(receivables).toBeVisible();
  const goalsBox = await goals.boundingBox();
  const receivablesBox = await receivables.boundingBox();
  expect(goalsBox && receivablesBox && goalsBox.y < receivablesBox.y).toBe(true);
});

test("tipos de investimento em duas colunas no celular", async ({ page }, testInfo) => {
  await signIn(page);
  await page.goto("/");
  await expect(page.locator(".overview-balance-value")).toContainText("2.500,75");
  await navigate(page, "investimentos");
  await page.getByRole("button", { name: "Adicionar investimento" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Adicionar investimento" });
  const options = dialog.locator(".investment-kind-option");
  await expect(options).toHaveCount(9);
  // A folha entra deslizando (translateY): medir as duas opções no meio da animação dá alturas diferentes.
  await dialog.evaluate((element) => Promise.all(element.getAnimations({ subtree: true }).map((animation) => animation.finished.catch(() => undefined))));
  const first = await options.nth(0).boundingBox();
  const second = await options.nth(1).boundingBox();
  const viewport = page.viewportSize();
  if (viewport && viewport.width < 560) {
    expect(first && second && Math.abs(first.y - second.y) < 2).toBe(true);
    const overflow = await dialog.evaluate((element) => element.scrollWidth - element.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  }
  await shot(page, "tipos-investimento", testInfo.project.name);
});
