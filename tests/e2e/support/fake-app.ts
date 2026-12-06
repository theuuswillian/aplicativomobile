import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

// Supabase simulado com dados fictícios, compartilhado pelas specs de interface autenticada.
export const USER_ID = "11111111-1111-4111-8111-111111111111";
export const ACCOUNT_ID = "40000000-0000-4000-8000-000000000001";
export const ACCOUNT_2 = "40000000-0000-4000-8000-000000000002";
export const CARD_ID = "50000000-0000-4000-8000-000000000001";
export const CAT_MERCADO = "60000000-0000-4000-8000-000000000001";
export const CAT_TRANSPORTE = "60000000-0000-4000-8000-000000000002";
export const CAT_SALARIO = "60000000-0000-4000-8000-000000000003";
export const SHOTS = process.env.GRANAVIVA_SHOTS_DIR;

export const now = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
export const iso = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
export const daysAgo = (days: number) => iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - days));
export const today = daysAgo(0);

let txSeq = 0;
const tx = (day: number, kind: "income" | "expense" | "transfer", description: string, amount: number, extra: Record<string, unknown> = {}) => ({
  id: `70000000-0000-4000-8000-${String(++txSeq).padStart(12, "0")}`, kind, status: "paid", payment_method: kind === "expense" ? "pix" : null, amount,
  transaction_date: daysAgo(day), description, account_id: kind === "transfer" ? null : ACCOUNT_ID, card_id: null,
  transfer_from_account_id: kind === "transfer" ? ACCOUNT_ID : null, transfer_to_account_id: kind === "transfer" ? ACCOUNT_2 : null, category_id: null, ...extra,
});

export const TRANSACTIONS = [
  tx(0, "expense", "iFood *Restaurante", 45.9, { category_id: CAT_MERCADO }),
  tx(0, "expense", "Uber *Viagem", 18.4, { category_id: CAT_TRANSPORTE }),
  tx(1, "income", "Salário Empresa Exemplo", 6500, { category_id: CAT_SALARIO }),
  tx(1, "expense", "Supermercado Bom Preço", 312.75, { category_id: CAT_MERCADO, payment_method: "credit", account_id: null, card_id: CARD_ID }),
  tx(3, "transfer", "Reserva mensal", 800),
  tx(3, "expense", "Conta de luz", 189.3, { status: "planned" }),
  tx(6, "expense", "Netflix", 55.9),
];

export type Options = { holdTransactions?: Promise<void> };

export async function signIn(page: Page, options: Options = {}) {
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
    if (url.pathname === "/rest/v1/rpc/get_budget_spend") {
      const body = (request.postDataJSON() ?? {}) as { p_month_start?: string; p_month_end?: string };
      const start = body.p_month_start ?? "";
      const end = body.p_month_end ?? "";
      const sums = new Map<string | null, number>();
      for (const item of TRANSACTIONS) {
        if (item.kind !== "expense" || item.status !== "paid") continue;
        if (item.transaction_date < start || item.transaction_date >= end) continue;
        const key = (item.category_id ?? null) as string | null;
        sums.set(key, (sums.get(key) ?? 0) + item.amount);
      }
      return json([...sums.entries()].map(([category_id, total]) => ({ category_id, settled_amount: total.toFixed(2) })));
    }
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

export const navigate = async (page: Page, id: string) => {
  const menu = page.getByRole("button", { name: "Abrir menu" });
  if (await menu.isVisible()) await menu.click();
  await page.locator(`.sidebar [data-nav="${id}"]`).click();
};

/**
 * Espera as animações finitas (entrada de tela, folhas, gráficos) terminarem. O axe mede contraste com a opacidade
 * do momento; no WebKit a entrada de tela de 180 ms ainda pode estar no meio quando a verificação começa.
 * As infinitas (brilho do esqueleto) são ignoradas.
 */
export async function settleAnimations(page: Page) {
  await page.evaluate(async () => {
    const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    // Dois quadros antes de olhar: no WebKit a animação de um elemento recém-exibido só aparece depois do recálculo de estilo.
    for (let round = 0; round < 10; round += 1) {
      await frame(); await frame();
      const finite = document.getAnimations().filter((animation) => animation.playState === "running" && Number.isFinite(animation.effect?.getComputedTiming().endTime ?? Infinity));
      if (finite.length === 0) return;
      await Promise.all(finite.map((animation) => animation.finished.catch(() => undefined)));
    }
  });
}

export async function expectAccessible(page: Page, label: string) {
  await settleAnimations(page);
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(results.violations.map((violation) => ({ id: violation.id, impact: violation.impact, help: violation.help, targets: violation.nodes.map((node) => node.target) })), label).toEqual([]);
}

export async function noHorizontalScroll(page: Page) {
  const size = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, content: document.documentElement.scrollWidth }));
  expect(size.content).toBeLessThanOrEqual(size.viewport);
}

