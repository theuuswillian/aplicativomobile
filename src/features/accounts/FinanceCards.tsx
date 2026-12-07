import type { ReactNode } from "react";
import { Banknote, Landmark, Pencil, Trash2, TrendingUp, Wallet } from "lucide-react";
import type { AccountRow, CardRow } from "../../types/app";
import type { BankCatalogEntry } from "../../data/bank-catalog";
import { ActionsMenu, Badge, Money, ProgressBar } from "../../components/ui";
import { cn } from "../../lib/utils";


/** Superfície premium compartilhada por contas e cartões (brilho no topo, sombra em camadas, leve elevação no hover). */
const SURFACE = "relative isolate grid min-w-0 overflow-hidden rounded-card border border-(--finance-card-border) [box-shadow:var(--finance-card-shadow)] transition-[border-color,box-shadow,transform] duration-200 before:absolute before:inset-x-0 before:top-0 before:-z-10 before:h-px before:[background:var(--finance-sheen)] before:opacity-80 before:content-[''] hover:border-primary/40 hover:[box-shadow:var(--finance-card-shadow-hover)] motion-safe:hover:-translate-y-0.5";
const ICON_TILE = "grid shrink-0 place-items-center overflow-hidden border border-(--finance-icon-border) [background:var(--finance-icon-bg)] [box-shadow:var(--finance-icon-shadow)]";

const ACCOUNT_TYPE_LABEL: Record<string, string> = { savings: "Poupança", cash: "Dinheiro", investment: "Investimentos", checking: "Conta corrente" };

type AccountCardProps = {
  account: AccountRow;
  bank: BankCatalogEntry | null | undefined;
  balance: number;
  balancesHidden: boolean;
  busy: boolean;
  onEdit: () => void;
  onDelete: () => void;
};

/** Cartão de uma conta: logo do banco (ou ícone do tipo), selo do tipo, nome, instituição e saldo atual. */
export function AccountCard({ account, bank, balance, balancesHidden, busy, onEdit, onDelete }: AccountCardProps) {
  const TypeIcon = account.account_type === "cash" ? Banknote : account.account_type === "investment" ? TrendingUp : account.account_type === "savings" ? Wallet : Landmark;
  return <article className={cn(SURFACE, "finance-account-card content-start gap-3.5 p-4 [background:var(--finance-account-bg)] sm:p-5")} data-account-type={account.account_type}>
    <div className="flex items-center justify-between gap-3">
      <span className={cn(ICON_TILE, "size-12 rounded-card sm:size-[54px]")} aria-hidden="true">
        {bank?.logoPath ? <img className="block size-full object-contain p-2" src={bank.logoPath} alt="" /> : <TypeIcon size={22} strokeWidth={1.8} className="text-primary" />}
      </span>
      <span className="flex min-w-0 items-center gap-1">
        <span className={cn("inline-flex min-h-7 items-center rounded-pill border px-2.5 py-1 text-[11px] font-semibold tracking-[.015em]",
          account.is_primary ? "border-primary/40 bg-primary-soft text-primary" : "border-border bg-elevated/75 text-muted-foreground")}>
          {account.is_primary ? "Principal" : ACCOUNT_TYPE_LABEL[account.account_type] ?? "Outra conta"}
        </span>
        <ActionsMenu label={`Ações da conta ${account.name}`} disabled={busy} className="my-0 mr-[-10px]"
          items={[{ label: "Editar", icon: Pencil, onSelect: onEdit }, { label: "Excluir", icon: Trash2, destructive: true, onSelect: onDelete }]} />
      </span>
    </div>
    <div className="grid min-w-0 gap-1">
      <strong className="truncate text-[17px] font-bold tracking-[-.02em] text-foreground">{account.name}</strong>
      <small className="truncate text-caption text-muted-foreground">{bank?.name || account.institution_name || "Instituição não informada"}</small>
    </div>
    <div className="@container grid gap-1 border-t border-border pt-3">
      <span className="text-caption font-medium text-muted-foreground">Saldo atual</span>
      <Money className="text-[clamp(22px,11cqi,30px)] leading-tight text-foreground" variant="figure" value={balance} masked={balancesHidden} />
    </div>
  </article>;
}

const BRAND_SLUG: Record<string, string> = { "Visa": "visa", "Mastercard": "mastercard", "Elo": "elo", "American Express": "amex", "Hipercard": "hipercard", "Diners Club": "dinersclub", "Discover": "discover", "JCB": "jcb", "UnionPay": "unionpay" };
const BRAND_WORD_CLASS: Record<string, string> = {
  visa: "text-brand-visa text-[19px] font-black italic tracking-[-.075em]",
  mastercard: "text-foreground",
  elo: "text-brand-elo text-[17px] tracking-[-.06em]",
  amex: "text-brand-amex text-sm tracking-[-.02em]",
  hipercard: "text-brand-hipercard",
  dinersclub: "text-brand-dinersclub text-caption tracking-[.04em]",
  discover: "text-brand-discover",
  jcb: "text-brand-jcb",
  unionpay: "text-brand-unionpay text-caption",
  generic: "text-muted-foreground text-[10px] tracking-[.08em]",
};

