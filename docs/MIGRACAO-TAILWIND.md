# Migração para Tailwind CSS v4 + shadcn/ui

**Status:** Fase 1 (PR #33) e Fase 2 (PR #34) publicadas. Polimento premium (Geist, `Money`, microinterações, superfícies) na branch `feat/premium-polish`. Fase 3 planejada abaixo.

## Como está montado

| Peça | Onde | Observação |
|---|---|---|
| Tailwind v4 | `@tailwindcss/vite` em `vite.config.ts` | Sem `tailwind.config.*`; tudo em CSS (`@theme`). |
| Entrada de estilos | `src/styles/index.css` | Camadas `theme → base → legacy → components → utilities`. |
| Folha antiga | `src/styles/app.css` (+ `tokens.css`) | Importada na camada `legacy`: qualquer utilitário vence uma regra antiga sem `!important`. |
| Preflight | **não importado** | Zeraria margens/títulos/botões das telas antigas. Componentes novos declaram fundo e borda. |
| Tokens | `tokens.css` (valores) → `@theme inline` em `index.css` (nomes) | Tema claro (`[data-theme="light"]`) funciona sem variantes `dark:`. |
| Alias | `@/` → `src/` (`tsconfig*.json`, `vite.config.ts`) | Mesmo alias do shadcn. |
| shadcn | `components.json` (style new-york, ícones lucide) | Primitivas em `src/components/ui/` com nomes minúsculos. |
| `cn()` | `src/lib/utils.ts` | `clsx` + `tailwind-merge` já ensinado sobre `text-title/section/body/caption`, `rounded-card/control/pill`, `shadow-overlay`. |
| Portais | `src/components/ui/portal.ts` | Diálogos, menus, popovers e dicas montam **dentro de `.app-shell`** para herdar tokens e tema. |

### Primitivas disponíveis (`@/components/ui`)
`Button`/`IconButton`, `Card` + `SectionHeader`, `Badge`, `Dialog`/`Modal`, `Skeleton`/`KpiSkeleton`/`ListSkeleton`, `ProgressBar`,
`EmptyState`, `KpiCard`, `Sparkline`, `DropdownMenu`, `ActionsMenu` (botão ⋯), `Popover`, `Tooltip` + `InfoTip`, `Tabs` (pílula deslizante),
`Toaster` + `toast` + `toastWithUndo`, `Money`, `Calendar` (pt-BR), `DatePicker`/`MonthPicker`, `FormSheet`/`FormGrid`/`RowList`/`Disclosure`.

Arquivos `.tsx` de `ui/` exportam só componentes (regra `react-refresh/only-export-components`): as variantes `cva` ficam em
`button-variants.ts` / `badge-variants.ts` e `toast`/`toastWithUndo` em `toast.ts`. Importe tudo pelo índice `@/components/ui`.

## Regras de tokens (obrigatórias)

1. **Só tokens.** A paleta padrão do Tailwind foi removida (`--color-*: initial`): `bg-red-500`, `text-zinc-400`, `bg-white` não existem.
   Use `bg-primary`, `bg-surface`, `bg-elevated`, `text-foreground`, `text-muted-foreground`, `text-positive`, `text-negative-on-soft`,
   `border-border`, `ring-ring` etc. (lista completa em `@theme inline`, `src/styles/index.css`).
2. **Nenhum hex em `.tsx`** — nem em string (`"#10b981"`), nem em classe arbitrária (`bg-[#10b981]`). Cor nova = variável nova em
   `tokens.css` (tema escuro **e** claro) + nome em `@theme inline`. Os testes `tests/source-guards.test.ts` barram hex e paleta padrão.
3. **Valores** sempre pelo componente `Money` (ver "Valores e fonte") e com `tabular-nums`; valores em destaque também com `whitespace-nowrap` e fonte fluida
   (`text-[clamp(...cqi...)]` dentro de `@container`) em vez de quebrar "R$ 10.300," / "00".
4. **Campos** com 16px abaixo de 1024px (evita zoom do iOS) — já garantido por `.app-shell input` em `app.css`.
5. **Toque**: alvos de 44px (`min-h-11`, `size-11`) no celular.
6. **Datas**: nunca `input type="date|month"`. Use `DatePicker`/`MonthPicker` (texto dd/mm/aaaa com máscara + calendário pt-BR;
   o valor continua ISO `aaaa-mm-dd` / `aaaa-mm`). Conversões e validação em `src/lib/date-input.ts`.
7. **Classes de teste**: ao migrar uma tela, mantenha as classes que os testes e2e procuram (ex.: `.overview-hero`,
   `.overview-balance-value`, `.kpi-grid .kpi-card`, `.sidebar`, `.screen-header`) ao lado dos utilitários; depois apague a regra
   antiga correspondente em `app.css`.

## Valores e fonte (polimento premium)

- **Fonte:** Geist Sans e Geist Mono auto-hospedadas (`@fontsource-variable/geist` e `geist-mono`, OFL-1.1), só o subconjunto latino,
  declaradas em `src/styles/fonts.css`. O build injeta `<link rel="preload">` da Geist Sans (plugin em `vite.config.ts`) e o
  Service Worker (`public/sw.js`, `CACHE_NAME` v13) pré-carrega os `.woff2` referenciados pela folha, então a fonte funciona offline.
  `font-mono` (Geist Mono) fica para finais de cartão e códigos; valores usam a Geist Sans com `tabular-nums`.
- **`Money`** (`@/components/ui` → `money.tsx`, regras puras em `src/lib/money-parts.ts`): mesmo contrato de `formatBRL`
  (bigint = centavos; número ou texto = reais), sem ponto flutuante. Divide o valor em sinal, símbolo, inteiro e centavos:
  - `variant`: `display` (saldo principal), `figure` (totais de seção), `row` (linhas, padrão) e `inline` (texto corrido, herda tudo);
  - `tone`: `inherit` (símbolo e centavos em cor secundária), `auto` (verde/vermelho pelo sinal), `positive`, `negative`, `foreground`, `muted`;
  - `sign`: `auto` (só "−"), `always` ("+"/"−", ex.: recorrências e importação) ou `never`;
  - `masked`: "Ocultar saldos" mostra `R$ ••••••`;
  - `animate`: rola o valor ao mudar, nunca na primeira exibição nem com `prefers-reduced-motion`; leitores de tela leem só o valor final.
  - O texto final é igual ao formatado (`−R$ 1.234,56`, sinal tipográfico U+2212), então buscas e testes continuam funcionando.
  - Ganchos de teste: `.money`, `.money-int`, `.money-cents`, `.money-symbol` e `data-money="positive|negative|zero|masked"`.
- Textos que não são JSX (rótulos `aria-label`, `title`, opções de `<select>`, legendas compactas de gráfico) continuam com `formatBRL`/`formatCents`.
- O antigo `NumberTicker` foi removido; use `<Money animate />`.

## Movimento e superfícies (polimento premium)

- **Toque:** botões, links, `summary` e `[role=button]` dentro de `.app-shell` encolhem para `--press-scale` (0,98) e ganham
  `brightness(--press-brightness)` (1,1 no escuro, 0,95 no claro) enquanto pressionados — regra única em `src/styles/index.css`
  (camada `components`), com a propriedade `scale` do Tailwind v4. Para excluir um elemento: `data-no-press`.
- **Troca de tela:** `.panel`, `.reports-panel` e `.overview-grid` entram com `animate-screen-in` (180 ms, opacidade + 6px) quando
  deixam de estar `hidden`; `.subpanel` só esmaece (160 ms). Sem `key` nem remontagem: formulários abertos não perdem estado.
- **Folhas e diálogos:** entrada `animate-sheet-in` (200 ms, curva `--ease-sheet`), saída `animate-sheet-out` (140 ms);
  menus, popovers e dicas continuam com `pop-in/out`.
- **Esqueleto:** faixa de brilho suave (`--skeleton-highlight`, 1,6 s); parado e sem faixa com "reduzir movimento".
- **Reduzir movimento:** todas as regras acima ficam em `@media (prefers-reduced-motion: no-preference)`; os componentes Radix usam
  `motion-reduce:data-[state]:animate-none` (o variante `data-[state]` venceria um `motion-reduce:animate-none` simples).
  Coberto por `tests/e2e/premium.spec.ts`.
- **Superfícies:** cartões de seção usam `border-border-soft` + `shadow-surface` (brilho de 1px no topo no escuro, sombra mínima no
  claro); blocos internos usam só `border-border-soft`. Raios: `rounded-card` (14), `rounded-control` (10), `rounded-lg` (8), `rounded-pill`.
- **Estados vazios:** sempre `EmptyState` com um ícone do lucide (círculo com borda suave, ícone em `text-primary`), sem ilustrações.
- **Ícones:** traço 1,75 (2 nos glifos de até 16px), garantido por CSS em `svg.lucide`.
- **Select:** os `<select>` continuam nativos de propósito — no iPhone e no Android abrem o seletor do sistema, já têm 16px abaixo de
  1024px, teclado e leitores de tela funcionam, e os formulários/testes dependem do valor nativo. A base em `app.css` desenha a seta,
  borda, foco e as opções no tema escuro. O `Select` do shadcn fica para listas longas com busca (bancos, categorias já usam combobox).

## Como adicionar um componente do shadcn/ui ou do 21st.dev

1. Copie o código do componente para `src/components/ui/<nome-minusculo>.tsx` (ou rode `npx shadcn@latest add <nome>` —
   o `components.json` já aponta os aliases; revise o arquivo gerado antes de commitar).
2. Instale a dependência Radix/terceira que ele usar com `npx -y npm@11.21.2 install <pacote>` (mantém o lockfile no formato do CI).
3. Troque cores por tokens: `bg-background`/`bg-card`/`bg-popover`/`text-muted-foreground` já existem com os nomes do shadcn;
   remova `dark:` (o tema vem das variáveis) e qualquer hex/`bg-zinc-*`.
4. Se ele usa portal (Dialog, Popover, DropdownMenu, Tooltip, Select…), passe `container={portalContainer()}` ao `*.Portal`.
5. Textos em português; rótulos acessíveis (`aria-label`) em botões só com ícone.
6. Exporte em `src/components/ui/index.ts` e rode `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.
7. Animações: use `animate-pop-in/out`, `animate-fade-in/out`, `animate-sheet-in` (definidas em `@theme`) e respeite
   `prefers-reduced-motion` quando a animação for contínua.

## Fase 1 (esta PR)

- Base Tailwind v4, tokens mapeados (inclui nomes do shadcn e tema claro), `cn()`, alias `@/`, primitivas acima.
- Sidebar e MobileHeader em Tailwind.
- `App.tsx`: `.app-main`/`.dashboard` em Tailwind; `TooltipProvider` + `Toaster` montados; faixa de abas duplicada de Gastos
  removida (a navegação é a gaveta); todas as datas viraram `DatePicker`/`MonthPicker` (App, ReceivablesPanel, InvestmentForm);
  Editar/Excluir de contas e cartões no menu ⋯; exclusão de lançamento com "Desfazer" (5 s; confirma ao sair da página/conta);
  textos de Conexões, Investimentos e Relatórios encurtados (detalhes em ⓘ); Metas com formulários de empréstimo, devolução e
  horas extras atrás de botões.
- Visão Geral (`DashboardOverview`, `OverviewHero`) em Tailwind, com valores animados (hoje `Money`), esqueletos no formato real, grade bento
  ≥1024px, cartão de boas-vindas para conta nova, abas 6/12 meses no Fluxo mensal.
- Relatórios em Tailwind, valores sem quebra e com fonte fluida.
- Regras antigas sem uso removidas de `app.css` (verificado por varredura de classes em `src/`, `index.html` e `tests/`).

## Fase 2

Feito na branch `feat/tailwind-fase-2`:

- **Lançamentos** (`src/features/transactions/TransactionsScreen.tsx`, regras puras em `transaction-groups.ts`): lista agrupada por dia
  com cabeçalho fixo (abaixo do cabeçalho de 56px no celular) e saldo do dia (receitas − despesas; transferências e cancelados fora),
  filtros em pílulas (Todos, Despesas, Receitas, Transferências, Previstos) com contagem, linha toca → detalhes (data, situação,
  conta/cartão, pagamento) e ações no menu ⋯ (Abrir comprovante, Editar, Excluir — o "Desfazer" continua), esqueleto no formato da lista,
  estado vazio com ação e estado vazio do filtro. Resumo (contas, cartões, despesas do mês) e "Gastos por categoria" no mesmo arquivo.
- **Contas e cartões** (`src/features/accounts/FinanceCards.tsx`): `AccountCard`, `CreditCardTile` e `CardBrandMark`. Superfícies,
  brilho e sombras viraram tokens (`--finance-*` em `tokens.css`, tema escuro e claro) e as cores das bandeiras viraram
  `--brand-*` / `text-brand-*` (com versões legíveis no tema claro). Limite disponível e fatura respeitam "ocultar saldos".
  Pagamentos de fatura em lista com menu ⋯.
- **Orçamentos/Recorrências**, **Conexões**, **Metas** (lista de metas), **Ajustes** e as seções do App em **Investimentos**
  (Carteira, Radar, Proventos): `SectionHeader` com ícone, listas com valores `tabular-nums`, ações secundárias no menu ⋯
  (pausar/reativar recorrência e alerta, excluir alerta), botões do design system com 44px no celular.
- Regras antigas sem uso apagadas de `app.css` (varredura de classes em `src/`, `index.html` e `tests/`).

- **Investimentos**: `FixedIncomeHub` (renda fixa), `PortfolioAllocation` (total, barras por classe, roscas por classe/ativo),
  `InvestmentAssetActions` (histórico, editar, excluir com confirmação), `InvestmentForm` (seletor de tipo em 2 colunas no celular,
  campos por tipo, validação) e `IncomeGoalsPanel` (metas de rendimento) em Tailwind.
- **Valores a receber** (`ReceivablesPanel`): resumo, empréstimos, devoluções e horas extras em `Card` + `SectionHeader`.
- **Novo lançamento**: `QuickEntryModal` (tipos), formulário de lançamento (`FormGrid`, logo do estabelecimento), `CategoryCombobox`
  e `CategoryIcon` (cor da categoria por `color-mix` com `--category-color`).
- **Gráficos e progresso**: `CashflowChart`, `DonutChart` e `GoalProgress` só com tokens (`fill-chart-income`, `stroke-chart-grid`,
  `bg-linear-to-r from-secondary to-primary`…), `tabular-nums` e `motion-reduce:` em toda animação (`animate-bar-grow`,
  `animate-donut-in`, `animate-celebrate`).
- **Padrão único de formulário de cadastro** (`@/components/ui` → `form-sheet.tsx`):
  - `FormSheet`: botão de linha inteira (classe `management-drawer`, gancho de teste) que abre o formulário num `Modal` de tamanho
    `form` — folha presa embaixo no celular, centralizada a partir de 560px, foco preso, Esc/Fechar e foco devolvido ao botão.
    É **controlado** pelo pai: em `App.tsx` um único estado `formSheet` (`"account"`, `"card"`, `"goal"`, `"contribution:<id>"`…)
    garante uma folha por vez e fecha a folha quando a gravação dá certo (no erro ela continua aberta com os dados).
    Editar conta/cartão pelo menu ⋯ abre a mesma folha; fechar descarta a edição.
  - `FormGrid` (1 coluna; 2 a partir de 560px; `wide-field` e `<p>` ocupam a linha), `FormSubmit`, `FormActions`.
  - `RowList` + `RowItem`: lista de registros com divisórias (substitui `.account-list`).
  - `Disclosure`: seção recolhível nativa (`details/summary`) para conteúdo opcional (detalhes da renda fixa, histórico de operações,
    "Dados, backup e privacidade").
- `app.css` caiu de 833 para ~370 linhas: sobram base (`.app-shell` e campos — 16px abaixo de 1024px), tela pública/login, toast,
  `.tx-icon`, `.segmented`, campo de arquivo e o layout do `.dashboard` (≥1360px). Varredura de classes em `src/`, `index.html` e `tests/`.

Ficou para depois (não feito na Fase 2): `Select` do shadcn no lugar dos `<select>` nativos e a redução do pacote JS
(o JS cresceu ~3 kB gz com as classes; o CSS caiu ~2,8 kB gz). Os `<select>` e campos de texto continuam estilizados pela base de `app.css`.

### Plano original da Fase 2

- Migrar as telas restantes que ainda usam a folha antiga: Lançamentos (lista e edição), Contas e cartões (`.finance-*`),
  Orçamentos/Recorrências, Conexões, Investimentos (`FixedIncomeHub`, `PortfolioAllocation`, `InvestmentForm`, `IncomeGoalsPanel`),
  Metas/Recebíveis, Ajustes, `QuickEntryModal`, `CategoryCombobox`, gráficos (`CashflowChart`, `DonutChart`).
- Trocar `<details className="management-drawer">` por um padrão único (Dialog/Sheet no celular, Popover/inline no desktop).
- `Select` do shadcn no lugar dos `<select>` onde a busca ajudar (bancos, categorias).
- Reduzir o pacote JS (a Fase 1 adicionou ~88 kB gz): avaliar trocar `react-day-picker` + `date-fns` por um calendário próprio
  (a grade de mês já existe no `MonthPicker`), e medir o custo de `tailwind-merge`/`sonner`. Divisão de código continua
  bloqueada enquanto `public/sw.js` só pré-carrega os assets do `index.html`.
- Apagar de `app.css` cada bloco assim que a tela correspondente migrar.

## Fase 3

- Remover `app.css` e importar o preflight do Tailwind (com a base de `tokens.css` reduzida ao necessário).
- Dividir `App.tsx` por tela (rotas/estado), sem mudar contratos com o Supabase.
- Revisar o tema claro tela a tela e cobrir com testes visuais (capturas comparadas no CI).
