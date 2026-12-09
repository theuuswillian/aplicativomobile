import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  reporter: "list",
  timeout: 30_000,
  expect: { timeout: 5_000 },
  // O e2e é instável no CI: o mesmo código (main e1da97e) falhou em 2 de 7
  // execuções do job validate (runs da #43 e da main) e passou nas demais,
  // sem que nenhuma das PRs envolvidas (#43/#44, só SQL e Edge Functions)
  // pudesse afetar os testes — que rodam contra o Supabase simulado.
  // Os logs do CI não são acessíveis (403) e o artefato de diagnósticos
  // exige autenticação, então o teste exato que falhou não pôde ser
  // identificado; o retry no CI absorve a instabilidade e, quando um teste
  // falhar e passar na repetição, o log passa a apontar o teste instável.
  retries: process.env.CI ? 2 : 0,
  use: {
    baseURL: "http://127.0.0.1:4173",
    trace: "retain-on-failure",
    // O Service Worker do app assume o controle da página ~2-3s após o load
    // (clients.claim) e, no WebKit, as requisições passam a ser emitidas pelo
    // worker — fora do alcance do page.route. Os mocks do Supabase deixam de
    // ser interceptados e toda chamada REST falha com "Load failed" /
    // "Connection terminated unexpectedly", derrubando os testes autenticados
    // que navegam para outra aba (ex.: regressions "não quebra com valores
    // numéricos do PostgREST"). No Chromium a interceptação sobrevive ao SW,
    // por isso a falha era só no webkit-iphone. Os dois testes que dependem
    // do SW (offline) reabilitam com test.use({ serviceWorkers: "allow" }).
    serviceWorkers: "block",
  },
  projects: [
    { name: "chromium-desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "webkit-iphone", use: { ...devices["iPhone 13"] } },
    // Mesmo perfil de iPhone (viewport, toque, DPR) no Chromium: útil onde o WebKit não está disponível.
    { name: "chromium-iphone", use: { ...devices["iPhone 13"], browserName: "chromium" } },
  ],
  webServer: {
    command: "npm run preview -- --host 127.0.0.1",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
