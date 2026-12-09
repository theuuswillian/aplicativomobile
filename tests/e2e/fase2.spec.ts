import { expect, test, type Page } from "@playwright/test";
import { SHOTS, TRANSACTIONS, expectAccessible, navigate, noHorizontalScroll, signIn } from "./support/fake-app";

// Fase 2 da migração para Tailwind: Lançamentos agrupados por dia, filtros, menu ⋯, esqueletos
// e as demais telas migradas com dados fictícios (Supabase simulado). Capturas em GRANAVIVA_SHOTS_DIR.
test.use({ serviceWorkers: "block" });

test("lançamentos: grupos por dia com total, filtros, menu ⋯ e acessibilidade", async ({ page }) => {
  test.setTimeout(60_000);
  await signIn(page);
  await page.goto("/");
  await expect(page.locator(".overview-balance-value")).toBeVisible();
  await navigate(page, "lancamentos");
  const section = page.locator("#gastos-lancamentos");
  await expect(section).toBeVisible();

  // O mês em vista começa no mês atual; "Todos os meses" mostra a lista inteira (a massa
  // de teste inclui dias do mês anterior no começo do mês).
  const monthNav = section.getByRole("group", { name: "Mês em exibição" });
  const currentMonthLabel = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "America/Sao_Paulo" }).format(new Date());
  await expect(monthNav.locator("strong")).toHaveText(currentMonthLabel);
  await monthNav.getByRole("button", { name: "Todos os meses" }).click();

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
  const typeFilter = filters.getByLabel("Filtrar por tipo");
  const statusFilter = filters.getByLabel("Filtrar por situação");
  await typeFilter.selectOption("income");
  await expect(section.locator(".transaction-list li")).toHaveCount(1);
  await expect(section.locator(".transaction-list li")).toContainText("Salário Empresa Exemplo");
  await typeFilter.selectOption("all");
  await statusFilter.selectOption("planned");
  await expect(section.locator(".transaction-list li")).toHaveCount(1);
  await expect(section.locator(".transaction-list li")).toContainText("Previsto");
  await statusFilter.selectOption("all");
  await typeFilter.selectOption("transfer");
  await expect(section.locator(".transaction-list li")).toHaveCount(1);
  await expect(section.locator(".transaction-list li")).toContainText("Conta principal → Reserva");
  await typeFilter.selectOption("all");
  await expect(section.locator(".transaction-list li")).toHaveCount(TRANSACTIONS.length);

  // Busca por descrição e por valor.
  const search = section.getByLabel("Buscar lançamentos por descrição ou valor");
  await search.fill("Supermercado");
  await expect(section.locator(".transaction-list li")).toHaveCount(1);
  await search.fill("312,75");
  await expect(section.locator(".transaction-list li")).toHaveCount(1);
  await expect(section.locator(".transaction-list li")).toContainText("Supermercado Bom Preço");
  await search.fill("");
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
  await section.getByRole("button", { name: "Todos os meses" }).click();
  await expect(section.locator(".transaction-day")).toHaveCount(4);
});

