import type { ComponentProps, Dispatch, FormEvent, ReactNode, SetStateAction } from "react";
import { Bell, MessageCircle, Pause, Pencil, PiggyBank, Play, Plus, Repeat, Trash2, Upload } from "lucide-react";
import { formatDateBR, todayInBrazil } from "../../lib/date";
import { formatCents } from "../../lib/format";
import { decimalToBrlInput, decimalToCents, formatBrlInput } from "../../lib/money";
import { absCents, flowCents } from "../../lib/money-parts";
import type { OptionalModule } from "../../lib/load-status";
import { budgetDaysLeft, sortBudgetCards, summarizeBudgets } from "../budgets/budget-cards";
import type { AccountRow, BudgetRow, BudgetSpendRow, CardInvoiceInstallmentRow, CardRow, CategoryRow, ImportPreviewRow, PushSubscriptionRow, RecurrenceRow, TransactionRow, WhatsappLinkState } from "../../types/app";
import type { GastosView } from "../../components/layout/navigation";
import { CategoryCombobox } from "../../components/categories/CategoryCombobox";
import { CategoryIcon } from "../../components/categories/CategoryIcon";
import { TransactionGlyph } from "../../components/transactions/TransactionGlyph";
import { TransactionsList } from "../transactions/TransactionsScreen";
import { WhatsappCodeCountdown } from "../connections/WhatsappCodeCountdown";
import { ActionsMenu, Badge, Button, DatePicker, EmptyState, FileField, FormGrid, FormSheet, FormSubmit, GoalProgress, ListSkeleton, Money, SectionHeader } from "../../components/ui";

