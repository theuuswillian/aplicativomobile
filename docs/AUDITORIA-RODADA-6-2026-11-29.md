# Auditoria — continuação da Rodada 4 (2026-11-29)

Branch `feat/rodada-4` (PR #22, rascunho). Esta etapa: conferir o que mudou desde o commit `9e0d002`,
trazer a `main` para a branch e concluir o que ainda faltava.

## 1. O que mudou desde a última etapa

### Na `main` (todos os commits de theuuswillian, PRs #23 a #31, já em produção)
| PR | Commit | Resumo |
|---|---|---|
| #23 | `287e87c` | Importação CSV/OFX mais rígida (CSV ambíguo e OFX SGML), valores decimais malformados recusados, exportação completa de dados, exclusão de conta com reautenticação recente (`auth_time`) e limpeza transacional (`20261129130000_safe_account_deletion.sql`), datas civis à prova de fuso, CI com actions fixadas por SHA |
| #24 | `9db5a0a` | Pagamento de fatura dentro de cada cartão |
| #25–#27 | `590019d`, `d137bae`, `5613724` | Layout e identidade visual de cartões, bandeiras e contas bancárias; ajustes de navegação |
| #28 | `3571ec9` | Asserções SQL de segurança das RPCs financeiras |
| #29 | `be53168` | Índices das chaves estrangeiras financeiras (`20261129220922_add_missing_financial_foreign_key_indexes.sql`) |
| #30 + fix | `02cfb51`, `bba0b12` | Cache financeiro local criptografado para uso offline |
| #31 | `6d047da` | Cabeçalhos HTTP de proteção na Vercel (`vercel.json`) |

O CI da `main` em `6d047da` passou (validate, sql, edge-runtime, edge-integration) e a Vercel publicou com sucesso;
os cabeçalhos `X-Frame-Options`, `X-Content-Type-Options` e `Referrer-Policy` já aparecem em produção.

### No Supabase (verificação somente leitura, 29/11 às 22:59 de Brasília)
- **CORS das Edge Functions continua quebrado.** `OPTIONS /functions/v1/{minha-conta, minhas-preferencias,
  radar-alertas, push-inscricoes, assistente, exportar-dados}` com `Origin: https://granaviva-rust.vercel.app`
  → **403 `ORIGIN_NOT_ALLOWED`**, sem `Access-Control-Allow-Origin`. Outras origens testadas (localhost,
  `granaviva.vercel.app`) também recebem 403, então o `APP_ORIGIN` remoto não corresponde a nenhuma delas.
- **As funções da PR #22 não foram publicadas:** a resposta ainda não traz `Access-Control-Max-Age` nem
  `x-supabase-api-version`, que a versão desta PR envia. Se as funções alteradas na PR #23 (`excluir-conta`,
  `exportar-dados`) foram publicadas não dá para saber sem autenticação, porque a origem é recusada antes.
- **Migration `investment_asset_classes_extended`:** não é verificável com a chave pública (o esquema do
  PostgREST exige chave secreta e o CHECK só aparece ao gravar). Tratada como **não aplicada**. Para conferir:
  `supabase migration list` (com o projeto vinculado).

## 2. O que foi feito nesta etapa
1. **Merge da `main` em `feat/rodada-4`** (sem reescrever histórico). Conflitos resolvidos preservando as mudanças da `main`:
   - `App.tsx`: o cache criptografado offline continua; o aviso global continua só para dados essenciais (com
     "Tentar novamente") e é substituído pelo aviso de "sem conexão" quando o retrato local é restaurado.
   - `FixedIncomeHub.tsx`: datas civis e "Revisar vencimento" da `main` + texto da poupança da PR.
   - O formulário antigo de renda fixa (removido pela PR) recebeu na `main` validação de datas reais; essa regra
     foi levada ao novo cadastro (`investment-types.ts` agora usa `isIsoDate`, que recusa 31/02).
2. **Migration renomeada** para `20261130020000_investment_asset_classes_extended.sql` (era `20261128120000`),
   para ficar depois das migrations de 29/11 e não exigir `--include-all` no `supabase db push`. O SQL é o mesmo,
   aditivo e idempotente (`drop constraint if exists` + `add constraint`).
