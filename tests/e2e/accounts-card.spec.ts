import { expect, test, type Page } from "@playwright/test";

// Cartão visual de Contas e cartões e auto-ocultar da barra inferior.
// O cartão mockado reproduz o caso real do usuário: Nubank, Mastercard, final 5018.
const USER_ID = "11111111-1111-4111-8111-111111111111";
const ACCOUNT_ID = "40000000-0000-4000-8000-000000000001";
const CARD_ID = "50000000-0000-4000-8000-000000000001";
const today = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
const iso = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const monthStart = iso(new Date(today.getFullYear(), today.getMonth(), 1));

const openNav = async (page: Page, id: string) => {
  const menu = page.getByRole("button", { name: "Abrir menu" });
  if (await menu.isVisible()) await menu.click();
  await page.locator(`.sidebar [data-nav="${id}"]`).click();
};

async function signIn(page: Page) {
  const user = { id: USER_ID, aud: "authenticated", role: "authenticated", email: "teste@granaviva.invalid", app_metadata: { provider: "email" }, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
  const b64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const token = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: USER_ID, role: "authenticated", aud: "authenticated", exp: Math.floor(Date.now() / 1000) + 3600 })}.sig`;
  const tables: Record<string, unknown[]> = {
    accounts: [{ id: ACCOUNT_ID, name: "Conta principal", account_type: "checking", opening_balance: 1000, opening_balance_date: "2026-01-01", is_primary: true, institution_name: null, institution_code: null, institution_logo_key: null }],
    cards: [{ id: CARD_ID, name: "Nubank", institution_name: "Nubank", last_four: "5018", brand: "Mastercard", credit_limit: 600, closing_day: 10, due_day: 17, is_archived: false }],
    transactions: [
      { id: "70000000-0000-4000-8000-000000000001", kind: "expense", status: "paid", payment_method: "credit", amount: 300, transaction_date: monthStart, description: "Compra no cartão", account_id: null, card_id: CARD_ID, transfer_from_account_id: null, transfer_to_account_id: null, category_id: null },
    ],
    receivable_loans: [],
    receivable_repayments: [],
  };
  await page.route("https://test.supabase.co/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "content-range" };
    const json = (body: unknown, status = 200) => route.fulfill({ status, headers: { ...cors, "content-range": "0-0/*" }, contentType: "application/json", body: JSON.stringify(body) });
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (url.pathname === "/auth/v1/user") return json(user);
    if (url.pathname.startsWith("/functions/v1/")) return json({ data: url.pathname.endsWith("minhas-preferencias") ? { theme: "dark" } : [] });
    if (url.pathname === "/rest/v1/rpc/get_account_balances") return json([{ account_id: ACCOUNT_ID, balance: 2500.75 }]);
    if (url.pathname.startsWith("/rest/v1/rpc/")) return json({});
    const table = url.pathname.split("/").pop() ?? "";
    return json(tables[table] ?? []);
  });
  await page.addInitScript(({ sessionUser, accessToken }) => {
    localStorage.setItem("sb-test-auth-token", JSON.stringify({ access_token: accessToken, token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "test-refresh-token", user: sessionUser }));
  }, { sessionUser: user, accessToken: token });
}

test("cartão visual: número, fatura e limite sem sobreposição em 390px", async ({ page }) => {
  test.skip(test.info().project.name === "chromium-desktop", "O defeito era no layout de celular.");
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await signIn(page);
  await page.goto("/");
  await openNav(page, "cartoes");
  const tile = page.locator("#gastos-cartoes .finance-credit-card", { hasText: "Nubank" });
  await expect(tile).toBeVisible();
  const visual = tile.locator(".finance-visual-card");
  await expect(visual).toBeVisible();

  // Número mascarado termina acima do rótulo da fatura, sem sobrepor.
  const box = async (locator: ReturnType<Page["locator"]>) => {
    const raw = await locator.boundingBox();
    if (!raw) throw new Error("Não foi possível medir o cartão visual.");
    return { top: raw.y, bottom: raw.y + raw.height, left: raw.x, right: raw.x + raw.width };
  };
  const numberBox = await box(visual.locator("p.font-mono"));
  const labelBox = await box(visual.getByText("Fatura em aberto", { exact: true }));
  expect(numberBox.bottom).toBeLessThanOrEqual(labelBox.top + 1);

  // Vencimento e fechamento são duas linhas próprias, dentro do cartão.
  const cardBox = await box(visual);
  const dueBox = await box(visual.getByText(/^Vence /));
  const closingBox = await box(visual.getByText("Fecha dia 10"));
  expect(dueBox.bottom).toBeLessThanOrEqual(closingBox.top + 1);
  expect(closingBox.bottom).toBeLessThanOrEqual(cardBox.bottom - 12);
  expect(dueBox.left).toBeGreaterThanOrEqual(cardBox.left);

  // Limite inteiro numa linha só, dentro do cartão.
  const limitBox = await box(visual.getByText("Limite", { exact: true }));
  expect(limitBox.right).toBeLessThanOrEqual(cardBox.right + 1);

  expect(errors).toEqual([]);
});

test("cartão visual: chip plano, marca em contorno e logo do banco monocromático", async ({ page }) => {
  await signIn(page);
  await page.goto("/");
  await openNav(page, "cartoes");
  const tile = page.locator("#gastos-cartoes .finance-credit-card", { hasText: "Nubank" });
  await expect(tile).toBeVisible();
  const visual = tile.locator(".finance-visual-card");

  const chip = visual.locator(".finance-visual-chip");
  const chipBackground = await chip.evaluate((element) => getComputedStyle(element).backgroundImage);
  expect(chipBackground).not.toContain("gradient");
  expect(await chip.evaluate((element) => getComputedStyle(element).backgroundColor)).toBe("rgb(38, 38, 43)");

  const circles = visual.locator(".finance-card-brand-mark i");
  await expect(circles).toHaveCount(2);
  for (const circle of await circles.all()) {
    expect(await circle.evaluate((element) => getComputedStyle(element).backgroundColor)).toBe("rgba(0, 0, 0, 0)");
  }

  const logo = tile.locator("img[alt='Logo Nubank']");
  await expect(logo).toBeVisible();
  expect(await logo.evaluate((element) => getComputedStyle(element).filter)).toContain("grayscale");
});

test("barra inferior some ao rolar para baixo e reaparece ao rolar para cima", async ({ page }) => {
  test.skip(test.info().project.name === "chromium-desktop", "Barra inferior só existe no mobile.");
  await signIn(page);
  await page.goto("/");
  await expect(page.locator(".overview-balance-value")).toContainText("2.500,75");
  const nav = page.locator(".bottom-nav");
  await expect(nav).toBeVisible();
  await expect(nav).not.toHaveClass(/bottom-nav--hidden/);

  const scrolledY = await page.evaluate(() => {
    window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" });
    return window.scrollY;
  });
  expect(scrolledY).toBeGreaterThan(100);
  await expect(nav).toHaveClass(/bottom-nav--hidden/);

  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await expect(nav).not.toHaveClass(/bottom-nav--hidden/);
  await expect(nav).toBeVisible();
});