/** "1 conta ativa" / "3 contas ativas". */
function plural(count: number, singular: string, pluralForm: string): string {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

export type GastosPlanningPanelProps = {
  gastosView: GastosView;
  dataLoaded: boolean;
  busy: boolean;
  balancesHidden: boolean;
  accounts: readonly AccountRow[];
  cards: readonly CardRow[];
  categories: readonly CategoryRow[];
  budgets: readonly BudgetRow[];
  budgetSpend: readonly BudgetSpendRow[];
  currentBudgetMonthStart: string;
  currentBudgetYear: number;
  currentBudgetMonth: number;
  budgetCategoryId: string;
  setBudgetCategoryId: Dispatch<SetStateAction<string>>;
  budgetLimit: string;
  setBudgetLimit: Dispatch<SetStateAction<string>>;
  sheet: (id: string) => { open: boolean; onOpenChange: (open: boolean) => void };
  categoryPickerProps: Pick<ComponentProps<typeof CategoryCombobox>, "categories" | "onCreate" | "onRename" | "onDelete">;
  onSaveBudget: (event: FormEvent<HTMLFormElement>) => void;
  onDeleteBudget: (budget: BudgetRow) => void;
  moduleUnavailable: (...modules: OptionalModule[]) => boolean;
  moduleNotice: (...modules: OptionalModule[]) => ReactNode;
  whatsappLink: WhatsappLinkState | null;
  whatsappSummaryEnabled: boolean;
  setWhatsappSummaryEnabled: Dispatch<SetStateAction<boolean>>;
  onSaveWhatsappSummaryPreference: () => void;
  onUnlinkWhatsapp: () => void;
  onGenerateWhatsappLinkCode: () => void;
  whatsappLinkCode: string;
  whatsappLinkCodeExpiresAt: string;
  whatsappProviderReady: boolean;
  pushSubscriptions: readonly PushSubscriptionRow[];
  onTogglePushNotifications: () => void;
  importDestinationType: "account" | "card";
  setImportDestinationType: Dispatch<SetStateAction<"account" | "card">>;
  importDestinationId: string;
  setImportDestinationId: Dispatch<SetStateAction<string>>;
  importFileName: string;
  setImportFileName: Dispatch<SetStateAction<string>>;
  importPreview: readonly ImportPreviewRow[];
  setImportPreview: Dispatch<SetStateAction<ImportPreviewRow[]>>;
  onPreviewStatementFile: (file: File | undefined) => void;
  onConfirmStatementImport: () => void;
  onNotice: (message: string) => void;
  recurrences: readonly RecurrenceRow[];
  onCreateRecurrence: (event: FormEvent<HTMLFormElement>) => void;
  onToggleRecurrence: (rule: RecurrenceRow) => void;
  recurrenceName: string;
  setRecurrenceName: Dispatch<SetStateAction<string>>;
  recurrenceKind: "income" | "expense";
  setRecurrenceKind: Dispatch<SetStateAction<"income" | "expense">>;
  recurrenceAmount: string;
  setRecurrenceAmount: Dispatch<SetStateAction<string>>;
  recurrenceFrequency: RecurrenceRow["frequency"];
  setRecurrenceFrequency: Dispatch<SetStateAction<RecurrenceRow["frequency"]>>;
  recurrenceInterval: string;
  setRecurrenceInterval: Dispatch<SetStateAction<string>>;
  recurrenceWeekday: string;
  setRecurrenceWeekday: Dispatch<SetStateAction<string>>;
  recurrenceMonthDay: string;
  setRecurrenceMonthDay: Dispatch<SetStateAction<string>>;
  recurrenceMonth: string;
  setRecurrenceMonth: Dispatch<SetStateAction<string>>;
  recurrenceStart: string;
  setRecurrenceStart: Dispatch<SetStateAction<string>>;
  recurrenceEnd: string;
  setRecurrenceEnd: Dispatch<SetStateAction<string>>;
  recurrenceCategoryId: string;
  setRecurrenceCategoryId: Dispatch<SetStateAction<string>>;
  recurrenceAccountId: string;
  setRecurrenceAccountId: Dispatch<SetStateAction<string>>;
  recurrenceCardId: string;
  setRecurrenceCardId: Dispatch<SetStateAction<string>>;
  transactions: readonly TransactionRow[];
  cardInstallments: readonly CardInvoiceInstallmentRow[];
  transactionsMonth: string | null;
  setTransactionsMonth: Dispatch<SetStateAction<string | null>>;
  receiptTransactionIds: ReadonlySet<string>;
  transactionLimit: number;
  onShowMore: () => void;
  expandedTransactionId: string | null;
  setExpandedTransactionId: Dispatch<SetStateAction<string | null>>;
  editingTransactionId: string | null;
  setEditingTransactionId: Dispatch<SetStateAction<string | null>>;
  editDescription: string;
  setEditDescription: Dispatch<SetStateAction<string>>;
  editAmount: string;
  setEditAmount: Dispatch<SetStateAction<string>>;
  editDate: string;
  setEditDate: Dispatch<SetStateAction<string>>;
  editStatus: "paid" | "planned";
  setEditStatus: Dispatch<SetStateAction<"paid" | "planned">>;
  onSaveTransactionEdit: (item: TransactionRow) => void;
  onOpenTransactionForm: (kind: "income" | "expense" | "transfer") => void;
  onBeginTransactionEdit: (item: TransactionRow) => void;
  onDeleteTransaction: (item: TransactionRow) => void;
  onOpenReceiptFile: (id: string) => void;
};

/**
 * Resto da secao "Gastos": orcamentos e recorrencias (planejar), WhatsApp,
 * notificacoes e importacao (conexoes) e a lista de lancamentos.
 * Extraido do App.tsx sem mudanca de comportamento; tudo chega por props.
 */
export function GastosPlanningPanel({
  gastosView,
  dataLoaded,
  busy,
  balancesHidden,
  accounts,
  cards,
  categories,
  budgets,
  budgetSpend,
  currentBudgetMonthStart,
  currentBudgetYear,
  currentBudgetMonth,
  budgetCategoryId,
  setBudgetCategoryId,
  budgetLimit,
  setBudgetLimit,
  sheet,
  categoryPickerProps,
  onSaveBudget,
  onDeleteBudget,
  moduleUnavailable,
  moduleNotice,
  whatsappLink,
  whatsappSummaryEnabled,
  setWhatsappSummaryEnabled,
  onSaveWhatsappSummaryPreference,
  onUnlinkWhatsapp,
  onGenerateWhatsappLinkCode,
  whatsappLinkCode,
  whatsappLinkCodeExpiresAt,
  whatsappProviderReady,
  pushSubscriptions,
  onTogglePushNotifications,
  importDestinationType,
  setImportDestinationType,
  importDestinationId,
  setImportDestinationId,
  importFileName,
  setImportFileName,
  importPreview,
  setImportPreview,
  onPreviewStatementFile,
  onConfirmStatementImport,
  onNotice,
  recurrences,
  onCreateRecurrence,
  onToggleRecurrence,
  recurrenceName,
  setRecurrenceName,
  recurrenceKind,
  setRecurrenceKind,
  recurrenceAmount,
  setRecurrenceAmount,
  recurrenceFrequency,
  setRecurrenceFrequency,
  recurrenceInterval,
  setRecurrenceInterval,
  recurrenceWeekday,
  setRecurrenceWeekday,
  recurrenceMonthDay,
  setRecurrenceMonthDay,
  recurrenceMonth,
  setRecurrenceMonth,
  recurrenceStart,
  setRecurrenceStart,
  recurrenceEnd,
  setRecurrenceEnd,
  recurrenceCategoryId,
  setRecurrenceCategoryId,
  recurrenceAccountId,
  setRecurrenceAccountId,
  recurrenceCardId,
  setRecurrenceCardId,
  transactions,
  cardInstallments,
  transactionsMonth,
  setTransactionsMonth,
  receiptTransactionIds,
  transactionLimit,
  onShowMore,
  expandedTransactionId,
  setExpandedTransactionId,
  editingTransactionId,
  setEditingTransactionId,
  editDescription,
  setEditDescription,
  editAmount,
  setEditAmount,
  editDate,
  setEditDate,
  editStatus,
  setEditStatus,
  onSaveTransactionEdit,
  onOpenTransactionForm,
  onBeginTransactionEdit,
  onDeleteTransaction,
  onOpenReceiptFile,
}: GastosPlanningPanelProps) {
  return (
    <>
      <section className={"subpanel grid min-w-0 content-start gap-4 rounded-card border border-border-soft bg-card shadow-surface p-4 lg:p-6"} hidden={gastosView !== "planejar"} id="gastos-orcamentos" aria-labelledby="budgets-title" aria-busy={!dataLoaded || undefined}>
        <SectionHeader title="Orçamentos do mês" titleId="budgets-title" icon={PiggyBank} caption={<span className="first-letter:uppercase">{new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" }).format(new Date(`${currentBudgetMonthStart}T12:00:00`))}</span>} />
        <FormSheet {...sheet("budget")} label="Definir orçamento" title="Definir orçamento"><FormGrid onSubmit={(event) => void onSaveBudget(event)}>
          <CategoryCombobox {...categoryPickerProps} label="Categoria" kind="expense" value={budgetCategoryId} onChange={setBudgetCategoryId} allowEmpty={false} required />
          <label>Limite mensal (R$)<input inputMode="decimal" value={budgetLimit} onChange={(event) => setBudgetLimit(formatBrlInput(event.target.value))} placeholder="0,00" required /></label>
          <FormSubmit disabled={busy || categories.every((category) => category.kind !== "expense")}>Definir ou atualizar limite</FormSubmit>
        </FormGrid></FormSheet>
        {!dataLoaded ? <ListSkeleton rows={3} /> : budgets.length === 0 ? <EmptyState icon={PiggyBank} compact title="Nenhum orçamento neste mês" action={<Button variant="primary" icon={Plus} onClick={() => sheet("budget").onOpenChange(true)}>Definir primeiro orçamento</Button>}>Defina limites para acompanhar os gastos por categoria neste mês.</EmptyState> : (() => {
          const cards = sortBudgetCards(budgets.map((budget) => ({
            id: budget.id,
            name: categories.find((item) => item.id === budget.category_id)?.name ?? "Categoria",
            spentCents: budgetSpend.filter((item) => item.category_id === budget.category_id).reduce((total, item) => total + decimalToCents(item.settled_amount), 0n),
            limitCents: decimalToCents(budget.limit_amount),
          })));
          const totals = summarizeBudgets(cards);
          const byId = new Map(budgets.map((budget) => [budget.id, budget]));
          const exceededCards = cards.filter((card) => card.exceeded);
          const daysLeft = budgetDaysLeft(currentBudgetYear, currentBudgetMonth, todayInBrazil());
          const lastDay = new Date(currentBudgetYear, currentBudgetMonth, 0).getDate();
          return <div className="grid gap-4">
            <div className="finance-totals grid grid-cols-3 gap-2">
              <div className="grid gap-0.5 rounded-card border border-border-soft bg-card px-3 py-3 text-center shadow-surface">
                <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Limites</span>
                <Money className="text-body font-bold text-foreground" variant="figure" value={totals.limitCents} masked={balancesHidden} />
              </div>
              <div className="grid gap-0.5 rounded-card border border-border-soft bg-card px-3 py-3 text-center shadow-surface">
                <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Gasto</span>
                <Money className="text-body font-bold text-foreground" variant="figure" value={totals.spentCents} masked={balancesHidden} />
              </div>
              <div className="grid gap-0.5 rounded-card border border-border-soft bg-card px-3 py-3 text-center shadow-surface">
                <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Restante</span>
                <Money className="text-body font-bold" variant="figure" tone="auto" value={totals.remainingCents} masked={balancesHidden} />
              </div>
            </div>
            {exceededCards.length > 0 && <p className="m-0 flex flex-wrap items-center gap-1.5 rounded-control border border-negative/30 bg-negative-soft px-3 py-2.5 text-sm font-medium text-negative-on-soft">
              {exceededCards.length === 1
                ? <><strong>{exceededCards[0].name}</strong> estourou o limite em <Money value={-exceededCards[0].remainingCents} variant="inline" masked={balancesHidden} /></>
                : <><strong>{exceededCards.length} orçamentos estourados</strong> neste mês</>}
            </p>}
            <ul className="budget-list m-0 grid list-none gap-3 p-0 sm:grid-cols-2">{cards.map((card) => {
              const budget = byId.get(card.id);
              if (!budget) return null;
              const category = categories.find((item) => item.id === budget.category_id);
              const pace = daysLeft > 0 ? card.remainingCents / BigInt(daysLeft) : card.remainingCents;
              return <li key={card.id} className="budget-row grid gap-2.5 rounded-card border border-border-soft bg-card p-4 shadow-surface" data-state={card.exceeded ? "over" : card.percent > 80 ? "warning" : "ok"}>
                <div className="flex min-w-0 items-center gap-3">
                  {category && <CategoryIcon category={category} size={36} />}
                  <span className="grid min-w-0 flex-1 gap-0.5">
                    <strong className="budget-row-title truncate text-body font-semibold text-foreground">{card.name}</strong>
                    <small className={card.exceeded ? "text-caption font-medium text-negative-on-soft" : card.percent > 80 ? "text-caption font-medium text-warning" : "text-caption text-muted-foreground"}>{card.exceeded ? "Limite ultrapassado" : card.percent > 80 ? "Perto do limite" : "Dentro do limite"}</small>
                  </span>
                  <Badge tone={card.exceeded ? "negative" : card.percent >= 90 ? "warning" : "positive"}>{card.exceeded ? "Estourado" : card.percent >= 90 ? "Quase no limite" : "Sob controle"}</Badge>
                  <ActionsMenu label={`Ações do orçamento de ${card.name}`} disabled={busy} className="my-0 mr-[-10px]"
                    items={[{ label: "Editar limite", icon: Pencil, onSelect: () => { setBudgetCategoryId(budget.category_id); setBudgetLimit(decimalToBrlInput(budget.limit_amount)); sheet("budget").onOpenChange(true); } }, { label: "Excluir orçamento", icon: Trash2, destructive: true, onSelect: () => void onDeleteBudget(budget) }]} />
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[22px] leading-tight font-bold text-foreground tabular-nums">{card.percent}%</span>
                  <span className="shrink-0 text-right text-caption text-muted-foreground tabular-nums"><Money value={card.spentCents} className="block text-body text-foreground" masked={balancesHidden} />{" "}de <Money value={card.limitCents} variant="inline" masked={balancesHidden} /></span>
                </div>
                <GoalProgress mode="budget" current={Number(card.spentCents)} target={Number(card.limitCents)} label={`Uso do orçamento de ${card.name}`} format={(cents) => formatCents(BigInt(Math.round(cents)))} />
                <p className="m-0 text-caption text-muted-foreground tabular-nums">{card.exceeded
                  ? <>Passou <Money value={-card.remainingCents} variant="inline" masked={balancesHidden} /> do limite</>
                  : daysLeft > 0
                    ? <>Restam <Money value={card.remainingCents} variant="inline" masked={balancesHidden} /> · <Money value={pace} variant="inline" masked={balancesHidden} />{" "}/dia até dia {lastDay}</>
                    : <>Restam <Money value={card.remainingCents} variant="inline" masked={balancesHidden} /></>}</p>
              </li>;
            })}</ul>
          </div>;
        })()}
        <p className="helper-text m-0">Conta só despesas realizadas neste mês; previstas ficam de fora.</p>
      </section>
      <section className="subpanel channel-card channel-card--whatsapp grid min-w-0 content-start gap-4 rounded-card border border-border-soft bg-card shadow-surface p-4 lg:p-6" hidden={gastosView !== "conexoes"} id="gastos-integracoes" aria-labelledby="whatsapp-title">
        <SectionHeader titleId="whatsapp-title" icon={MessageCircle} title="WhatsApp"
          action={<Badge tone={moduleUnavailable("whatsapp") ? "warning" : whatsappLink ? "positive" : "neutral"}>{moduleUnavailable("whatsapp") ? "Indisponível agora" : whatsappLink ? "Vinculado" : "Não vinculado"}</Badge>} />
        {moduleNotice("whatsapp")}
        <p className="helper-text m-0">O envio e o recebimento de mensagens ainda não estão ativos. Nenhuma mensagem é enviada.</p>
        {whatsappLink ? <>
          <p className="helper-text m-0">Número vinculado: <span className="text-foreground tabular-nums">{whatsappLink.phone}</span></p>
          <label className="inline-checkbox"><input type="checkbox" checked={whatsappSummaryEnabled} onChange={(event) => setWhatsappSummaryEnabled(event.target.checked)} /> Aceito receber um resumo financeiro semanal por WhatsApp.</label>
          <div className="flex flex-wrap gap-2"><Button variant="primary" className="min-h-11 flex-1 sm:flex-none lg:min-h-10" onClick={() => void onSaveWhatsappSummaryPreference()} disabled={busy}>Salvar consentimento</Button><Button variant="danger" className="min-h-11 lg:min-h-9" onClick={() => void onUnlinkWhatsapp()} disabled={busy}>Desvincular</Button></div>
        </> : <>
          <p className="helper-text m-0">Vincule seu número com um código temporário. Isso não ativa resumos.</p>
          <Button variant="primary" className="min-h-11 justify-self-start lg:min-h-10" onClick={() => void onGenerateWhatsappLinkCode()} disabled={busy}>Gerar código de vinculação</Button>
          {whatsappLinkCode && <div className="notice m-0 grid gap-1.5" aria-live="polite">
            <p className="m-0">Código temporário: <strong className="font-mono text-base tracking-[.12em] tabular-nums">{whatsappLinkCode}</strong> · {whatsappLinkCodeExpiresAt ? <WhatsappCodeCountdown expiresAt={whatsappLinkCodeExpiresAt} /> : "Expira em 10 minutos."}</p>
            {whatsappProviderReady
              ? <p className="m-0">Envie este código de 6 dígitos para o número oficial do GranaViva no WhatsApp para concluir a vinculação.</p>
              : <p className="m-0">O número oficial do GranaViva ainda não foi configurado, então não há para onde enviar o código por enquanto. A vinculação será liberada quando o número estiver disponível.</p>}
          </div>}
        </>}
      </section>
      <section className="subpanel channel-card channel-card--push grid min-w-0 content-start gap-4 rounded-card border border-border-soft bg-card shadow-surface p-4 lg:p-6" hidden={gastosView !== "conexoes"} id="gastos-notificacoes" aria-labelledby="push-title">
        <SectionHeader title="Notificações neste dispositivo" titleId="push-title" icon={Bell} caption={moduleUnavailable("notificacoes") ? "Indisponível agora" : `${pushSubscriptions.length} ${pushSubscriptions.length === 1 ? "inscrição" : "inscrições"} na conta`} />
        {moduleNotice("notificacoes")}
        <p className="helper-text m-0">Receba avisos neste aparelho. O navegador pede sua permissão. Os avisos chegam quando o serviço de envio estiver ativo.</p>
        {pushSubscriptions.length > 0 ? <>
          <p className="helper-text m-0">Este dispositivo está inscrito para notificações ({pushSubscriptions.length} {pushSubscriptions.length === 1 ? "inscrição" : "inscrições"} na conta).</p>
          <Button variant="danger" className="min-h-11 justify-self-start lg:min-h-10" onClick={() => void onTogglePushNotifications()} disabled={busy}>Desativar notificações neste dispositivo</Button>
        </> : <Button variant="primary" className="min-h-11 justify-self-start lg:min-h-10" onClick={() => void onTogglePushNotifications()} disabled={busy}>Ativar notificações</Button>}
      </section>
      <section className="subpanel channel-card channel-card--imports grid min-w-0 content-start gap-4 rounded-card border border-border-soft bg-card shadow-surface p-4 lg:p-6" hidden={gastosView !== "conexoes"} id="gastos-importacao" aria-labelledby="imports-title">
        <SectionHeader title="Importar extrato bancário" titleId="imports-title" icon={Upload} caption="CSV ou OFX, até 5 MB" />
        <p className="helper-text m-0">Você revisa a prévia, sem duplicados, antes de importar.</p>
        <div className="grid min-w-0 gap-3 min-[560px]:grid-cols-2 [&>.file-field]:col-span-full">
          <label>Destino<select value={importDestinationType} onChange={(event) => { const next = event.target.value as "account" | "card"; setImportDestinationType(next); setImportDestinationId(next === "account" ? accounts[0]?.id ?? "" : cards[0]?.id ?? ""); setImportPreview([]); setImportFileName(""); }}><option value="account">Conta</option><option value="card">Cartão</option></select></label>
          <label>{importDestinationType === "account" ? "Conta" : "Cartão"}<select value={importDestinationId} onChange={(event) => { setImportDestinationId(event.target.value); setImportPreview([]); setImportFileName(""); }} required><option value="">Selecione</option>{(importDestinationType === "account" ? accounts : cards).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <FileField label="Arquivo CSV ou OFX" accept=".csv,.ofx,text/csv,application/x-ofx" disabled={busy} fileName={importFileName} onFile={(file) => void onPreviewStatementFile(file)} />
        </div>
        {importPreview.length > 0 && <>
          <SectionHeader as="h3" title="Prévia do extrato" caption={`${importPreview.filter((row) => !row.duplicate).length} novos · ${importPreview.filter((row) => row.duplicate).length} duplicados`} className="border-t border-border pt-4" />
          <ul className="import-preview-list m-0 grid list-none p-0">{importPreview.slice(0, 30).map((row, index) => <li key={row.dedupeKey + index} data-duplicate={row.duplicate ? "true" : "false"} className={"flex min-w-0 items-center gap-3 border-t border-border py-3 first:border-t-0 first:pt-0" + (row.duplicate ? " opacity-60" : "")}>
            <TransactionGlyph kind={row.kind} description={row.description} size={32} />
            <span className="grid min-w-0 flex-1 gap-0.5">
              <strong className="import-preview-title truncate text-body font-medium text-foreground">{row.description}</strong>
              <small className="truncate text-caption text-muted-foreground">{formatDateBR(row.date)} · {row.duplicate ? "Já importado — será ignorado" : "Novo — será criado como realizado"}</small>
            </span>
            <Money value={row.kind === "income" ? absCents(BigInt(row.amountCents)) : -absCents(BigInt(row.amountCents))} sign="always" tone={row.kind === "income" ? "positive" : "foreground"} className="shrink-0 text-body" />
          </li>)}</ul>
          {importPreview.length > 30 && <p className="helper-text m-0">Mostrando 30 de {importPreview.length} linhas; o lote completo será processado após sua confirmação.</p>}
          <div className="flex flex-wrap gap-2"><Button variant="primary" className="min-h-11 flex-1 sm:flex-none lg:min-h-10" onClick={() => void onConfirmStatementImport()} disabled={busy || importPreview.every((row) => row.duplicate)}>Confirmar importação</Button><Button variant="quiet" className="min-h-11 lg:min-h-9" onClick={() => { setImportPreview([]); setImportFileName(""); onNotice("Prévia descartada."); }} disabled={busy}>Descartar prévia</Button></div>
        </>}
      </section>



      <section className={"subpanel grid min-w-0 content-start gap-4 rounded-card border border-border-soft bg-card shadow-surface p-4 lg:p-6"} hidden={gastosView !== "planejar"} id="gastos-recorrencias" aria-labelledby="recurrences-title">
        <SectionHeader title="Recorrências" titleId="recurrences-title" icon={Repeat} caption={plural(recurrences.filter((rule) => rule.is_active).length, "ativa", "ativas")} />
        <FormSheet {...sheet("recurrence")} label="Criar recorrência" title="Criar recorrência"><FormGrid onSubmit={(event) => void onCreateRecurrence(event)}>
          <label>Nome da regra<input value={recurrenceName} onChange={(event) => setRecurrenceName(event.target.value)} maxLength={100} placeholder="Ex.: Aluguel, salário, academia" required /></label>
          <label>Tipo<select value={recurrenceKind} onChange={(event) => { const nextKind = event.target.value as "income" | "expense"; setRecurrenceKind(nextKind); setRecurrenceCategoryId(""); if (nextKind === "income") setRecurrenceCardId(""); }}><option value="expense">Despesa</option><option value="income">Receita</option></select></label>
          <label>Valor (R$)<input inputMode="decimal" value={recurrenceAmount} onChange={(event) => setRecurrenceAmount(formatBrlInput(event.target.value))} placeholder="0,00" required /></label>
          <label>Frequência<select value={recurrenceFrequency} onChange={(event) => setRecurrenceFrequency(event.target.value as RecurrenceRow["frequency"])}><option value="daily">Diária</option><option value="weekly">Semanal</option><option value="biweekly">Quinzenal</option><option value="monthly">Mensal</option><option value="yearly">Anual</option><option value="interval">A cada intervalo de dias</option></select></label>
          {recurrenceFrequency === "interval" && <label>Intervalo em dias<input type="number" min="1" max="366" value={recurrenceInterval} onChange={(event) => setRecurrenceInterval(event.target.value)} required /></label>}
          {recurrenceFrequency === "weekly" && <label>Dia da semana<select value={recurrenceWeekday} onChange={(event) => setRecurrenceWeekday(event.target.value)}>{["Domingo","Segunda-feira","Terça-feira","Quarta-feira","Quinta-feira","Sexta-feira","Sábado"].map((day,index) => <option key={day} value={index}>{day}</option>)}</select></label>}
          {(recurrenceFrequency === "monthly" || recurrenceFrequency === "yearly") && <label>Dia do mês<input type="number" min="1" max="31" value={recurrenceMonthDay} onChange={(event) => setRecurrenceMonthDay(event.target.value)} required /></label>}
          {recurrenceFrequency === "yearly" && <label>Mês<select value={recurrenceMonth} onChange={(event) => setRecurrenceMonth(event.target.value)}>{["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"].map((month,index) => <option key={month} value={index+1}>{month}</option>)}</select></label>}
          <DatePicker label="Começa em" value={recurrenceStart} onChange={(value) => setRecurrenceStart(value)} required />
          <DatePicker label="Termina em (opcional)" min={recurrenceStart} value={recurrenceEnd} onChange={(value) => setRecurrenceEnd(value)} />
          <CategoryCombobox {...categoryPickerProps} label="Categoria" kind={recurrenceKind} value={recurrenceCategoryId} onChange={setRecurrenceCategoryId} />
          <label>Conta<select value={recurrenceAccountId} onChange={(event) => { setRecurrenceAccountId(event.target.value); if (event.target.value) setRecurrenceCardId(""); }}><option value="">Não vinculada</option>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></label>
          <label>Cartão<select value={recurrenceCardId} onChange={(event) => { setRecurrenceCardId(event.target.value); if (event.target.value) setRecurrenceAccountId(""); }} disabled={recurrenceKind !== "expense"}><option value="">Não vincular cartão</option>{cards.map((card) => <option key={card.id} value={card.id}>{card.name} · final {card.last_four}</option>)}</select></label>
          <FormSubmit disabled={busy}>Criar recorrência</FormSubmit>
        </FormGrid></FormSheet>
        {!dataLoaded ? <ListSkeleton rows={2} /> : recurrences.length === 0 ? <EmptyState icon={Repeat} compact title="Nenhuma recorrência" action={<Button variant="primary" icon={Plus} onClick={() => sheet("recurrence").onOpenChange(true)}>Criar recorrência</Button>}>Cadastre uma regra para acompanhar despesas e receitas periódicas.</EmptyState> : <ul className="recurrence-list m-0 grid list-none p-0">{recurrences.map((rule) => <li key={rule.id} className="flex min-w-0 items-center gap-3 border-t border-border py-3 first:border-t-0 first:pt-0" data-active={rule.is_active ? "true" : "false"}>
          <span className={rule.kind === "income" ? "tx-icon is-income" : "tx-icon is-expense"} aria-hidden="true"><Repeat size={18} strokeWidth={1.75} /></span>
          <span className="grid min-w-0 flex-1 gap-0.5">
            <strong className="truncate text-body font-medium text-foreground">{rule.name}</strong>
            <small className="truncate text-caption text-muted-foreground"><span className="sr-only">{rule.kind === "income" ? "Receita" : "Despesa"} · </span>{({daily:"Diária",weekly:"Semanal",biweekly:"Quinzenal",monthly:"Mensal",yearly:"Anual",interval:"Por intervalo"})[rule.frequency]} · próx. <span className="tabular-nums">{formatDateBR(rule.next_occurrence_on)}</span></small>
          </span>
          <span className="grid shrink-0 justify-items-end gap-1">
            <Money value={flowCents(rule.kind, rule.amount)} sign="always" tone={rule.kind === "income" ? "positive" : "foreground"} className="text-body" />
            {!rule.is_active && <Badge tone="neutral">Pausada</Badge>}
          </span>
          <ActionsMenu label={`Ações da recorrência ${rule.name}`} disabled={busy} className="my-0 mr-[-10px]"
            items={[{ label: rule.is_active ? "Pausar" : "Reativar", icon: rule.is_active ? Pause : Play, onSelect: () => void onToggleRecurrence(rule) }]} />
        </li>)}</ul>}
        <p className="helper-text m-0">A regra agenda a próxima data; ainda não cria lançamentos sozinha.</p>
      </section>
      <TransactionsList
        hidden={gastosView !== "lancamentos"}
        loading={!dataLoaded}
        today={todayInBrazil()}
        transactions={transactions}
        categories={categories}
        accounts={accounts}
        cards={cards}
        cardInstallments={cardInstallments}
        month={transactionsMonth}
        onMonthChange={setTransactionsMonth}
        receiptTransactionIds={receiptTransactionIds}
        busy={busy}
        limit={transactionLimit}
        onShowMore={() => onShowMore()}
        expandedId={expandedTransactionId}
        onToggleExpanded={setExpandedTransactionId}
        editingId={editingTransactionId}
        renderEditForm={(item) => <form className="transaction-edit-form grid grid-cols-2 gap-3 rounded-card border border-border-soft bg-card shadow-surface p-3 sm:p-4" onSubmit={(event) => { event.preventDefault(); void onSaveTransactionEdit(item); }}>
          <label className="col-span-2">Descrição<input value={editDescription} onChange={(event) => setEditDescription(event.target.value)} maxLength={240} required /></label>
          <label>Valor (R$)<input inputMode="decimal" className="tabular-nums" value={editAmount} onChange={(event) => setEditAmount(formatBrlInput(event.target.value))} required /></label>
          <DatePicker label="Data" value={editDate} onChange={(value) => setEditDate(value)} required />
          <label className="col-span-2 sm:col-span-1">Situação<select value={editStatus} onChange={(event) => setEditStatus(event.target.value as "paid" | "planned")}><option value="paid">Realizado</option><option value="planned">Previsto</option></select></label>
          <div className="col-span-2 flex flex-wrap gap-2">
            <Button variant="primary" type="submit" className="min-h-11 flex-1 sm:flex-none lg:min-h-10" disabled={busy}>Salvar alterações</Button>
            <Button variant="quiet" className="min-h-11 lg:min-h-9" disabled={busy} onClick={() => setEditingTransactionId(null)}>Cancelar</Button>
          </div>
        </form>}
        onNew={() => onOpenTransactionForm("expense")}
        onEdit={(item) => { setExpandedTransactionId(item.id); onBeginTransactionEdit(item); }}
        onDelete={onDeleteTransaction}
        onOpenReceipt={(id) => void onOpenReceiptFile(id)}
      />
    </>
  );
}