/** Marca da bandeira desenhada em texto (sem baixar imagens de terceiros). */
export function CardBrandMark({ brand }: { brand: string | null }) {
  const slug = BRAND_SLUG[brand ?? ""] ?? "generic";
  const word = brand === "American Express" ? "AMEX" : brand === "Diners Club" ? "DINERS" : brand === "Sem bandeira" ? "PRIVATE LABEL" : brand || "CRÉDITO";
  return <span className={cn("finance-card-brand-mark inline-flex min-h-[34px] min-w-0 items-center justify-end gap-[7px] text-[13px] leading-none font-extrabold tracking-[-.045em] whitespace-nowrap", `is-${slug}`, slug === "mastercard" && "gap-[5px]")} aria-label={`Bandeira ${brand || "Crédito"}`}>
    {slug === "mastercard" && <span className="inline-flex h-[19px] w-[29px] items-center" aria-hidden="true"><i className="block size-[17px] rounded-full bg-brand-mastercard-red" /><i className="-ml-1.5 block size-[17px] rounded-full bg-brand-mastercard-orange mix-blend-screen" /></span>}
    <span className={cn("inline-block", BRAND_WORD_CLASS[slug])}>{word}</span>
  </span>;
}

type InvoiceStatus = "paid" | "partial" | "open" | "overdue";

const INVOICE_STATUS_LABEL: Record<InvoiceStatus, string> = {
  paid: "Fatura paga",
  partial: "Pagamento parcial",
  open: "Em aberto",
  overdue: "Vencida",
};

const INVOICE_STATUS_TONE: Record<InvoiceStatus, "positive" | "warning" | "neutral" | "negative"> = {
  paid: "positive",
  partial: "warning",
  open: "neutral",
  overdue: "negative",
};

/** Gradiente do cartão visual por bandeira (o desenho vive em app.css). */
function visualCardClass(brand: string | null): string {
  const slug = BRAND_SLUG[brand ?? ""] ?? "generic";
  return `finance-visual-card finance-visual-card--${slug}`;
}

type CreditCardTileProps = {
  card: CardRow;
  issuerLogo: { src: string; alt: string } | null;
  used: number;
  balancesHidden: boolean;
  busy: boolean;
  invoiceClosingLabel: string;
  invoiceRemaining: number;
  invoiceTotal: number;
  invoicePaid: number;
  invoiceStatus: InvoiceStatus;
  invoiceDueLabel: string;
  canPayInvoice: boolean;
  invoiceFormOpen: boolean;
  onPayInvoice: () => void;
  invoiceForm: ReactNode;
  onEdit: () => void;
  onDelete: () => void;
};