const SCREENS: Array<{ nav: string; name: string; ready: (page: Page) => Promise<void> }> = [
  { nav: "lancamentos", name: "lancamentos", ready: async (page) => { await expect(page.locator("#gastos-lancamentos .transaction-day").first()).toBeVisible(); } },
  { nav: "cartoes", name: "contas", ready: async (page) => { await expect(page.locator("#gastos-contas .finance-account-card").first()).toBeVisible(); } },
  { nav: "orcamentos", name: "orcamentos", ready: async (page) => { await expect(page.locator("#gastos-orcamentos")).toBeVisible(); } },
  { nav: "conexoes", name: "conexoes", ready: async (page) => { await expect(page.locator("#gastos-integracoes")).toBeVisible(); } },
  { nav: "investimentos", name: "investimentos", ready: async (page) => { await expect(page.locator("#patrimonio-investimentos")).toBeVisible(); } },
  { nav: "metas", name: "metas", ready: async (page) => { await expect(page.locator("#planejamento-metas")).toBeVisible(); } },
  { nav: "recebiveis", name: "recebiveis", ready: async (page) => { await expect(page.locator("#recebiveis")).toBeVisible(); } },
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

const shotPath = (testInfo: { project: { name: string } }, name: string, width: number) =>
  SHOTS && (testInfo.project.name === "chromium-iphone" || testInfo.project.name === "chromium-desktop") ? `${SHOTS}/r10-${width}-${name}.png` : null;

test("formulários de cadastro abrem em folha: diálogo nomeado, foco preso, Esc devolve o foco e campos de 16px no celular", async ({ page }) => {
  test.setTimeout(90_000);
  await signIn(page);
  await page.goto("/");
  await expect(page.locator(".overview-balance-value")).toBeVisible();
  const mobile = (page.viewportSize()?.width ?? 0) < 1024;
  const sheets: Array<{ nav: string; section: string; label: string; field: string }> = [
    { nav: "metas", section: "#planejamento-metas", label: "Criar nova meta", field: "Nome da meta" },
    { nav: "recebiveis", section: "#recebiveis", label: "Registrar empréstimo", field: "Nome da pessoa" },
    { nav: "orcamentos", section: "#gastos-orcamentos", label: "Definir orçamento", field: "Limite mensal (R$)" },
    { nav: "investimentos", section: "#patrimonio-investimentos", label: "Registrar operação", field: "Quantidade de cotas" },
    { nav: "cartoes", section: "#gastos-cartoes", label: "Adicionar cartão", field: "Nome do cartão" },
  ];
  for (const sheet of sheets) {
    await navigate(page, sheet.nav);
    const trigger = page.locator(`${sheet.section} .management-drawer`, { hasText: sheet.label }).first();
    await expect(trigger).toHaveAttribute("aria-haspopup", "dialog");
    expect(Math.round((await trigger.boundingBox())?.height ?? 0)).toBeGreaterThanOrEqual(44);
    await trigger.click();
    const dialog = page.getByRole("dialog", { name: sheet.label });
    await expect(dialog).toBeVisible();
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    const field = dialog.getByLabel(sheet.field, { exact: true });
    await expect(field).toBeVisible();
    if (mobile) await expect(field).toHaveCSS("font-size", "16px");
    await dialog.evaluate((element) => Promise.all(element.getAnimations({ subtree: true }).map((animation) => animation.finished.catch(() => undefined))));
    await expectAccessible(page, `Folha ${sheet.label}`);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  }
  // Contribuição de cada meta também abre na folha, com o nome da meta no título.
  await navigate(page, "metas");
  await page.locator("#planejamento-metas .goal-contribution-drawer").first().click();
  const contribution = page.getByRole("dialog", { name: "Registrar contribuição · Reserva de emergência" });
  await expect(contribution.getByLabel("Adicionar contribuição (R$)")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(contribution).toBeHidden();
});

test("novo lançamento: tipos, formulário com logo do estabelecimento e categoria pesquisável", async ({ page }, testInfo) => {
  test.setTimeout(60_000);
  await signIn(page);
  await page.goto("/");
  await expect(page.locator(".overview-balance-value")).toBeVisible();
  // O "+" do cabeçalho abre a escolha do tipo; "Novo lançamento" da lista vai direto ao formulário de despesa.
  await navigate(page, "lancamentos");
  await page.locator("#gastos-lancamentos").getByRole("button", { name: "Novo lançamento" }).click();
  await expect(page.getByRole("dialog", { name: "Nova despesa" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.locator(".screen-header").getByRole("button", { name: "Novo lançamento" }).click();
  const chooser = page.getByRole("dialog", { name: "Novo lançamento" });
  await expect(chooser.getByRole("button")).toHaveCount(5);
  for (const name of ["Despesa", "Receita", "Transferência", "Empréstimo ou hora extra"]) {
    expect(Math.round((await chooser.getByRole("button", { name }).boundingBox())?.height ?? 0)).toBeGreaterThanOrEqual(44);
  }
  await chooser.getByRole("button", { name: "Despesa" }).click();
  const form = page.getByRole("dialog", { name: "Nova despesa" });
  await expect(form.getByLabel("Descrição")).toBeFocused();
  await form.getByLabel("Descrição").fill("Uber viagem");
  await expect(form.locator(".tx-description-control .merchant-logo")).toBeVisible();
  await expect(form.locator(".tx-merchant-hint")).toContainText("Uber");
  const amount = form.getByLabel("Valor (R$)");
  await amount.fill("1234");
  expect(await amount.evaluate((element) => getComputedStyle(element).fontVariantNumeric)).toContain("tabular-nums");
  if ((page.viewportSize()?.width ?? 0) < 1024) await expect(amount).toHaveCSS("font-size", "16px");
  // Categoria: combobox com busca e lista acessível.
  const combo = form.getByRole("combobox", { name: "Categoria" });
  await combo.click();
  await combo.fill("Merc");
  await expect(form.getByRole("listbox", { name: "Categoria" }).getByRole("option", { name: "Mercado" })).toBeVisible();
  await combo.press("Enter");
  await expect(combo).toHaveValue("Mercado");
  await form.getByLabel("Data").fill("");
  await form.getByLabel("Data").pressSequentially("05032026");
  await expect(form.getByLabel("Data")).toHaveValue("05/03/2026");
  await form.evaluate((element) => Promise.all(element.getAnimations({ subtree: true }).map((animation) => animation.finished.catch(() => undefined))));
  await expectAccessible(page, "Novo lançamento");
  const path = shotPath(testInfo, "novo-lancamento", page.viewportSize()?.width ?? 0);
  if (path && testInfo.project.name === "chromium-iphone") { await form.evaluate((element) => element.scrollTo(0, 0)); await page.screenshot({ path }); }
  await form.getByRole("button", { name: "Trocar tipo" }).click();
  await expect(page.getByRole("dialog", { name: "Novo lançamento" })).toBeVisible();
});

test("investimentos e metas: renda fixa, alocação e metas de rendimento com algarismos tabulares", async ({ page }, testInfo) => {
  test.setTimeout(60_000);
  await signIn(page);
  await page.goto("/");
  await expect(page.locator(".overview-balance-value")).toBeVisible();
  await navigate(page, "investimentos");
  const portfolio = page.locator("#patrimonio-investimentos");
  await expect(portfolio.locator(".portfolio-total")).toContainText("3.850,00");
  const total = portfolio.locator(".portfolio-total strong");
  expect(await total.evaluate((element) => getComputedStyle(element).fontVariantNumeric)).toContain("tabular-nums");
  await expect(portfolio.locator(".portfolio-class-bars")).toContainText("Ações");
  const card = portfolio.locator(".investment-asset-card", { hasText: "PETR4" });
  await card.getByText("Histórico de operações (1)").click();
  await expect(card.getByRole("button", { name: /^Excluir compra de/ })).toBeVisible();
  expect(Math.round((await card.getByRole("button", { name: /^Excluir compra de/ }).boundingBox())?.height ?? 0)).toBeGreaterThanOrEqual(44);
  await card.getByText("Atualizar preço de referência manual").click();
  await expect(card.getByLabel("Preço informado (BRL)")).toBeVisible();
  const hub = page.locator(".fixed-income-hub");
  await expect(hub.getByRole("heading", { name: "Renda fixa" })).toBeVisible();
  await hub.getByText("Entenda a renda fixa sem complicação").click();
  await expect(hub.getByText("Prefixado", { exact: true })).toBeVisible();
  await noHorizontalScroll(page);
  await expectAccessible(page, "Investimentos");
  const width = page.viewportSize()?.width ?? 0;
  const invShot = shotPath(testInfo, "investimentos", width);
  if (invShot && testInfo.project.name === "chromium-iphone") { await page.evaluate(() => window.scrollTo(0, 0)); await page.screenshot({ path: invShot, fullPage: true }); }

  await navigate(page, "metas");
  // O painel de chegada (metas de rendimento) mora na aba Metas, não em Investimentos.
  const goals = page.locator("#metas-rendimentos");
  await expect(goals.getByRole("heading", { name: "Metas de rendimentos" })).toBeVisible();
  const progress = page.locator("#planejamento-metas").getByRole("progressbar", { name: "Progresso da meta Reserva de emergência" });
  await expect(progress).toHaveAttribute("aria-valuenow", "25");
  await noHorizontalScroll(page);
  await expectAccessible(page, "Metas");
  // Recebíveis tem aba própria: o resumo fica fora de #planejamento.
  await navigate(page, "recebiveis");
  const receivables = page.locator("#recebiveis");
  await expect(receivables.locator(".receivables-summary")).toBeVisible();
  const value = receivables.locator(".receivables-summary strong").first();
  expect(await value.evaluate((element) => getComputedStyle(element).fontVariantNumeric)).toContain("tabular-nums");
  await noHorizontalScroll(page);
  await expectAccessible(page, "Recebíveis");
  await navigate(page, "metas");
  const goalsShot = shotPath(testInfo, "metas", width);
  if (goalsShot && testInfo.project.name === "chromium-iphone") { await page.evaluate(() => window.scrollTo(0, 0)); await page.screenshot({ path: goalsShot, fullPage: true }); }
});

test("gráficos de Relatórios: só tokens, legenda liga/desliga e sem animação com movimento reduzido", async ({ page }, testInfo) => {
  test.setTimeout(60_000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await signIn(page);
  await page.goto("/");
  await expect(page.locator(".overview-balance-value")).toBeVisible();
  // O gráfico de fluxo e a rosca vivem em Relatórios desde a inicial enxuta (variante 4).
  await navigate(page, "relatorios");
  const legend = page.getByRole("group", { name: "Séries do gráfico" }).first();
  await legend.scrollIntoViewIfNeeded();
  const income = legend.getByRole("button", { name: "Receitas" });
  await expect(income).toHaveAttribute("aria-pressed", "true");
  const chart = page.getByRole("group", { name: "Receitas e despesas realizadas nos últimos meses" }).first();
  const bars = chart.locator("rect.fill-chart-income");
  await expect(bars).not.toHaveCount(0);
  const style = await bars.evaluateAll((elements) => { const css = getComputedStyle(elements.find((element) => Number(element.getAttribute("height")) > 0) ?? elements[0]); return { animation: css.animationName, fill: css.fill }; });
  expect(style.animation).toBe("none");
  const token = await page.evaluate(() => getComputedStyle(document.querySelector(".app-shell") as Element).getPropertyValue("--chart-income").trim());
  expect(token.length).toBeGreaterThan(0);
  expect(style.fill).not.toBe("none");
  await income.click();
  await expect(income).toHaveAttribute("aria-pressed", "false");
  await expect(chart.locator("rect.fill-chart-income")).toHaveCount(0);
  await income.click();
  await expect(chart.locator("rect.fill-chart-income")).not.toHaveCount(0);
  // Rosca de categorias: sem animação com movimento reduzido.
  const donut = page.locator("svg.animate-donut-in").first();
  if (await donut.count()) expect(await donut.evaluate((element) => getComputedStyle(element).animationName)).toBe("none");
  const width = page.viewportSize()?.width ?? 0;
  if (testInfo.project.name === "chromium-iphone") {
    const path = shotPath(testInfo, "relatorios-graficos", width);
    if (path) { await chart.evaluate((element) => { const top = (element.closest("section") ?? element).getBoundingClientRect().top + window.scrollY; window.scrollTo(0, Math.max(0, top - 72)); }); await page.screenshot({ path }); }
  }
  if (testInfo.project.name === "chromium-desktop" && SHOTS) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(chart).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/r10-1440-relatorios.png`, fullPage: true });
  }
});
