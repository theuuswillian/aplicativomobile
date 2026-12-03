import { useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowLeft, Bitcoin, Building2, CandlestickChart, CheckCircle2, Globe, Landmark, Layers, PiggyBank, Shapes, Umbrella, type LucideIcon } from "lucide-react";
import { INVESTMENT_CATALOG } from "../../data/investment-catalog";
import { formatBrlInput } from "../../lib/money";
import { Button, DatePicker, Disclosure } from "../../components/ui";
import { cn } from "@/lib/utils";
import { normalizeInvestmentQuantity, parseDecimalInput } from "../../lib/investment-input";
import {
  FIXED_INCOME_PRODUCTS, FUND_TYPES, INVESTMENT_KINDS, KIND_BY_ID, TREASURY_TITLES, effectiveIndexer, emptyDraft, formatCnpj, rateLabel,
  validateInvestmentDraft, type AssetPayload, type DraftErrors, type DraftField, type InvestmentDraft, type InvestmentKind, type OpeningPayload,
} from "../../domain/investment-types";

const KIND_ICONS: Record<InvestmentKind, LucideIcon> = {
  fixed_income: Landmark, fund: Layers, stock: CandlestickChart, fii: Building2, etf: PiggyBank, bdr: Globe, crypto: Bitcoin, pension: Umbrella, other: Shapes,
};

export type InvestmentSubmit = { asset: AssetPayload; opening: OpeningPayload | null; draft: InvestmentDraft };

type InvestmentFormProps = {
  mode: "create" | "edit";
  /** Tipo já escolhido (atalho "Novo título" ou edição); sem ele, abre no seletor de tipos. */
  initialKind?: InvestmentKind | null;
  /** Rascunho inicial na edição. */
  initialDraft?: InvestmentDraft;
  currentSymbol?: string;
  currentMetadata?: Record<string, unknown>;
  today: string;
  busy: boolean;
  /** Grava; devolve a mensagem de erro (em português) ou null quando deu certo. */
  onSubmit: (payload: InvestmentSubmit) => Promise<string | null>;
  onClose: () => void;
};

const GRID = "grid grid-cols-1 gap-3 min-[480px]:grid-cols-2";
const ACTIONS = "flex flex-wrap gap-2";
const KIND_ICON = "grid shrink-0 place-items-center rounded-control bg-primary-soft text-primary-on-soft";
const FIELD_ERROR = "text-caption font-medium text-negative-on-soft";

const catalogName = (ticker: string) => INVESTMENT_CATALOG[ticker]?.name;

function Field({ id, label, error, hint, children, wide }: { id: string; label: string; error?: string; hint?: string; children: ReactNode; wide?: boolean }) {
  return <div className={cn("grid min-w-0 content-start gap-1.5", wide && "col-span-full", error && "[&_input]:border-negative [&_select]:border-negative")}>
    <label htmlFor={id} className="text-[13px] font-medium text-muted-foreground">{label}</label>
    {children}
    {error ? <span className={FIELD_ERROR} id={`${id}-error`} role="alert">{error}</span> : hint ? <span className="text-caption text-subtle" id={`${id}-hint`}>{hint}</span> : null}
  </div>;
}

