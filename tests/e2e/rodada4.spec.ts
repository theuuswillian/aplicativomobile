import { expect, test, type Page } from "@playwright/test";

// Rodada 4: aviso de carregamento discreto, gesto da gaveta em qualquer ponto da esquerda e cadastro
// de investimentos por tipo. Supabase simulado (mesmo padrão de regressions.spec.ts).
// O Service Worker do PWA, quando assume a página, faz o WebKit deixar de passar as chamadas pelo
// page.route (o mock). Estes testes não tratam do modo offline, então o SW fica bloqueado aqui.
test.use({ serviceWorkers: "block" });

const USER_ID = "11111111-1111-4111-8111-111111111111";
const ACCOUNT_ID = "40000000-0000-4000-8000-000000000001";

type Post = { table: string; body: Record<string, unknown> };
type Options = {
  failingFunctions?: boolean;
  failAccountsOnce?: boolean;
  assets?: Record<string, unknown>[];
};

async function signIn(page: Page, posts: Post[], options: Options = {}) {
  const user = { id: USER_ID, aud: "authenticated", role: "authenticated", email: "teste@granaviva.invalid", app_metadata: { provider: "email" }, user_metadata: { name: "Ana Teste" }, created_at: "2026-01-01T00:00:00Z" };
  const b64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const token = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: USER_ID, role: "authenticated", aud: "authenticated", exp: Math.floor(Date.now() / 1000) + 3600 })}.sig`;
  let accountsFailures = options.failAccountsOnce ? 1 : 0;
  let nextId = 1;
  const tables: Record<string, unknown[]> = {
    accounts: [{ id: ACCOUNT_ID, name: "Conta principal", account_type: "checking", opening_balance: 1000, opening_balance_date: "2026-01-01", is_primary: true, institution_name: null, institution_code: null, institution_logo_key: null }],
    investment_assets: options.assets ?? [],
  };
  await page.route("https://test.supabase.co/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "content-range" };
    const json = (body: unknown, status = 200) => route.fulfill({ status, headers: { ...cors, "content-range": "0-0/*" }, contentType: "application/json", body: JSON.stringify(body) });
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (url.pathname === "/auth/v1/user") return json(user);
    if (url.pathname.startsWith("/functions/v1/")) {
      // Simula o preflight de CORS recusado em produção: a chamada falha no navegador.
      if (options.failingFunctions) return route.abort("failed");
      return json({ data: url.pathname.endsWith("minhas-preferencias") ? { theme: "dark" } : url.pathname.endsWith("whatsapp-vincular") ? { linked: false } : [] });
    }
    if (url.pathname === "/rest/v1/rpc/get_account_balances") return json([{ account_id: ACCOUNT_ID, balance: 2500.75 }]);
    if (url.pathname.startsWith("/rest/v1/rpc/")) return json({});
    const table = url.pathname.split("/").pop() ?? "";
    if (table === "accounts" && request.method() === "GET" && accountsFailures > 0) {
      accountsFailures -= 1;
      return json({ code: "42501", message: "permission denied for table accounts" }, 403);
    }
    if (request.method() === "POST") {
      const body = JSON.parse(request.postData() ?? "{}") as Record<string, unknown>;
      posts.push({ table, body });
      const id = `99999999-0000-4000-8000-${String(nextId++).padStart(12, "0")}`;
      return json({ id, current_price: null, price_as_of: null, price_source: null, ...body }, 201);
    }
    if (request.method() === "DELETE") return json([], 200);
    return json(tables[table] ?? []);
  });
  await page.addInitScript(({ sessionUser, accessToken }) => {
    localStorage.setItem("sb-test-auth-token", JSON.stringify({ access_token: accessToken, token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "r", user: sessionUser }));
  }, { sessionUser: user, accessToken: token });
}

const openInvestments = async (page: Page) => {
  const menu = page.getByRole("button", { name: "Abrir menu" });
  if (await menu.isVisible()) await menu.click();
  await page.locator(".sidebar [data-nav=\"investimentos\"]").click();
  await expect(page.locator("#patrimonio-investimentos")).toBeVisible();
};

test("módulos opcionais fora do ar não geram alerta global; o Radar mostra aviso discreto", async ({ page }) => {
  await signIn(page, [], { failingFunctions: true });
  await page.goto("/");
  await expect(page.locator(".overview-balance-value")).toContainText("2.500,75");
  await page.waitForTimeout(500);
  await expect(page.locator(".toast")).toHaveCount(0);
  await expect(page.getByText(/Alguns dados não carregaram/)).toHaveCount(0);
  await openInvestments(page);
  await expect(page.locator(".radar-panel .module-notice")).toContainText("Radar está temporariamente indisponível");
});

test("falha em dado essencial mostra aviso com Tentar novamente que recarrega", async ({ page }) => {
  await signIn(page, [], { failAccountsOnce: true });
  await page.goto("/");
  const toast = page.locator(".toast-error");
  await expect(toast).toContainText("Não conseguimos carregar contas");
  await toast.getByRole("button", { name: "Tentar novamente" }).click();
  await expect(page.locator(".toast-error")).toHaveCount(0);
  await expect(page.locator(".overview-balance-value")).toContainText("2.500,75");
});

test("adiciona ação, renda fixa e fundo com campos por tipo, validação e classe real", async ({ page, browserName }) => {
  // A data já é um campo pt-BR que funciona no WebKit; o motivo agora é o mock: no WebKit de Linux do
  // Playwright, o POST interceptado com preflight CORS chega sem corpo (status -1), e o teste confere os corpos.
  test.skip(browserName === "webkit", "POST interceptado sem corpo no WebKit de Linux do Playwright");
  const posts: Post[] = [];
  // Linha antiga: fundo gravado como renda fixa com o tipo real só nos metadados. Continua aparecendo como fundo.
  const legacyFund = { id: "90000000-0000-4000-8000-000000000002", symbol: "FDLEGADO1", name: "Fundo Legado", asset_class: "fixed_income", currency: "BRL", current_price: null, price_as_of: null, price_source: null, metadata: { investment_kind: "fund", fund: { cnpj: null, fund_type: null } } };
  await signIn(page, posts, { assets: [legacyFund] });
  await page.goto("/");
  await openInvestments(page);
  await page.getByRole("button", { name: "Adicionar investimento" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Adicionar investimento" });
  for (const label of ["Renda fixa", "Fundos", "Ações", "FIIs", "ETFs", "BDRs", "Cripto", "Previdência", "Outros"]) {
    await expect(dialog.locator(".investment-kind-option", { hasText: label }).first()).toBeVisible();
  }

  // Ações: validação inline em português e posição inicial exata.
  await dialog.locator(".investment-kind-option[data-kind='stock']").click();
  await dialog.getByRole("button", { name: "Adicionar investimento" }).click();
  await expect(dialog.getByText("Informe o código do ativo, ex.: PETR4.")).toBeVisible();
  await expect(dialog.getByText("Informe a quantidade.")).toBeVisible();
  await dialog.getByLabel("Código (ticker)").fill("petr4");
  await dialog.getByLabel("Quantidade de cotas").fill("1.000");
  await dialog.getByLabel("Preço médio (R$)").fill("32,45");
  await expect(dialog.getByText("Total da posição:")).toContainText("32.450,00");
  await dialog.getByRole("button", { name: "Adicionar investimento" }).click();
  await expect(dialog.getByText("Investimento adicionado")).toBeVisible();
  const stock = posts.find((post) => post.table === "investment_assets" && post.body.asset_class === "stock");
  expect(stock?.body).toMatchObject({ symbol: "PETR4", name: "Petrobras", currency: "BRL", user_id: USER_ID });
  const stockOp = posts.find((post) => post.table === "investment_operations");
  expect(stockOp?.body).toMatchObject({ operation_type: "opening", quantity: "1000.00000000", unit_price: "32.45000000", gross_amount: "32450.00" });

  // Renda fixa: CDB com valor aplicado no padrão brasileiro, sem código obrigatório.
  await dialog.getByRole("button", { name: "Adicionar outro" }).click();
  await dialog.locator(".investment-kind-option[data-kind='fixed_income']").click();
  await dialog.getByRole("radio", { name: "CDB" }).click();
  await dialog.getByLabel("Emissor").fill("Banco Exemplo");
  await dialog.getByLabel("Percentual do CDI (%)").fill("110");
  await dialog.getByLabel("Valor aplicado (R$)").fill("10000,00");
  await expect(dialog.getByLabel("Valor aplicado (R$)")).toHaveValue("10.000,00");
  await dialog.getByRole("button", { name: "Adicionar investimento" }).click();
  await expect(dialog.getByText("Investimento adicionado")).toBeVisible();
  const cdb = posts.filter((post) => post.table === "investment_assets").at(-1);
  expect(cdb?.body).toMatchObject({ asset_class: "fixed_income", name: "CDB Banco Exemplo", metadata: { investment_kind: "fixed_income", fixed_income: { product: "CDB", indexer: "CDI", annual_rate_percent: "110" } } });
  expect(posts.filter((post) => post.table === "investment_operations").at(-1)?.body).toMatchObject({ gross_amount: "10000.00", quantity: "1.00000000" });

  // Fundo: grava a classe real (fund) e mantém o tipo em metadata.investment_kind.
  await dialog.getByRole("button", { name: "Adicionar outro" }).click();
  await dialog.locator(".investment-kind-option[data-kind='fund']").click();
  await dialog.getByLabel("Nome do fundo").fill("Fundo Exemplo Multimercado");
  await dialog.getByLabel("CNPJ (opcional)").fill("11222333000181");
  await expect(dialog.getByLabel("CNPJ (opcional)")).toHaveValue("11.222.333/0001-81");
  await dialog.getByLabel("Valor aplicado (R$)").fill("2500,00");
  await dialog.getByRole("button", { name: "Adicionar investimento" }).click();
  await expect(dialog.getByText("Investimento adicionado")).toBeVisible();
  const fundPosts = posts.filter((post) => post.table === "investment_assets" && (post.body.metadata as Record<string, unknown>)?.investment_kind === "fund");
  expect(fundPosts.map((post) => post.body.asset_class)).toEqual(["fund"]);
  await dialog.getByRole("button", { name: "Ver carteira" }).click();

  // Carteira: total, distribuição por classe e ações de editar/excluir.
  const portfolio = page.locator("#patrimonio-investimentos");
  await expect(portfolio.locator(".portfolio-total")).toContainText("44.950,00");
  await expect(portfolio.locator(".portfolio-class-bars")).toContainText("Fundos");
  await expect(portfolio.locator(".investment-asset-card", { hasText: "Fundo Exemplo Multimercado" })).toContainText("Fundo");
  await expect(portfolio.locator(".investment-asset-card", { hasText: "Fundo Legado" })).toContainText("Fundo");
  await portfolio.locator(".investment-asset-card", { hasText: "PETR4" }).getByRole("button", { name: "Excluir", exact: true }).click();
  await portfolio.locator(".investment-asset-card", { hasText: "PETR4" }).getByRole("button", { name: "Sim, excluir" }).click();
  await expect(portfolio.locator(".investment-asset-card", { hasText: "PETR4" })).toHaveCount(0);
});

test("gaveta segue o dedo a partir do meio da tela e ignora rolagem vertical", async ({ page }) => {
  test.skip(test.info().project.name !== "chromium-iphone", "Toque sintético via CDP só no perfil chromium-iphone.");
  await signIn(page, []);
  await page.goto("/");
  await expect(page.locator(".overview-balance-value")).toContainText("2.500,75");
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", x: number, y: number) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
  const sidebar = page.locator(".sidebar");

  // Rolagem vertical não abre a gaveta.
  await touch("touchStart", 140, 600);
  for (let step = 1; step <= 6; step += 1) await touch("touchMove", 140 + step * 3, 600 - step * 40);
  await touch("touchEnd", 158, 360);
  await expect(sidebar).not.toHaveClass(/is-open/);

  // Arraste horizontal de 140px para a direita: a gaveta acompanha o dedo e abre ao soltar.
  await touch("touchStart", 140, 420);
  for (let step = 1; step <= 4; step += 1) await touch("touchMove", 140 + step * 15, 422);
  await expect(sidebar).toHaveClass(/is-dragging/);
  const midTransform = await sidebar.evaluate((element) => (element as HTMLElement).style.transform);
  expect(midTransform).toMatch(/translate3d\(-\d+(\.\d+)?px/);
  for (let step = 5; step <= 8; step += 1) await touch("touchMove", 140 + step * 15, 424);
  await touch("touchEnd", 260, 424);
  await expect(sidebar).toHaveClass(/is-open/);
  await expect(sidebar).not.toHaveClass(/is-dragging/);

  // Esc continua fechando.
  await page.keyboard.press("Escape");
  await expect(sidebar).not.toHaveClass(/is-open/);
});
