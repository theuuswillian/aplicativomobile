# Auditoria — Rodada 4 (2026-11-28)

Branch `feat/rodada-4` · base `main` em `003d632` (PR #21).
Escopo: aviso "Alguns dados não carregaram", gesto do menu lateral, cadastro de investimentos e revisão geral das telas a 390px e 1440px (com dados fictícios).

## 1. Aviso "Alguns dados não carregaram" — causa real

**Sintoma (iPhone, produção):** "Alguns dados não carregaram: perfil, preferências, Radar, histórico do Radar, notificações, WhatsApp."

**O que cada item chama:** os seis itens são exatamente as seis chamadas a **Edge Functions** feitas na carga da sessão (`minha-conta`, `minhas-preferencias`, `radar-alertas` ×2, `push-inscricoes`, `whatsapp-vincular`). Todas as tabelas do PostgREST carregaram normalmente.

**Verificação no remoto (somente leitura, chave pública que o bundle publicado já expõe):**

| Verificação | Resultado |
|---|---|
| `OPTIONS /functions/v1/<fn>` com `Origin: https://granaviva-rust.vercel.app` | **403 `ORIGIN_NOT_ALLOWED`**, sem `Access-Control-Allow-Origin` — nas 9 funções |
| `POST /functions/v1/<fn>` sem `Origin` | 401 `UNAUTHENTICATED` (funções publicadas e respondendo) |
| Tabelas usadas pelo app (`accounts`, `transactions`, `investment_assets`, `income_goals`, `card_invoice_*`, `receivable_*` …) | `42501` para `anon` = tabela existe (RLS/grants corretos). Nenhum `PGRST205` |
| Colunas de todos os `select(...)` do app | Nenhum `42703` (todas existem no remoto) |
| Tabelas inexistentes de controle (`user_settings`, `ledger_entries`) | `PGRST205` — confirma que a sonda distingue tabela ausente |

**Causa raiz:** o preflight de CORS das Edge Functions recusa a origem de produção. O código só libera a origem quando ela é **idêntica** ao secret `APP_ORIGIN`; como o preflight volta 403 sem `Access-Control-Allow-Origin`, o Safari bloqueia a chamada e o `supabase-js` devolve `FunctionsFetchError` para as seis funções. O secret está ausente ou diferente da origem exata (ex.: barra final, espaço, `http://`, outro domínio). Não há migration faltando para esses módulos.

**Ação remota necessária (não executada, depende da sua autorização):**

```bash
# 1) Corrigir o secret (valor exato, sem barra final)
supabase secrets set --project-ref dvddqexnvllrxogbwmdf APP_ORIGIN=https://granaviva-rust.vercel.app

# 2) (Recomendado) Publicar as funções com a leitura tolerante desta PR
supabase functions deploy --project-ref dvddqexnvllrxogbwmdf

# 3) Conferir (deve responder 204 com Access-Control-Allow-Origin)
curl -i -X OPTIONS https://dvddqexnvllrxogbwmdf.supabase.co/functions/v1/minha-conta \
  -H "Origin: https://granaviva-rust.vercel.app" -H "Access-Control-Request-Method: POST"
```

Só o passo 1 já resolve, porque secrets valem sem novo deploy. O passo 2 traz a normalização desta PR (barra final, espaços, aspas, maiúsculas e lista separada por vírgulas), que evita o mesmo problema no futuro.

**Migrations:** pelo que o PostgREST mostra, as migrations locais anteriores a esta PR estão aplicadas (tabelas e colunas existem, inclusive `income_goals`, que o README dava como pendente). A única migration nova é `20261130020000_investment_asset_classes_extended.sql` (seção 3), **não aplicada**.

## 2. Gesto do menu lateral

**Antes:** a gaveta só abria arrastando a partir de uma faixa de 24px na borda esquerda. No Safari do iPhone essa faixa é do gesto de "voltar", então na prática o menu não abria pelo gesto.

**Agora:**
- Abre arrastando da esquerda para a direita a partir de **qualquer ponto dos 40% esquerdos** do conteúdo, e também do resto da tela quando o toque não começa em gráfico, campo, slider, modal ou lista com rolagem horizontal que ainda pode voltar.
- Trava de direção: só vira gesto horizontal quando `|dx| > 1,5 × |dy|` depois de 10px; rolagem vertical nunca abre o menu.
- Abre com 50px de arraste ou com um "flick" rápido (≥ 0,45 px/ms); fecha do mesmo jeito para a esquerda.
- A gaveta **segue o dedo** (transform via `requestAnimationFrame`, sem re-render a cada toque) e, ao soltar, termina a animação a partir do ponto onde o dedo saiu.
- `touchstart`/`touchend` são passivos; `touchmove` só chama `preventDefault` depois que o gesto foi travado como horizontal.
- Mantidos: botão de menu, overlay, Esc, foco preso, retorno do foco e movimento reduzido.

Arquivos: `src/components/layout/drawer-gesture.ts` (regras puras e testadas) e `src/components/layout/Sidebar.tsx`.

## 3. Investimentos — "não tô conseguindo adicionar"

**Causas raiz encontradas:**
1. **O campo "Ticker ou nome" só aceitava `[A-Z0-9.]`**, mas o placeholder pedia "Digite PETR4, **Petrobras**…" e, na renda fixa, "Ex.: **CDB Banco X**". Qualquer nome com espaço ou acento (ex.: "Banco do Brasil", "CDB Banco X", "Itaú") era recusado com um aviso genérico que sumia em 7s, sem dizer qual campo estava errado.
2. **Cadastro em duas etapas:** "Adicionar ativo" criava só o cadastro, com valor zero. O valor investido ficava num segundo formulário ("Registrar operação") que só aparecia depois, então a impressão era de que nada tinha sido adicionado.
3. **Números pt-BR:** a quantidade "1.000" era lida como 1 e "1.000,5" era recusada; o preço de referência "1.234,56" era recusado.
4. **Fundos, previdência e outros não existiam:** o CHECK de `investment_assets.asset_class` só aceita `stock, fii, etf, bdr, fixed_income, crypto`.

**Correções e melhorias:**
- Novo cadastro em **um passo** (`InvestmentForm` em modal): seletor de tipo (Renda fixa, Fundos, Ações, FIIs, ETFs, BDRs, Cripto, Previdência, Outros) e campos que mudam conforme o tipo:
  - Ações/FIIs/ETFs/BDRs/Cripto: código, nome (preenchido pelo catálogo), quantidade, preço médio, data, taxas e moeda.
  - Renda fixa: produto (CDB, LCI, LCA, Tesouro Direto com título, Poupança, Debêntures, CRI, CRA, LC), emissor, indexador (CDI/IPCA/Prefixado/Selic; automático no Tesouro e na poupança), taxa, valor aplicado, data, vencimento, liquidez/carência e, em "Mais detalhes", apelido, código, próxima data de rendimento e periodicidade. O formato de `metadata.fixed_income` continua o mesmo, então o painel de renda fixa e as metas de rendimento seguem funcionando.
  - Fundos: nome, tipo, CNPJ opcional (com dígitos verificadores), valor aplicado e cotas opcionais. Previdência: plano, PGBL/VGBL, instituição e valor. Outros: nome, descrição e valor.
- Validação inline em português por campo (`aria-invalid` + mensagem), foco no primeiro erro e tela de sucesso com "Ver carteira" e "Adicionar outro".
- A posição inicial é gravada junto, como operação `opening` com centavos exatos (BigInt). Se o mesmo ativo de mercado já existe, a nova compra é somada (`buy`) em vez de duplicar.
- **Editar e excluir** investimentos (com confirmação), mais o **histórico de operações** com exclusão por operação. A exclusão é bloqueada quando há provento recebido (já virou lançamento).
- **Carteira:** total por moeda, barras de distribuição por classe com as mesmas cores do gráfico e rosca por classe e por ativo, usando o tipo real.
- **Compatível com o schema remoto atual:** fundos, previdência e outros tentam primeiro as classes novas (`fund`, `pension`, `other`). Se o banco recusar com `23514` (migration não aplicada), gravam como `fixed_income` com o tipo real em `metadata.investment_kind`. A interface lê o tipo por `effectiveKind`, o painel de renda fixa e as metas de rendimento ignoram esses itens, e o feed de cotações já não processa `fixed_income`.
- Migration nova, aditiva e não aplicada: `supabase/migrations/20261130020000_investment_asset_classes_extended.sql`. Ela só amplia o CHECK de `asset_class` com `fund`, `pension` e `other`. Para aplicar, quando autorizado: `supabase link --project-ref dvddqexnvllrxogbwmdf` seguido de `supabase db push --dry-run` e `supabase db push`, ou rodar o SQL do arquivo no SQL Editor.

RLS: todos os inserts e deletes enviam e filtram `user_id = auth.uid()`; as políticas `*_own` de `investment_assets`, `investment_operations` e `income_events` cobrem insert, update e delete.

## 4. Revisão geral

### Corrigido nesta PR
1. Aviso global alarmante para módulos opcionais: agora só dados essenciais (contas, lançamentos, cartões, categorias, orçamentos, metas, investimentos, proventos…) geram aviso, que fica na tela com **"Tentar novamente"** (recarrega sem sair da tela). Radar, WhatsApp e notificações mostram um aviso discreto dentro do próprio módulo, também com "Tentar novamente". Falha nas colunas de liquidação de proventos já era tratada e deixou de gerar aviso.
2. Perfil indisponível: o nome passa a vir de `user_metadata` da sessão, então a saudação e as iniciais não somem.
3. CORS das Edge Functions tolerante a barra final, espaços, aspas e maiúsculas, aceita lista separada por vírgulas e libera `x-supabase-api-version`, com `Access-Control-Max-Age` (testes em Vitest e Deno).
4. Gesto do menu (seção 2).
5. Cadastro, edição e exclusão de investimentos, carteira e números pt-BR (seção 3).
6. Atalho "Transferência" a 320px: a coluna mais larga é mantida e o rótulo não encosta mais na borda.
7. Plurais: "1 cartões ativos", "1 cadastrados", "1 alertas cadastrados", "1 registrados" e "1 cadastradas" corrigidos.
8. "Meus cartões": o total de limites agora respeita "Ocultar saldos", como as contas.
9. Lista da carteira: fundos, previdência e outros mostram o nome (não o código automático) e o tipo correto; o estado vazio leva direto ao cadastro.
10. Painel de renda fixa: poupança mostra "Rendimento da poupança" no lugar de "Taxa não informada".

### Sugestões para depois (por prioridade)
1. **Alta — Aplicar a correção do `APP_ORIGIN` e publicar as Edge Functions** (seção 1). Sem isso, perfil, preferências, Radar, notificações e WhatsApp seguem indisponíveis em produção, só que agora sem alarde.
2. **Alta — Aplicar a migration `20261130020000` (antes `20261128120000`)** para gravar fundos, previdência e outros com a classe própria. Depois, se quiser, migrar os registros com `metadata.investment_kind` (UPDATE simples, a revisar junto).
3. **Média — Exclusão atômica de investimento por RPC** (`delete_investment_asset`). Hoje são três deletes sequenciais com RLS; uma falha no meio pode deixar o ativo sem operações.
4. **Média — Tela "Metas" começa por "Emprestar dinheiro":** o menu "Metas" abre em Planejamento com empréstimos e horas extras antes das metas. Vale mostrar as metas primeiro ou separar "Valores a receber".
5. **Média — Code-splitting:** o bundle principal tem cerca de 760 kB (220 kB gzip). Dá para carregar Relatórios, Ajustes/Assistente e Importação sob demanda.
6. **Média — `App.tsx` com mais de 2.100 linhas:** extrair Contas e cartões, Orçamentos e Conexões para `features/`, como já foi feito com investimentos.
7. **Baixa — Lançamentos:** o botão "Novo lançamento" aparece acima do título da lista; ficaria melhor no cabeçalho da seção.
8. **Baixa — Campo de arquivo nativo** ("Choose File") segue o idioma do sistema; um botão próprio em português deixaria a interface consistente.
9. **Baixa — Seletor de tipos de investimento no celular** ocupa uma coluna longa; dá para testar duas colunas com descrição em uma linha.
10. **Baixa — Ajuste de valor no rascunho do comprovante:** o campo troca vírgula por ponto enquanto se digita; usar a mesma máscara de valor dos outros formulários.

## Validação executada (sandbox)
- `npm ci`: ok. O sandbox tem npm 10.9.9 e o projeto pede ≥ 11.21.2, então aparece só o aviso `EBADENGINE`; a CI usa 11.21.2.
- `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, `npm run check:policy`, `npm run check:secrets`: resultados na descrição da PR.
- Playwright: `chromium-desktop`, `chromium-iphone` e `webkit-iphone` (as dependências do WebKit foram instaladas no sandbox). Os testes novos estão em `tests/e2e/rodada4.spec.ts`.
- Não executados aqui: `test:sql` (sem PostgreSQL no sandbox; roda na CI) e os testes Deno das Edge Functions (sem Deno; rodam na CI).
- Nenhum deploy, merge, migration ou escrita no Supabase remoto foi feito.