/** Cadastro (ou edição) de um investimento: escolha do tipo, campos adaptados e validação em português. */
export function InvestmentForm({ mode, initialKind = null, initialDraft, currentSymbol, currentMetadata, today, busy, onSubmit, onClose }: InvestmentFormProps) {
  const uid = useId();
  const [kind, setKind] = useState<InvestmentKind | null>(initialDraft?.kind ?? initialKind);
  const [draft, setDraft] = useState<InvestmentDraft>(() => initialDraft ?? emptyDraft(initialKind ?? "stock", today));
  const [errors, setErrors] = useState<DraftErrors>({});
  const [attempted, setAttempted] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [success, setSuccess] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const info = kind ? KIND_BY_ID[kind] : null;
  const creating = mode === "create";

  const validate = (next: InvestmentDraft) => validateInvestmentDraft(next, { today, mode, currentSymbol, currentMetadata, catalogName });
  const patch = (changes: Partial<InvestmentDraft>) => {
    const next = { ...draft, ...changes };
    setDraft(next);
    if (attempted) { const result = validate(next); setErrors(result.ok ? {} : result.errors); }
  };
  const set = <K extends DraftField>(field: K, value: InvestmentDraft[K]) => patch({ [field]: value } as Partial<InvestmentDraft>);
  const id = (field: DraftField) => `${uid}-${field}`;
  const describedBy = (field: DraftField) => errors[field] ? `${id(field)}-error` : undefined;
  const inputProps = (field: DraftField) => ({ id: id(field), "aria-invalid": errors[field] ? true : undefined, "aria-describedby": describedBy(field) });

  const chooseKind = (next: InvestmentKind) => {
    setKind(next);
    setDraft((current) => ({ ...emptyDraft(next, today), date: current.date || today }));
    setErrors({}); setAttempted(false); setSubmitError("");
  };

  const suggestions = useMemo(() => {
    if (!info || info.mode !== "market") return [];
    const query = draft.ticker.trim().toLocaleLowerCase("pt-BR");
    if (query.length < 2 || INVESTMENT_CATALOG[draft.ticker.trim().toUpperCase()]) return [];
    return Object.entries(INVESTMENT_CATALOG)
      .filter(([ticker, item]) => ticker.toLocaleLowerCase("pt-BR").includes(query) || item.name.toLocaleLowerCase("pt-BR").includes(query))
      .slice(0, 6);
  }, [draft.ticker, info]);

  const marketTotal = useMemo(() => {
    if (!info || info.mode !== "market") return null;
    const quantity = normalizeInvestmentQuantity(draft.quantity);
    const price = parseDecimalInput(draft.price, { maxFractionDigits: 8, maxIntegerDigits: 10 });
    const fees = draft.fees.trim() ? parseDecimalInput(draft.fees, { allowZero: true }) : "0";
    if (!quantity || !price || fees === null) return null;
    const total = Number(quantity.atoms) / 1e8 * Number(price) + Number(fees);
    return Number.isFinite(total) ? new Intl.NumberFormat("pt-BR", { style: "currency", currency: draft.currency }).format(total) : null;
  }, [draft.currency, draft.fees, draft.price, draft.quantity, info]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!kind) return;
    setAttempted(true); setSubmitError("");
    const result = validate(draft);
    if (!result.ok) {
      setErrors(result.errors);
      window.requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus());
      return;
    }
    setErrors({});
    const failure = await onSubmit({ asset: result.asset, opening: result.opening, draft });
    if (failure) { setSubmitError(failure); return; }
    if (creating) setSuccess(`${result.asset.name} foi adicionado à sua carteira.`);
    else onClose();
  }

  if (success) {
    return <div className="grid justify-items-center gap-2 py-4 text-center" role="status">
      <span className="grid size-14 place-items-center rounded-full bg-primary-soft text-primary-on-soft" aria-hidden="true"><CheckCircle2 size={28} strokeWidth={1.75} /></span>
      <strong className="text-foreground">Investimento adicionado</strong>
      <p className="text-[13px] text-muted-foreground">{success}</p>
      <div className={cn(ACTIONS, "mt-3 w-full")}>
        <Button variant="primary" size="lg" className="flex-[1_1_200px] lg:min-h-10" onClick={onClose}>Ver carteira</Button>
        <Button variant="quiet" className="min-h-11 lg:min-h-10" onClick={() => { setSuccess(null); setKind(null); setDraft(emptyDraft("stock", today)); setAttempted(false); }}>Adicionar outro</Button>
      </div>
    </div>;
  }

  if (!kind || !info) {
    return <div>
      <p className="mb-3 text-[13px] text-muted-foreground">Escolha o tipo de investimento. Os campos se ajustam ao que você escolher.</p>
      <div className="grid grid-cols-2 gap-2 min-[560px]:grid-cols-[repeat(auto-fill,minmax(min(100%,190px),1fr))]" role="list">
        {INVESTMENT_KINDS.map((option) => {
          const Icon = KIND_ICONS[option.kind];
          return <button key={option.kind} type="button" role="listitem" className="investment-kind-option flex cursor-pointer flex-col items-start gap-2 rounded-control border border-border bg-elevated p-3 text-left text-foreground transition-colors hover:border-primary focus-visible:border-primary min-[560px]:min-h-[60px] min-[560px]:flex-row min-[560px]:items-center min-[560px]:gap-3" data-kind={option.kind} onClick={() => chooseKind(option.kind)}>
            <span className={cn(KIND_ICON, "size-8 min-[560px]:size-9")} aria-hidden="true"><Icon size={18} strokeWidth={1.75} /></span>
            <span className="grid min-w-0"><strong className="text-[13px] font-semibold">{option.label}</strong><small className="line-clamp-2 text-caption leading-snug text-muted-foreground min-[560px]:line-clamp-none">{option.hint}</small></span>
          </button>;
        })}
      </div>
    </div>;
  }

  const Icon = KIND_ICONS[kind];
  const indexer = effectiveIndexer(draft);
  const treasury = draft.product === "Tesouro Direto";
  const savings = draft.product === "Poupança";
  const dateLabel = info.mode === "market" ? "Data da compra" : kind === "fixed_income" ? "Data da aplicação" : "Data do aporte";

  return <form ref={formRef} className="grid gap-4" noValidate onSubmit={(event) => void submit(event)} aria-label={creating ? `Adicionar ${info.singular}` : `Editar ${info.singular}`}>
    <div className="flex flex-wrap items-center gap-3">
      <span className={cn(KIND_ICON, "size-9")} aria-hidden="true"><Icon size={18} strokeWidth={1.75} /></span>
      <strong className="flex-auto text-body font-semibold text-foreground">{info.label}</strong>
      {creating && <Button variant="link" className="min-h-11" onClick={() => setKind(null)}><ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" /> Trocar tipo</Button>}
    </div>

    <div className={GRID}>
      {info.mode === "market" && <>
        <Field id={id("ticker")} label={kind === "crypto" ? "Símbolo" : "Código (ticker)"} error={errors.ticker} hint={info.hint} wide>
          <input {...inputProps("ticker")} value={draft.ticker} autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={32}
            placeholder={kind === "crypto" ? "BTC" : kind === "fii" ? "MXRF11" : kind === "etf" ? "BOVA11" : kind === "bdr" ? "AAPL34" : "PETR4"}
            onChange={(event) => {
              const value = event.target.value.toUpperCase();
              const match = INVESTMENT_CATALOG[value.trim()];
              patch(match && !draft.name.trim() ? { ticker: value, name: match.name } : { ticker: value });
            }} />
        </Field>
        {suggestions.length > 0 && <ul className="col-span-full m-0 grid list-none gap-1 p-0" aria-label="Sugestões de ativos">{suggestions.map(([ticker, item]) => <li key={ticker}><button type="button" className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-control border border-border bg-elevated px-3 text-left text-[13px] text-foreground transition-colors hover:border-ring" onClick={() => {
          const nextKind: InvestmentKind = KIND_BY_ID[item.assetClass as InvestmentKind]?.mode === "market" ? item.assetClass as InvestmentKind : kind;
          setKind(nextKind);
          patch({ kind: nextKind, ticker, name: item.name });
        }}><span className="min-w-0 truncate">{item.name}</span><small className="shrink-0 text-muted-foreground">{ticker}</small></button></li>)}</ul>}
        <Field id={id("name")} label="Nome (opcional)" error={errors.name} wide>
          <input {...inputProps("name")} value={draft.name} maxLength={120} placeholder="Preenchido pelo código quando conhecido" onChange={(event) => set("name", event.target.value)} />
        </Field>
        {creating && <>
          <Field id={id("quantity")} label={kind === "crypto" ? "Quantidade" : "Quantidade de cotas"} error={errors.quantity}>
            <input {...inputProps("quantity")} inputMode="decimal" value={draft.quantity} placeholder={kind === "crypto" ? "0,05" : "100"} onChange={(event) => set("quantity", event.target.value)} />
          </Field>
          <Field id={id("price")} label={`Preço médio (${draft.currency === "USD" ? "US$" : "R$"})`} error={errors.price}>
            <input {...inputProps("price")} inputMode="decimal" value={draft.price} placeholder="32,45" onChange={(event) => set("price", event.target.value)} />
          </Field>
        </>}
        {(kind === "stock" || kind === "etf" || kind === "crypto") && <Field id={id("currency")} label="Moeda">
          <select id={id("currency")} value={draft.currency} onChange={(event) => set("currency", event.target.value as "BRL" | "USD")}><option value="BRL">Real (BRL)</option><option value="USD">Dólar (USD)</option></select>
        </Field>}
      </>}

      {kind === "fixed_income" && <>
        <div className="col-span-full grid min-w-0 gap-1.5">
          <span className="text-[13px] font-medium text-muted-foreground" id={id("product")}>Produto</span>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-labelledby={id("product")}>
            {FIXED_INCOME_PRODUCTS.map((product) => <button key={product} type="button" role="radio" aria-checked={draft.product === product} className={cn("min-h-11 cursor-pointer rounded-pill border border-border bg-elevated px-3 text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground lg:min-h-9", draft.product === product && "border-primary bg-primary-soft text-primary-on-soft hover:text-primary-on-soft")} onClick={() => set("product", product)}>{product === "Debênture" ? "Debêntures" : product}</button>)}
          </div>
        </div>
        {treasury && <Field id={id("treasuryTitle")} label="Título do Tesouro">
          <select id={id("treasuryTitle")} value={draft.treasuryTitle} onChange={(event) => set("treasuryTitle", event.target.value as InvestmentDraft["treasuryTitle"])}>{TREASURY_TITLES.map((title) => <option key={title}>{title}</option>)}</select>
        </Field>}
        {!treasury && <Field id={id("issuer")} label={savings ? "Banco" : "Emissor"} error={errors.issuer}>
          <input {...inputProps("issuer")} value={draft.issuer} maxLength={100} placeholder={savings ? "Ex.: Caixa" : "Banco ou empresa emissora"} onChange={(event) => set("issuer", event.target.value)} />
        </Field>}
        {!treasury && !savings && <Field id={id("indexer")} label="Indexador">
          <select id={id("indexer")} value={draft.indexer} onChange={(event) => set("indexer", event.target.value as InvestmentDraft["indexer"])}><option value="CDI">CDI (pós-fixado)</option><option value="IPCA">IPCA + taxa</option><option value="PREFIXADO">Prefixado</option><option value="SELIC">Selic</option></select>
        </Field>}
        {!savings && <Field id={id("rate")} label={rateLabel(indexer)} error={errors.rate} hint={indexer === "CDI" ? "Ex.: 110 para 110% do CDI" : indexer === "SELIC" ? "Ex.: 100 para 100% da Selic" : "Ex.: 6,5"}>
          <input {...inputProps("rate")} inputMode="decimal" value={draft.rate} placeholder={indexer === "CDI" ? "110" : indexer === "SELIC" ? "100" : "6,5"} onChange={(event) => set("rate", event.target.value)} />
        </Field>}
      </>}

      {kind === "fund" && <>
        <Field id={id("name")} label="Nome do fundo" error={errors.name} wide>
          <input {...inputProps("name")} value={draft.name} maxLength={120} placeholder="Ex.: Fundo Exemplo Renda Fixa" onChange={(event) => set("name", event.target.value)} />
        </Field>
        <Field id={id("fundType")} label="Tipo de fundo (opcional)">
          <select id={id("fundType")} value={draft.fundType} onChange={(event) => set("fundType", event.target.value)}>{FUND_TYPES.map((type) => <option key={type} value={type}>{type || "Não informado"}</option>)}</select>
        </Field>
        <Field id={id("cnpj")} label="CNPJ (opcional)" error={errors.cnpj}>
          <input {...inputProps("cnpj")} inputMode="numeric" value={draft.cnpj} placeholder="00.000.000/0000-00" onChange={(event) => set("cnpj", formatCnpj(event.target.value))} />
        </Field>
      </>}

      {kind === "pension" && <>
        <Field id={id("name")} label="Nome do plano" error={errors.name} wide>
          <input {...inputProps("name")} value={draft.name} maxLength={120} placeholder="Ex.: Previdência Exemplo" onChange={(event) => set("name", event.target.value)} />
        </Field>
        <div className="grid min-w-0 content-start gap-1.5">
          <span className="text-[13px] font-medium text-muted-foreground" id={id("planType")}>Modalidade</span>
          <div className="grid grid-cols-2 gap-0.5 rounded-control border border-border bg-surface p-[3px]" role="radiogroup" aria-labelledby={id("planType")}>
            {(["PGBL", "VGBL"] as const).map((plan) => <button key={plan} type="button" role="radio" aria-checked={draft.planType === plan} className={cn("min-h-10 cursor-pointer rounded-lg border-0 bg-transparent px-4 text-[13px] font-semibold text-muted-foreground transition-colors hover:text-foreground", draft.planType === plan && "bg-elevated text-foreground")} onClick={() => set("planType", plan)}>{plan}</button>)}
          </div>
        </div>
        <Field id={id("institution")} label="Instituição (opcional)">
          <input id={id("institution")} value={draft.institution} maxLength={100} placeholder="Seguradora ou banco" onChange={(event) => set("institution", event.target.value)} />
        </Field>
      </>}

      {kind === "other" && <>
        <Field id={id("name")} label="Nome" error={errors.name} wide>
          <input {...inputProps("name")} value={draft.name} maxLength={120} placeholder="Ex.: COE, consórcio, participação" onChange={(event) => set("name", event.target.value)} />
        </Field>
        <Field id={id("description")} label="Descrição (opcional)" error={errors.description} wide>
          <input {...inputProps("description")} value={draft.description} maxLength={200} onChange={(event) => set("description", event.target.value)} />
        </Field>
      </>}

      {info.mode === "amount" && creating && <Field id={id("amount")} label="Valor aplicado (R$)" error={errors.amount}>
        <input {...inputProps("amount")} inputMode="decimal" value={draft.amount} placeholder="0,00" onChange={(event) => set("amount", formatBrlInput(event.target.value))} />
      </Field>}
      {kind === "fund" && creating && <Field id={id("cotas")} label="Cotas (opcional)" error={errors.cotas} hint="Deixe em branco se não souber">
        <input {...inputProps("cotas")} inputMode="decimal" value={draft.cotas} placeholder="Ex.: 1.250,5" onChange={(event) => set("cotas", event.target.value)} />
      </Field>}
      {(creating || kind === "fixed_income") && <Field id={id("date")} label={dateLabel} error={errors.date}>
        <DatePicker id={id("date")} describedBy={describedBy("date")} invalid={Boolean(errors.date)} max={today} value={draft.date} onChange={(value) => set("date", value)} />
      </Field>}

      {kind === "fixed_income" && <>
        <Field id={id("maturity")} label="Vencimento (se houver)" error={errors.maturity}>
          <DatePicker id={id("maturity")} describedBy={describedBy("maturity")} invalid={Boolean(errors.maturity)} min={draft.date || undefined} value={draft.maturity} onChange={(value) => set("maturity", value)} />
        </Field>
        <Field id={id("liquidity")} label="Liquidez">
          <select id={id("liquidity")} value={draft.liquidity} onChange={(event) => set("liquidity", event.target.value as InvestmentDraft["liquidity"])}><option value="unknown">Não informada</option><option value="daily">Diária</option><option value="at_maturity">Somente no vencimento</option><option value="grace_period">Após carência</option></select>
        </Field>
        {draft.liquidity === "grace_period" && <Field id={id("graceDays")} label="Carência (dias)" error={errors.graceDays}>
          <input {...inputProps("graceDays")} inputMode="numeric" value={draft.graceDays} placeholder="90" onChange={(event) => set("graceDays", event.target.value.replace(/\D/g, "").slice(0, 5))} />
        </Field>}
      </>}

      {creating && <Field id={id("fees")} label={info.mode === "market" ? "Taxas e corretagem (opcional)" : "Taxas (opcional)"} error={errors.fees}>
        <input {...inputProps("fees")} inputMode="decimal" value={draft.fees} placeholder="0,00" onChange={(event) => set("fees", formatBrlInput(event.target.value))} />
      </Field>}
    </div>

    {kind === "fixed_income" && <Disclosure variant="inline" className="border-t border-border pt-2" summary="Mais detalhes (opcional)">
      <div className={GRID}>
        <Field id={id("name")} label="Apelido do título" error={errors.name}>
          <input {...inputProps("name")} value={draft.name} maxLength={120} placeholder="Gerado pelo produto e emissor" onChange={(event) => set("name", event.target.value)} />
        </Field>
        <Field id={id("ticker")} label="Código do título" error={errors.ticker} hint="Sem espaços. Se ficar vazio, o app cria um código.">
          <input {...inputProps("ticker")} value={draft.ticker} maxLength={32} autoCapitalize="characters" onChange={(event) => set("ticker", event.target.value.toUpperCase())} />
        </Field>
        <Field id={id("nextYieldDate")} label="Próxima data de rendimento" error={errors.nextYieldDate}>
          <DatePicker id={id("nextYieldDate")} describedBy={describedBy("nextYieldDate")} invalid={Boolean(errors.nextYieldDate)} min={draft.date || undefined} max={draft.maturity || undefined} value={draft.nextYieldDate} onChange={(value) => set("nextYieldDate", value)} />
        </Field>
        <Field id={id("frequency")} label="Periodicidade do rendimento">
          <select id={id("frequency")} value={draft.frequency} onChange={(event) => set("frequency", event.target.value as InvestmentDraft["frequency"])}><option value="daily">Diário (dias úteis)</option><option value="monthly">Mensal</option><option value="semiannual">Semestral</option><option value="at_maturity">No vencimento</option></select>
        </Field>
      </div>
    </Disclosure>}

    {marketTotal && creating && <p className="rounded-control bg-elevated p-3 text-[13px] text-muted-foreground" aria-live="polite">Total da posição: <strong className="tabular-nums text-foreground">{marketTotal}</strong></p>}
    {!creating && <p className="text-caption leading-relaxed text-muted-foreground">Valores e quantidades mudam pelo histórico de operações (compra, venda ou posição inicial).</p>}
    {submitError && <p className={cn(FIELD_ERROR, "rounded-control bg-negative-soft px-3 py-2 text-[13px]")} role="alert">{submitError}</p>}
    <div className={ACTIONS}>
      <Button variant="primary" type="submit" size="lg" className="flex-[1_1_200px] lg:min-h-10" disabled={busy}>{busy ? "Salvando…" : creating ? "Adicionar investimento" : "Salvar alterações"}</Button>
      <Button variant="quiet" className="min-h-11 lg:min-h-10" onClick={onClose} disabled={busy}>Cancelar</Button>
    </div>
  </form>;
}