/** Cartão de crédito com cara de cartão de crédito (16:9): chip, bandeira, número mascarado e fatura em aberto no próprio cartão; abaixo, limite e o detalhe da fatura com pagamento inline. */
export function CreditCardTile({ card, issuerLogo, used, balancesHidden, busy, invoiceClosingLabel, invoiceRemaining, invoiceTotal, invoicePaid, invoiceStatus, invoiceDueLabel, canPayInvoice, invoiceFormOpen, onPayInvoice, invoiceForm, onEdit, onDelete }: CreditCardTileProps) {
  const total = Number(card.credit_limit);
  const available = Math.max(0, total - used);
  const ratio = total > 0 ? used / total : 0;
  return <article className={cn(SURFACE, "finance-credit-card content-start gap-1 p-4 [background:var(--finance-card-bg)] sm:p-5")}>
    <div className={cn(visualCardClass(card.brand), "relative aspect-[16/9] w-full overflow-hidden rounded-2xl p-4 shadow-lg")}>
      <div className="flex items-start justify-between gap-3">
        <span className="finance-visual-chip" aria-hidden="true" />
        <CardBrandMark brand={card.brand} />
      </div>
      <p className="mt-4 font-mono text-lg tracking-[0.18em]">•••• •••• •••• {card.last_four}</p>
      <div className="absolute right-4 bottom-4 left-4 flex items-end justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] tracking-wide uppercase opacity-80">Fatura em aberto</p>
          <p className="text-xl leading-tight font-bold tabular-nums"><Money value={invoiceRemaining} tone="inherit" masked={balancesHidden} /></p>
          <p className="text-[11px] opacity-80">vence {invoiceDueLabel} · fecha dia {card.closing_day}</p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-[10px] tracking-wide uppercase opacity-80">Limite</p>
          <p className="text-sm font-semibold tabular-nums"><Money value={used} variant="inline" tone="inherit" masked={balancesHidden} /> / <Money value={total} variant="inline" tone="inherit" masked={balancesHidden} /></p>
        </div>
      </div>
    </div>
    <div className="mt-2 flex items-center justify-between gap-3">
      <span className="grid min-w-0">
        <strong className="truncate text-body font-semibold text-foreground">{card.name}</strong>
        <small className="finance-card-institution truncate text-caption text-muted-foreground">{card.institution_name} · final <span className="font-mono tracking-[.02em]">{card.last_four}</span></small>
      </span>
      <span className="flex min-w-0 items-center justify-end gap-1">
        <span className={cn(ICON_TILE, "size-10 rounded-control")} aria-label={`Emissor: ${card.institution_name}`}>
          {issuerLogo ? <img className="block size-full object-contain p-[3px]" src={issuerLogo.src} alt={issuerLogo.alt} />
            : <span className="text-[13px] font-bold text-foreground">{card.institution_name.slice(0, 2).toUpperCase()}</span>}
        </span>
        <ActionsMenu label={`Ações do cartão ${card.name}`} disabled={busy} className="my-0 mr-[-10px]"
          items={[{ label: "Editar", icon: Pencil, onSelect: onEdit }, { label: "Excluir", icon: Trash2, destructive: true, onSelect: onDelete }]} />
      </span>
    </div>
    <div className="@container mt-3 grid gap-0.5">
      <span className="text-caption font-medium text-muted-foreground">Limite disponível</span>
      <Money className="text-[clamp(22px,10cqi,28px)] leading-tight text-foreground" variant="figure" value={available} masked={balancesHidden} />
    </div>
    <ProgressBar className="finance-limit-track mt-2" value={total > 0 ? Math.min(100, ratio * 100) : 0} label={`Limite usado do cartão ${card.name}`} tone={ratio >= 0.9 ? "negative" : ratio >= 0.7 ? "warning" : "accent"} />
    <div className="mt-1 flex justify-between gap-2 text-caption text-muted-foreground tabular-nums">
      <span>Usado <Money value={used} variant="inline" masked={balancesHidden} /></span><span>Total <Money value={total} variant="inline" masked={balancesHidden} /></span>
    </div>
    <small className="mt-0.5 text-caption text-muted-foreground">Fecha dia {card.closing_day} · Vence dia {card.due_day}</small>
    <div className="finance-card-invoice mt-3.5 grid min-w-0 gap-3 rounded-[18px] border border-(--finance-card-border) p-3.5 [background:var(--finance-invoice-bg)]">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <span className="min-w-0 text-caption leading-[1.45] text-muted-foreground">Fatura · fechamento {invoiceClosingLabel}</span>
        <Badge tone={INVOICE_STATUS_TONE[invoiceStatus]}>{INVOICE_STATUS_LABEL[invoiceStatus]}</Badge>
      </div>
      <dl className="m-0 grid grid-cols-3 gap-2 text-center">
        <div className="grid gap-0.5">
          <dt className="text-[11px] font-medium text-muted-foreground">Total</dt>
          <dd className="m-0 text-body font-semibold text-foreground tabular-nums"><Money value={invoiceTotal} masked={balancesHidden} /></dd>
        </div>
        <div className="grid gap-0.5">
          <dt className="text-[11px] font-medium text-muted-foreground">Já pago</dt>
          <dd className="m-0 text-body font-semibold text-foreground tabular-nums"><Money value={invoicePaid} masked={balancesHidden} /></dd>
        </div>
        <div className="grid gap-0.5">
          <dt className="text-[11px] font-medium text-muted-foreground">Restante</dt>
          <dd className="m-0 text-body font-semibold text-foreground tabular-nums"><Money value={invoiceRemaining} masked={balancesHidden} /></dd>
        </div>
      </dl>
      <p className="m-0 text-caption text-muted-foreground">Vencimento {invoiceDueLabel} · o restante é o valor em aberto da fatura.</p>
      <button className="finance-pay-invoice-button inline-flex min-h-12 w-full cursor-pointer items-center justify-center rounded-control border border-primary-foreground/10 bg-primary px-4 text-sm font-semibold tracking-[.01em] text-primary-foreground shadow-[inset_0_1px_0_rgb(255_255_255/14%),0_5px_14px_rgb(0_0_0/12%)] transition-[filter,transform] duration-150 hover:not-disabled:brightness-110 motion-safe:hover:not-disabled:-translate-y-px disabled:cursor-not-allowed disabled:opacity-50"
        type="button" disabled={busy || invoiceRemaining <= 0 || !canPayInvoice} aria-expanded={invoiceFormOpen} onClick={onPayInvoice}>Pagar fatura</button>
      {invoiceFormOpen && invoiceForm}
    </div>
  </article>;
}
