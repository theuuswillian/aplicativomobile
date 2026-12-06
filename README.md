# GranaViva

Aplicativo gratuito de gestão financeira pessoal, investimentos e automações.

## Stack
- React 19, TypeScript estrito e Vite.
- Supabase Auth, PostgreSQL, RLS, Storage e Edge Functions.
- Vitest, Deno, PostgreSQL 17 e Playwright.

## Princípios
- Recursos iguais para todos, sem planos comerciais ou cobrança.
- RLS e isolamento de dados por usuário.
- Valores monetários exatos; estimativas separadas de valores realizados.
- Segredos exclusivamente no backend.
- Operações concorrentes e webhooks idempotentes.
- Cotações automáticas B3 desativadas até licença escrita adequada; preços manuais não alimentam o Radar.

## Estado — 06/12/2026
- `main` em `1c7fd1b62` (merge da PR #45). PRs #38 a #46 mergeadas: centavos exatos e rateio único de parcelas (#39), datas consolidadas (#40), nome padrão `aplicativomobile` (#41), CSP/HSTS no Vercel (#42), trava de saldo de metas no banco (#43), LGPD fim a fim (#44), agregado de orçamento no servidor e dedupe paginada (#45) e retries do e2e no CI (#46).
- Produção: [abrir GranaViva](https://granaviva-rust.vercel.app) — o site está no ar com a tela de login (verificado em 06/12/2026). A confirmação do deploy no painel do Vercel ainda está pendente.
- Supabase: projeto `aplicativomobile` (São Paulo, Postgres 15), 17 Edge Functions, segredo `APP_ORIGIN` configurado; CORS verificado (preflight retorna 204 para o origin do app e 403 para origin estranho).
- CI da `main`: sem falha registrada após o merge da #45 (última verificação em 06/12/2026). O e2e é instável (2 falhas em 7 execuções do mesmo código); a mitigação é o retry no CI da PR #46.
- PRs abertas em draft: #47 (primeira fatia da divisão do `App.tsx` — seção de planejamento), #48 (categoria sugerida aplicada automaticamente na prévia de importação) e #49 (preparação dos workers e testes dedicados de Radar, Push, orçamentos, faturas e relatórios).
- Workers desativados (opt-in por `WORKERS_ENABLED` no workflow `scheduled-workers.yml`); runbook de ativação em `docs/WORKERS-ATIVACAO.md`. Brapi permanece bloqueada por licença.
- O que falta: concluir as fatias restantes do `App.tsx`, ativar os workers (falta confirmar segredos e publicar as funções), exibir a categoria sugerida na UI da prévia de importação e gravar `category_id` na confirmação.

Consulte `docs/FASE-3-PLANO-E-STATUS.md` e `docs/CONFIGURACAO-REMOTA-FASE-3.md` para o histórico detalhado.

## Design system (26/11/2026)
- Uma única folha de estilos: `src/styles/app.css`, com tokens em `src/styles/tokens.css` (cores, espaçamento, tipografia, raios, sombras, tema claro/escuro).
- As antigas camadas `styles.css`, `visual-refresh.css`, `quality-overrides.css`, `viewport.css`, `signature.css` e `income-goals.css` foram removidas; não crie novos arquivos de "override".
- Mobile-first: ajustes de tablet/desktop ficam apenas nos `@media (min-width: …)` no fim de `app.css`.

## Desenvolvimento
Requer Node.js 22+ e npm 11.21.2+.

```bash
cp .env.example .env.local
npm install
npm run dev
```

Configure somente `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` no cliente. Nunca use `service_role`, tokens administrativos ou segredos em variáveis `VITE_*`.

## Validação local
```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
bash scripts/test-edge-local.sh
DATABASE_URL=<redacted>
```

Testes de integração devem usar apenas ambientes locais isolados, nunca um projeto Supabase hospedado.
