import type { Dispatch, FormEvent, SetStateAction } from "react";
import { CreditCard, Landmark, Pencil, Plus, Trash2 } from "lucide-react";
import { formatDateBR, todayInBrazil } from "../../lib/date";
import { decimalToCents, formatBrlInput } from "../../lib/money";
import { BANK_CATALOG, findBank, findBankByCode, findBankByName } from "../../data/bank-catalog";
import { calculateInvoice, invoiceDueDate, type LedgerEntry } from "../../domain/finance";
import type { AccountRow, CardInvoicePaymentRow, CardRow, CategoryRow, TransactionRow } from "../../types/app";
import { TransactionsSummary } from "../transactions/TransactionsScreen";
import { AccountCard, CreditCardTile } from "../accounts/FinanceCards";
import type { GastosView } from "../../components/layout/navigation";
import { ActionsMenu, Button, DatePicker, EmptyState, FormActions, FormGrid, FormSheet, Money, SectionHeader, Skeleton } from "../../components/ui";

/** "1 conta ativa" / "3 contas ativas". */
function plural(count: number, singular: string, pluralForm: string): string {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

export type GastosAccountsPanelProps = {
  gastosView: GastosView;
  dataLoaded: boolean;
  busy: boolean;
  balancesHidden: boolean;
  accounts: readonly AccountRow[];
  cards: readonly CardRow[];
  transactions: readonly TransactionRow[];
  categories: readonly CategoryRow[];
  transactionsMonth: string | null;
  accountBalances: Record<string, number>;
  cardCommittedAmounts: Record<string, number>;
  openInvoicesTotal: number;
  cardInvoiceEntries: readonly LedgerEntry[];
  invoicePayments: readonly CardInvoicePaymentRow[];
  invoiceClosingDate: string;
  setInvoiceClosingDate: Dispatch<SetStateAction<string>>;
  invoicePaymentOpenCardId: string | null;
  setInvoicePaymentOpenCardId: Dispatch<SetStateAction<string | null>>;
  setInvoicePaymentCardId: Dispatch<SetStateAction<string>>;
  invoicePaymentAccountId: string;
  setInvoicePaymentAccountId: Dispatch<SetStateAction<string>>;
  invoicePaymentAmount: string;
  setInvoicePaymentAmount: Dispatch<SetStateAction<string>>;
  invoicePaymentDate: string;
  setInvoicePaymentDate: Dispatch<SetStateAction<string>>;
  formSheet: string | null;
  setFormSheet: Dispatch<SetStateAction<string | null>>;
  editingAccountId: string | null;
  editingCardId: string | null;
  accountName: string;
  setAccountName: Dispatch<SetStateAction<string>>;
  accountInstitutionKey: string;
  setAccountInstitutionKey: Dispatch<SetStateAction<string>>;
  accountType: string;
  setAccountType: Dispatch<SetStateAction<string>>;
  openingBalance: string;
  setOpeningBalance: Dispatch<SetStateAction<string>>;
  cardName: string;
  setCardName: Dispatch<SetStateAction<string>>;
  cardInstitution: string;
  setCardInstitution: Dispatch<SetStateAction<string>>;
  cardBrand: string;
  setCardBrand: Dispatch<SetStateAction<string>>;
  cardLastFour: string;
  setCardLastFour: Dispatch<SetStateAction<string>>;
  cardLimit: string;
  setCardLimit: Dispatch<SetStateAction<string>>;
  cardClosingDay: string;
  setCardClosingDay: Dispatch<SetStateAction<string>>;
  cardDueDay: string;
  setCardDueDay: Dispatch<SetStateAction<string>>;
  onCreateAccount: (event: FormEvent<HTMLFormElement>) => void;
  onCreateCard: (event: FormEvent<HTMLFormElement>) => void;
  onCloseAccountForm: () => void;
  onCloseCardForm: () => void;
  onBeginAccountEdit: (account: AccountRow) => void;
  onArchiveAccount: (account: AccountRow) => void;
  onBeginCardEdit: (card: CardRow) => void;
  onArchiveCard: (card: CardRow) => void;
  onRegisterInvoicePayment: (event: FormEvent<HTMLFormElement>) => void;
  onDeleteInvoicePayment: (payment: CardInvoicePaymentRow) => void;
  /** Abre o formulário de novo lançamento (ação do estado vazio do resumo); sem ele, o vazio fica sem ação. */
  onNewTransaction?: () => void;
};

/**
 * Secao "Gastos": resumo de lancamentos, totais (quanto eu tenho / devo /
 * limite livre), contas e cartoes. Extraida do App.tsx sem mudanca de
 * comportamento; tudo chega por props. O restante da secao gastos
 * (orcamentos, conexoes, importacao, recorrencias e lista de lancamentos)
 * continua no App.tsx.
 */
export function GastosAccountsPanel({
  gastosView,
  dataLoaded,
  busy,
  balancesHidden,
  accounts,
  cards,
  transactions,
  categories,
  transactionsMonth,
  accountBalances,
  cardCommittedAmounts,
  openInvoicesTotal,
  cardInvoiceEntries,
  invoicePayments,
  invoiceClosingDate,
  setInvoiceClosingDate,
  invoicePaymentOpenCardId,
  setInvoicePaymentOpenCardId,
  setInvoicePaymentCardId,
  invoicePaymentAccountId,
  setInvoicePaymentAccountId,
  invoicePaymentAmount,
  setInvoicePaymentAmount,
  invoicePaymentDate,
  setInvoicePaymentDate,
  formSheet,
  setFormSheet,
  editingAccountId,
  editingCardId,
  accountName,
  setAccountName,
  accountInstitutionKey,
  setAccountInstitutionKey,
  accountType,
  setAccountType,
  openingBalance,
  setOpeningBalance,
  cardName,
  setCardName,
  cardInstitution,
  setCardInstitution,
  cardBrand,
  setCardBrand,
  cardLastFour,
  setCardLastFour,
  cardLimit,
  setCardLimit,
  cardClosingDay,
  setCardClosingDay,
  cardDueDay,
  setCardDueDay,
  onCreateAccount,
  onCreateCard,
  onCloseAccountForm,
  onCloseCardForm,
  onBeginAccountEdit,
  onArchiveAccount,
  onBeginCardEdit,
  onArchiveCard,
  onRegisterInvoicePayment,
  onDeleteInvoicePayment,
  onNewTransaction,
}: GastosAccountsPanelProps) {
  return (
    <>
              <TransactionsSummary hidden={gastosView !== "lancamentos"} loading={!dataLoaded} accountsCount={accounts.length} cardsCount={cards.length}
                monthKey={transactionsMonth ?? ""} transactions={transactions} categories={categories} onNew={onNewTransaction} />
              
<div className="finance-totals grid grid-cols-3 gap-2" hidden={gastosView !== "contas"}>
                <div className="grid gap-0.5 rounded-card border border-border-soft bg-card px-3 py-3 text-center shadow-surface">
                  <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Quanto eu tenho</span>
                  <Money className="text-body font-bold text-foreground" variant="figure" value={accounts.reduce((sum, item) => sum + (accountBalances[item.id] ?? Number(item.opening_balance)), 0)} masked={balancesHidden} />
                </div>
                <div className="grid gap-0.5 rounded-card border border-border-soft bg-card px-3 py-3 text-center shadow-surface">
                  <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Quanto eu devo</span>
                  <Money className="text-body font-bold text-foreground" variant="figure" value={openInvoicesTotal} masked={balancesHidden} />
                </div>
                <div className="grid gap-0.5 rounded-card border border-border-soft bg-card px-3 py-3 text-center shadow-surface">
                  <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Limite livre</span>
                  <Money className="text-body font-bold text-foreground" variant="figure" value={cards.reduce((sum, item) => sum + Number(item.credit_limit), 0) - Object.values(cardCommittedAmounts).reduce((sum, value) => sum + value, 0)} masked={balancesHidden} />
                </div>
              </div>
              <section className="subpanel finance-management grid min-w-0 content-start gap-4 rounded-card border border-border-soft bg-card shadow-surface p-4 lg:p-6" hidden={gastosView !== "contas"} id="gastos-contas" aria-labelledby="my-accounts-title">
                <SectionHeader title="Minhas contas" titleId="my-accounts-title" icon={Landmark} caption={plural(accounts.length, "conta ativa", "contas ativas")}
                  action={<strong className="management-total text-body font-semibold whitespace-nowrap text-foreground tabular-nums"><Money value={accounts.reduce((sum, item) => sum + (accountBalances[item.id] ?? Number(item.opening_balance)), 0)} masked={balancesHidden} /></strong>} />
 <FormSheet open={formSheet === "account"} onOpenChange={(open) => { if (open) setFormSheet("account"); else onCloseAccountForm(); }} icon={editingAccountId ? Pencil : Plus} label={editingAccountId ? "Editar conta" : "Adicionar conta"} title={editingAccountId ? "Editar conta" : "Adicionar conta"}><FormGrid onSubmit={(event)=>void onCreateAccount(event)}>
  <label>Nome da conta<input value={accountName} onChange={(event)=>setAccountName(event.target.value)} maxLength={100} placeholder="Ex.: Conta principal" required/></label>
  <label>Banco ou instituição<select value={accountInstitutionKey} onChange={(event)=>setAccountInstitutionKey(event.target.value)}><option value="">Selecione o banco (opcional)</option>{BANK_CATALOG.map((bank)=><option key={bank.logoKey} value={bank.logoKey}>{bank.name}{bank.code?" · "+bank.code:""}</option>)}</select></label>
  {accountInstitutionKey&&(()=>{const bank=findBank(accountInstitutionKey);return bank?<div className="bank-selected col-span-full flex items-center gap-3 rounded-control bg-elevated px-3 py-2 text-[13px]"><img className="bank-logo brand-tile size-7 rounded-lg" src={bank.logoPath} alt="" aria-hidden="true"/><strong className="text-foreground">{bank.name}</strong></div>:null;})()}
  <label>Tipo<select value={accountType} onChange={(event)=>setAccountType(event.target.value)}><option value="checking">Conta corrente</option><option value="savings">Poupança</option><option value="cash">Dinheiro</option><option value="investment">Investimentos</option><option value="other">Outra</option></select></label>
  <label>Saldo inicial (R$)<input inputMode="decimal" value={openingBalance} onChange={(event)=>setOpeningBalance(formatBrlInput(event.target.value))} placeholder="0,00" required/></label>
  <FormActions><Button variant="primary" type="submit" disabled={busy}>{busy?"Salvando…":editingAccountId?"Salvar alterações":"Adicionar conta"}</Button>{editingAccountId&&<Button variant="quiet" onClick={onCloseAccountForm}>Cancelar</Button>}</FormActions>
 </FormGrid></FormSheet>
                {!dataLoaded ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-hidden="true">{[0, 1].map((key) => <Skeleton key={key} height={176} radius={14} />)}</div>
                  : accounts.length === 0 ? <EmptyState icon={Landmark} title="Nenhuma conta ainda" compact action={<Button variant="primary" icon={Plus} onClick={() => setFormSheet("account")}>Adicionar conta</Button>}>Cadastre sua primeira conta para começar.</EmptyState>
                  : <div className="finance-card-grid grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{accounts.map((account) => <AccountCard key={account.id} account={account}
                    bank={findBank(account.institution_logo_key) ?? findBankByCode(account.institution_code)} balance={accountBalances[account.id] ?? Number(account.opening_balance)}
                    balancesHidden={balancesHidden} busy={busy} onEdit={() => onBeginAccountEdit(account)} onDelete={() => void onArchiveAccount(account)} />)}</div>}
              </section>

              <section className="subpanel finance-management grid min-w-0 content-start gap-4 rounded-card border border-border-soft bg-card shadow-surface p-4 lg:p-6" hidden={gastosView !== "contas"} id="gastos-cartoes" aria-labelledby="cards-title">
                <SectionHeader title="Meus cartões" titleId="cards-title" icon={CreditCard} caption={plural(cards.length, "cartão ativo", "cartões ativos")}
                  action={<strong className="management-total text-body font-semibold whitespace-nowrap text-foreground tabular-nums"><Money value={cards.reduce((sum, item) => sum + Number(item.credit_limit), 0)} masked={balancesHidden} /> <span className="font-normal text-muted-foreground">em limites</span></strong>} />
 <FormSheet open={formSheet === "card"} onOpenChange={(open) => { if (open) setFormSheet("card"); else onCloseCardForm(); }} icon={editingCardId ? Pencil : Plus} label={editingCardId ? "Editar cartão" : "Adicionar cartão"} title={editingCardId ? "Editar cartão" : "Adicionar cartão"}><FormGrid onSubmit={(event)=>void onCreateCard(event)}>
  <label>Nome do cartão<input value={cardName} onChange={(event)=>setCardName(event.target.value)} maxLength={100} placeholder="Ex.: Cartão principal" required/></label><label>Instituição<input list="card-institution-options" value={cardInstitution} onChange={(event)=>setCardInstitution(event.target.value)} maxLength={120} placeholder="Banco ou instituição (ex.: Itaú, DM)" required/><datalist id="card-institution-options">{BANK_CATALOG.map((bank)=><option key={bank.slug} value={bank.name}/>)}<option value="DM"/></datalist></label><label>Bandeira<select value={cardBrand} onChange={(event)=>setCardBrand(event.target.value)} required><option value="">Selecione a bandeira</option><option>Visa</option><option>Mastercard</option><option>Elo</option><option>American Express</option><option>Hipercard</option><option>Diners Club</option><option>Discover</option><option>JCB</option><option>UnionPay</option><option value="Sem bandeira">Sem bandeira</option></select></label>
  <label>Últimos 4 dígitos<input inputMode="numeric" autoComplete="off" value={cardLastFour} onChange={(event)=>setCardLastFour(event.target.value.replace(/\D/g,"").slice(0,4))} pattern="[0-9]{4}" maxLength={4} required/></label>
  <label>Limite (R$)<input inputMode="decimal" value={cardLimit} onChange={(event)=>setCardLimit(formatBrlInput(event.target.value))} required/></label><label>Fechamento<input type="number" min="1" max="31" value={cardClosingDay} onChange={(event)=>setCardClosingDay(event.target.value)} required/></label><label>Vencimento<input type="number" min="1" max="31" value={cardDueDay} onChange={(event)=>setCardDueDay(event.target.value)} required/></label>
  <FormActions><Button variant="primary" type="submit" disabled={busy}>{busy?"Salvando…":editingCardId?"Salvar alterações":"Adicionar cartão"}</Button>{editingCardId&&<Button variant="quiet" onClick={onCloseCardForm}>Cancelar</Button>}</FormActions>
 </FormGrid></FormSheet>
                {!dataLoaded ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-hidden="true"><Skeleton height={300} radius={14} /></div>
                  : cards.length === 0 ? <EmptyState icon={CreditCard} title="Nenhum cartão cadastrado" compact action={<Button variant="primary" icon={Plus} onClick={() => setFormSheet("card")}>Adicionar cartão</Button>}>Cadastre um cartão para acompanhar limite e faturas.</EmptyState>
                  : <div className="finance-card-grid grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{cards.map((card) => {
                    const issuer = findBankByName(card.institution_name) ?? findBankByName(card.name);
                    const isDmIssuer = /\bdm\b|dmcard/i.test(card.institution_name) || /\bdm\b|dmcard/i.test(card.name);
                    const invoicePaymentsForCard = invoicePayments.filter((item) => item.card_id === card.id && item.invoice_closing_date === invoiceClosingDate).map((item) => ({ amountCents: Number(decimalToCents(item.amount)), date: item.payment_date, accountId: item.account_id }));
                    const cardInvoice = calculateInvoice(card.id, card.closing_day, card.due_day, cardInvoiceEntries, invoiceClosingDate, invoicePaymentsForCard, todayInBrazil());
                    return <CreditCardTile key={card.id} card={card} used={cardCommittedAmounts[card.id] ?? 0} balancesHidden={balancesHidden} busy={busy}
                      issuerLogo={isDmIssuer ? { src: "https://www.vocedm.com.br/portal/wp-content/uploads/2025/06/logo_main_white_small-1.svg", alt: "DM" } : issuer ? { src: issuer.logoPath, alt: `Logo ${issuer.name}` } : null}
                      invoiceClosingLabel={formatDateBR(invoiceClosingDate)} invoiceRemaining={cardInvoice.remainingCents / 100}
                      invoiceTotal={cardInvoice.totalCents / 100} invoicePaid={cardInvoice.paidCents / 100} invoiceStatus={cardInvoice.status}
                      invoiceDueLabel={formatDateBR(invoiceDueDate(invoiceClosingDate, card.closing_day, card.due_day))}
                      canPayInvoice={accounts.some((account) => account.account_type !== "investment")} invoiceFormOpen={invoicePaymentOpenCardId === card.id}
                      onPayInvoice={() => { setInvoicePaymentCardId(card.id); setInvoicePaymentOpenCardId((current) => current === card.id ? null : card.id); setInvoicePaymentAmount(formatBrlInput(String(cardInvoice.remainingCents / 100))); }}
                      onEdit={() => onBeginCardEdit(card)} onDelete={() => void onArchiveCard(card)}
                      invoiceForm={<form className="finance-inline-invoice-form grid min-w-0 gap-3 border-t border-border pt-3" onSubmit={(event)=>void onRegisterInvoicePayment(event)}><DatePicker label="Fechamento da fatura" value={invoiceClosingDate} onChange={(value) => { if (value) setInvoiceClosingDate(value); }} required /><label>Conta para pagamento<select value={invoicePaymentAccountId} onChange={(event)=>setInvoicePaymentAccountId(event.target.value)} required><option value="">Selecione a conta</option>{accounts.filter((account)=>account.account_type!=="investment").map((account)=><option key={account.id} value={account.id}>{account.name}</option>)}</select></label><label>Valor a pagar (R$)<input inputMode="decimal" value={invoicePaymentAmount} onChange={(event)=>setInvoicePaymentAmount(formatBrlInput(event.target.value))} placeholder="0,00" required/></label><DatePicker label="Data do pagamento" max={todayInBrazil()} value={invoicePaymentDate} onChange={(value) => setInvoicePaymentDate(value)} required /><div className="flex flex-wrap gap-2"><Button variant="primary" type="submit" className="min-h-11 flex-1 lg:min-h-10" disabled={busy||!invoicePaymentAccountId}>Confirmar pagamento</Button><Button variant="quiet" className="min-h-11 lg:min-h-9" onClick={()=>setInvoicePaymentOpenCardId(null)}>Cancelar</Button></div></form>} />;
                  })}</div>}
                <p className="helper-text m-0">Pagar a fatura baixa o valor da conta escolhida e libera o limite, sem duplicar despesas.</p>
                {invoicePayments.length > 0 && <div className="grid gap-2">
                  <h3 className="m-0 text-body font-semibold text-foreground">Pagamentos de fatura</h3>
                  <ul className="invoice-payment-list m-0 grid list-none p-0">{invoicePayments.slice(0, 8).map((payment) => {
                    const card = cards.find((item) => item.id === payment.card_id);
                    const account = accounts.find((item) => item.id === payment.account_id);
                    return <li key={payment.id} className="flex min-w-0 items-center gap-3 border-t border-border py-3 first:border-t-0">
                      <span className="grid min-w-0 flex-1 gap-0.5">
                        <strong className="truncate text-body font-medium text-foreground">{card?.name ?? "Cartão"} · fatura fechada em {formatDateBR(payment.invoice_closing_date)}</strong>
                        <small className="truncate text-caption text-muted-foreground">Pago em {formatDateBR(payment.payment_date)} pela conta {account?.name ?? "arquivada"}</small>
                      </span>
                      <Money value={payment.amount} className="shrink-0 text-body text-foreground" />
                      <ActionsMenu label={`Ações do pagamento da fatura ${card?.name ?? "do cartão"} de ${formatDateBR(payment.payment_date)}`} disabled={busy} className="my-0 mr-[-10px]"
                        items={[{ label: "Excluir pagamento", icon: Trash2, destructive: true, onSelect: () => void onDeleteInvoicePayment(payment) }]} />
                    </li>;
                  })}</ul>
                </div>}
              </section>
    </>
  );
}
