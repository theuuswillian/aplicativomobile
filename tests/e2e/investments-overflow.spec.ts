import { expect, test, type Page } from "@playwright/test";

// Regressão: cartões de FIIs com 2+ ativos sem cotação não podem estourar a largura no celular.
test.use({ serviceWorkers: "block" });

const USER_ID = "11111111-1111-4111-8111-111111111111";
const ACCOUNT_ID = "40000000-0000-4000-8000-000000000001";

const MXRF11 = "90000000-0000-4000-8000-000000000001";
const TRXF11 = "90000000-0000-4000-8000-000000000002";

async function signIn(page: Page) {
  const user = { id: USER_ID, aud: "authenticated", role: "authenticated", email: "teste@granaviva.invalid", app_metadata: { provider: "email" }, user_metadata: { name: "Ana Teste" }, created_at: "2026-01-01T00:00:00Z" };
  const b64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const token = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: USER_ID, role: "authenticated", aud: "authenticated", exp: Math.floor(Date.now() / 1000) + 3600 })}.sig`;
  const tables: Record<string, unknown[]> = {
    accounts: [{ id: ACCOUNT_ID, name: "Conta principal", account_type: "checking", opening_balance: 1000, opening_balance_date: "2026-01-01", is_primary: true, institution_name: null, institution_code: null, institution_logo_key: null }],
    investment_assets: [
      { id: MXRF11, symbol: "MXRF11", name: "Maxi Renda", asset_class: "fii", currency: "BRL", current_price: null, price_as_of: null, price_source: null, metadata: {} },
      { id: TRXF11, symbol: "TRXF11", name: "TRX Real Estate", asset_class: "fii", currency: "BRL", current_price: null, price_as_of: null, price_source: null, metadata: {} },
    ],
    investment_operations: [
      { id: "91000000-0000-4000-8000-000000000001", asset_id: MXRF11, operation_type: "buy", operation_date: "2026-03-10", quantity: "525.00000000", unit_price: "8.69000000", gross_amount: "4562.25", fees: "0.00" },
      { id: "91000000-0000-4000-8000-000000000002", asset_id: TRXF11, operation_type: "buy", operation_date: "2026-04-15", quantity: "31.00000000", unit_price: "54.75000000", gross_amount: "1697.25", fees: "0.00" },
    ],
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
    if (url.pathname === "/rest/v1/rpc/get_account_balances") return json([{ account_id: ACCOUNT_ID, balance: 2500.75 }]);
    if (url.pathname.startsWith("/rest/v1/rpc/")) return json({});
    const table = url.pathname.split("/").pop() ?? "";
    return json(tables[table] ?? []);
  });
  await page.addInitScript(({ sessionUser, accessToken }) => {
    localStorage.setItem("sb-test-auth-token", JSON.stringify({ access_token: accessToken, refresh_token: "test-refresh-token", expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: "bearer", user: sessionUser }));
  }, { sessionUser: user, accessToken: token });
}

async function openInvestments(page: Page) {
  const menu = page.getByRole("button", { name: "Abrir menu" });
  if (await menu.isVisible()) await menu.click();
  await page.locator(".sidebar [data-nav=\"investimentos\"]").click();
  await expect(page.locator("#patrimonio-investimentos")).toBeVisible();
}

async function checkNoOverflow(page: Page) {
  const viewport = page.viewportSize()!;
  const metrics = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const offenders: { selector: string; right: number; text: string }[] = [];
    document.querySelectorAll(".investment-class-card *").forEach((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.right > vw + 0.5 && rect.width > 0) {
        const cls = (el as HTMLElement).className?.toString().slice(0, 80) ?? "";
        offenders.push({ selector: el.tagName.toLowerCase() + "." + cls.split(" ")[0], right: Math.round(rect.right), text: (el.textContent ?? "").trim().slice(0, 60) });
      }
    });
    return { vw, scrollWidth: document.documentElement.scrollWidth, offenders };
  });
  return { viewport, ...metrics };
}

test("FIIs com 2 ativos sem cotação: sem rolagem horizontal e nada cortado (390px)", async ({ page }) => {
  test.setTimeout(60_000);
  await signIn(page);
  await page.goto("/");
  await openInvestments(page);
  const fiiCard = page.locator(".investment-class-card", { hasText: "FIIs" });
  await expect(fiiCard).toBeVisible();
  await expect(fiiCard).toContainText("Você tem R$ 6.259,50 em FIIs");
  await expect(fiiCard.locator(".investment-asset-card", { hasText: "MXRF11" })).toContainText("Sem cotação");
  await expect(fiiCard.locator(".investment-asset-card", { hasText: "TRXF11" })).toContainText("Sem cotação");
  const result = await checkNoOverflow(page);
  expect(result.offenders).toEqual([]);
  expect(result.scrollWidth).toBeLessThanOrEqual(result.vw);
});

test("FIIs com 2 ativos sem cotação: sem rolagem horizontal em 320px", async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 320, height: 568 });
  await signIn(page);
  await page.goto("/");
  await openInvestments(page);
  const fiiCard = page.locator(".investment-class-card", { hasText: "FIIs" });
  await expect(fiiCard).toBeVisible();
  const result = await checkNoOverflow(page);
  expect(result.offenders).toEqual([]);
  expect(result.scrollWidth).toBeLessThanOrEqual(result.vw);
});