3. **Logos novos** (Wikimedia Commons, domínio público `PD-textlogo`, marca registrada), no mesmo azulejo 100×100:
   Vivo (operadora; o `vivo` do simple-icons é a fabricante de celulares e não foi usado), Claro, TIM, Smart Fit,
   Mercado Livre e GOL. Originais intactos em `scripts/brand-sources/commons/`, gerador
   `scripts/commons-merchant-tiles.mjs` (chamado por `npm run sync:logos`), fontes e licenças em
   `public/merchants/README.md`. Reconhecimento por descrição com termos típicos de fatura (ex.: "TELEFONICA BRASIL",
   "TIM CELULAR S.A.", "SMARTFIT ESCOLA DE GINASTICA", "MERCADOLIVRE*", "GOL LINHAS AEREAS", "NET SERVICOS") e sem
   falsos positivos como "show ao vivo", "azul claro" ou "PIX TIM ...". Operadoras sugerem a categoria "Celular",
   Smart Fit "Academia" e GOL "Viagens".
4. **Sugestões da auditoria implementadas:**
   - (10) Valor do rascunho do comprovante usa a mesma máscara de reais dos outros formulários (antes trocava vírgula por ponto).
   - (8) Campo de arquivo com botão próprio em português ("Escolher arquivo" + nome do arquivo) na importação de extrato e
     no comprovante; o input continua nativo e acessível por teclado e agora permite escolher o mesmo arquivo de novo.
   - (7) "Novo lançamento" foi para o cabeçalho da lista de lançamentos.
   - (9) Tipos de investimento em duas colunas no celular (ícone em cima, descrição em até duas linhas).
   - (4) A tela "Metas" começa pelas metas; "valores a receber" e horas extras vêm depois.
   - Ao trocar o destino da importação, o nome do arquivo anterior some junto com a prévia.

### Sugestões não implementadas agora (e por quê)
- (3) Exclusão atômica de investimento por RPC: exige nova migration remota e cuidado com o diário contábil
  (`private.ledger_accounts.source_investment_asset_id`, com `on delete restrict`); melhor desenhar junto com a aplicação das migrations pendentes.
- (5) Code-splitting: o Service Worker só guarda os arquivos citados no `index.html`; telas carregadas sob demanda
  ficariam indisponíveis offline, justamente quando o novo cache criptografado deve funcionar. Exige mudar o SW antes.
- (6) Dividir o `App.tsx`: mexe em quase tudo que a `main` acabou de alterar; fica para uma etapa própria.

## 3. Validação executada (sandbox)
`npm run typecheck`, `npm run lint`, `npm test` (33 arquivos, 230 testes), `npm run build`, `npm run check:policy`,
`npm run check:secrets` e Playwright `chromium-desktop` (23 ok, 2 pulados), `chromium-iphone` (25 ok) e
`webkit-iphone` (21 ok, 4 pulados por limitação conhecida do WebKit de Linux). Testes novos em
`tests/e2e/rodada6.spec.ts`, `tests/receipt-amount.test.ts` e `tests/bank-catalog.test.ts`.
Não executados aqui: `test:sql` e os testes Deno (rodam na CI). Nenhum deploy, merge, secret ou escrita no Supabase.

## 4. Ações que dependem de você
```bash
# 1) Corrige o aviso de produção agora (secrets valem sem novo deploy)
supabase secrets set --project-ref dvddqexnvllrxogbwmdf APP_ORIGIN=https://granaviva-rust.vercel.app

# 2) Confere (deve responder 204 com Access-Control-Allow-Origin)
curl -i -X OPTIONS https://dvddqexnvllrxogbwmdf.supabase.co/functions/v1/minha-conta \
  -H "Origin: https://granaviva-rust.vercel.app" -H "Access-Control-Request-Method: POST"

# 3) Depois do merge da PR #22: publica as funções (inclui as da PR #23)
supabase functions deploy --project-ref dvddqexnvllrxogbwmdf

# 4) Migrations pendentes (confira antes; aplica as que faltarem, inclusive 20261130020000)
supabase link --project-ref dvddqexnvllrxogbwmdf
supabase migration list
supabase db push --dry-run
supabase db push
```
