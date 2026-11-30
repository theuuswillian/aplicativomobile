// Tipos de investimento do cadastro, campos por tipo, validação em português e montagem do
// payload para `investment_assets` (+ posição inicial em `investment_operations`).
//
// Compatibilidade com o schema remoto: a coluna `asset_class` aceita hoje apenas
// stock, fii, etf, bdr, fixed_income e crypto. Fundos, previdência e "outros" preferem as novas
// classes (fund, pension, other — migration 20261128120000) e, enquanto ela não for aplicada,
// são gravados como `fixed_income` (sem cotação automática nem Radar) com o tipo real em
// `metadata.investment_kind`. A interface sempre lê o tipo por `effectiveKind`.
import { isIsoDate } from "../lib/date";
import { parseDecimalInput, normalizeInvestmentQuantity } from "../lib/investment-input";

export type StorageAssetClass = "stock" | "fii" | "etf" | "bdr" | "fixed_income" | "crypto" | "fund" | "pension" | "other";
export type InvestmentKind = "fixed_income" | "fund" | "stock" | "fii" | "etf" | "bdr" | "crypto" | "pension" | "other";
export type InvestmentMode = "market" | "amount";

export type KindInfo = {
  kind: InvestmentKind;
  label: string;
  singular: string;
  hint: string;
  mode: InvestmentMode;
  /** Classe gravada quando o banco já aceita as classes novas. */
  storageClass: StorageAssetClass;
  /** Classe usada enquanto a migration das classes novas não estiver aplicada. */
  fallbackClass: StorageAssetClass;
  symbolPrefix: string;
};

export const INVESTMENT_KINDS: readonly KindInfo[] = [
  { kind: "fixed_income", label: "Renda fixa", singular: "Renda fixa", hint: "CDB, LCI, LCA, Tesouro, poupança, debêntures, CRI/CRA", mode: "amount", storageClass: "fixed_income", fallbackClass: "fixed_income", symbolPrefix: "RF" },
  { kind: "fund", label: "Fundos", singular: "Fundo", hint: "Renda fixa, multimercado, ações, cambial", mode: "amount", storageClass: "fund", fallbackClass: "fixed_income", symbolPrefix: "FD" },
  { kind: "stock", label: "Ações", singular: "Ação", hint: "Ex.: PETR4, VALE3, ITUB4", mode: "market", storageClass: "stock", fallbackClass: "stock", symbolPrefix: "" },
  { kind: "fii", label: "FIIs", singular: "FII", hint: "Fundos imobiliários. Ex.: MXRF11, HGLG11", mode: "market", storageClass: "fii", fallbackClass: "fii", symbolPrefix: "" },
  { kind: "etf", label: "ETFs", singular: "ETF", hint: "Ex.: BOVA11, IVVB11", mode: "market", storageClass: "etf", fallbackClass: "etf", symbolPrefix: "" },
  { kind: "bdr", label: "BDRs", singular: "BDR", hint: "Ex.: AAPL34, MSFT34", mode: "market", storageClass: "bdr", fallbackClass: "bdr", symbolPrefix: "" },
  { kind: "crypto", label: "Cripto", singular: "Cripto", hint: "Ex.: BTC, ETH, SOL", mode: "market", storageClass: "crypto", fallbackClass: "crypto", symbolPrefix: "" },
  { kind: "pension", label: "Previdência", singular: "Previdência", hint: "PGBL ou VGBL", mode: "amount", storageClass: "pension", fallbackClass: "fixed_income", symbolPrefix: "PV" },
  { kind: "other", label: "Outros", singular: "Outro investimento", hint: "COE, consórcio, participação, etc.", mode: "amount", storageClass: "other", fallbackClass: "fixed_income", symbolPrefix: "OT" },
];

export const KIND_BY_ID: Record<InvestmentKind, KindInfo> = Object.fromEntries(INVESTMENT_KINDS.map((info) => [info.kind, info])) as Record<InvestmentKind, KindInfo>;

export function isInvestmentKind(value: unknown): value is InvestmentKind {
  return typeof value === "string" && value in KIND_BY_ID;
}

/** Tipo exibido de um ativo: o tipo real salvo nos metadados, senão a classe do banco. */
export function effectiveKind(asset: { asset_class: string; metadata?: Record<string, unknown> | null }): InvestmentKind {
  const declared = asset.metadata?.investment_kind;
  if (isInvestmentKind(declared)) return declared;
  return isInvestmentKind(asset.asset_class) ? asset.asset_class : "other";
}

export const FIXED_INCOME_PRODUCTS = ["CDB", "LCI", "LCA", "Tesouro Direto", "Poupança", "Debênture", "CRI", "CRA", "LC"] as const;
export type FixedIncomeProductChoice = typeof FIXED_INCOME_PRODUCTS[number];
export const TREASURY_TITLES = ["Tesouro Selic", "Tesouro IPCA+", "Tesouro Prefixado"] as const;
export type TreasuryTitle = typeof TREASURY_TITLES[number];
export type Indexer = "CDI" | "IPCA" | "PREFIXADO" | "SELIC" | "POUPANCA";
export type Liquidity = "unknown" | "daily" | "at_maturity" | "grace_period";
export type YieldFrequency = "daily" | "monthly" | "semiannual" | "at_maturity";
export const FUND_TYPES = ["", "Renda fixa", "Multimercado", "Ações", "Cambial", "Imobiliário", "Previdenciário"] as const;

export type InvestmentDraft = {
  kind: InvestmentKind;
  ticker: string;
  name: string;
  currency: "BRL" | "USD";
  quantity: string;
  price: string;
  fees: string;
  date: string;
  product: FixedIncomeProductChoice;
  treasuryTitle: TreasuryTitle;
  issuer: string;
  indexer: Indexer;
  rate: string;
  maturity: string;
  liquidity: Liquidity;
  graceDays: string;
  nextYieldDate: string;
  frequency: YieldFrequency;
  amount: string;
  cnpj: string;
  fundType: string;
  cotas: string;
  planType: "PGBL" | "VGBL";
  institution: string;
  description: string;
};

export type DraftField = keyof InvestmentDraft;
export type DraftErrors = Partial<Record<DraftField, string>>;

export function emptyDraft(kind: InvestmentKind, today: string): InvestmentDraft {
  return {
    kind, ticker: "", name: "", currency: "BRL", quantity: "", price: "", fees: "", date: today,
    product: "CDB", treasuryTitle: "Tesouro Selic", issuer: "", indexer: "CDI", rate: "", maturity: "",
    liquidity: "unknown", graceDays: "", nextYieldDate: "", frequency: "daily",
    amount: "", cnpj: "", fundType: "", cotas: "", planType: "PGBL", institution: "", description: "",
  };
}

const TREASURY_INDEXER: Record<TreasuryTitle, Indexer> = { "Tesouro Selic": "SELIC", "Tesouro IPCA+": "IPCA", "Tesouro Prefixado": "PREFIXADO" };

/** Produto gravado em metadata.fixed_income.product (mantém os nomes já usados pelo app). */
export function storedProduct(draft: Pick<InvestmentDraft, "product" | "treasuryTitle">): string {
  return draft.product === "Tesouro Direto" ? draft.treasuryTitle : draft.product;
}

/** Indexador efetivo: Tesouro e poupança definem o indexador sozinhos. */
export function effectiveIndexer(draft: Pick<InvestmentDraft, "product" | "treasuryTitle" | "indexer">): Indexer {
  if (draft.product === "Tesouro Direto") return TREASURY_INDEXER[draft.treasuryTitle];
  if (draft.product === "Poupança") return "POUPANCA";
  return draft.indexer === "POUPANCA" ? "CDI" : draft.indexer;
}

export function rateLabel(indexer: Indexer): string {
  if (indexer === "CDI") return "Percentual do CDI (%)";
  if (indexer === "SELIC") return "Percentual da Selic (%)";
  if (indexer === "IPCA") return "Taxa adicional ao IPCA (% a.a.)";
  if (indexer === "PREFIXADO") return "Taxa prefixada (% a.a.)";
  return "Rendimento";
}

/** CNPJ com 14 dígitos e dígitos verificadores válidos (pontuação opcional). */
export function isValidCnpj(value: string): boolean {
  const digits = value.replace(/\D/g, "");
  if (digits.length !== 14 || /^(\d)\1{13}$/.test(digits)) return false;
  const check = (length: number) => {
    const weights = length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const sum = weights.reduce((total, weight, index) => total + Number(digits[index]) * weight, 0);
    const rest = sum % 11;
    return rest < 2 ? 0 : 11 - rest;
  };
  return check(12) === Number(digits[12]) && check(13) === Number(digits[13]);
}

export function formatCnpj(value: string): string {
  const d = value.replace(/\D/g, "").slice(0, 14);
  return d.replace(/^(\d{2})(\d)/, "$1.$2").replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3").replace(/\.(\d{3})(\d)/, ".$1/$2").replace(/(\d{4})(\d)/, "$1-$2");
}

const MAX_GROSS_CENTS = 99_999_999_999_999n; // numeric(14,2)
const MAX_UNIT_PRICE_ATOMS = 9_999_999_999n * 100_000_000n; // numeric(18,8)

function toAtoms(decimal: string, scale: number): bigint {
  const [whole = "0", fraction = ""] = decimal.split(".");
  return BigInt(whole) * 10n ** BigInt(scale) + BigInt((fraction + "0".repeat(scale)).slice(0, scale) || "0");
}

function atomsToDecimal(atoms: bigint, scale: number): string {
  const base = 10n ** BigInt(scale);
  return `${atoms / base}.${String(atoms % base).padStart(scale, "0")}`;
}

function divRound(numerator: bigint, denominator: bigint): bigint {
  return (numerator * 2n + denominator) / (2n * denominator);
}

export type AssetPayload = {
  symbol: string;
  name: string;
  asset_class: StorageAssetClass;
  fallback_class: StorageAssetClass;
  currency: "BRL" | "USD";
  metadata: Record<string, unknown>;
};

export type OpeningPayload = {
  operation_type: "opening";
  operation_date: string;
  quantity: string;
  unit_price: string;
  gross_amount: string;
  fees: string;
  net_amount: string;
};

export type DraftResult =
  | { ok: true; asset: AssetPayload; opening: OpeningPayload | null }
  | { ok: false; errors: DraftErrors };

export type ValidateOptions = {
  today: string;
  /** "create" exige valor/quantidade e gera a posição inicial; "edit" altera apenas o cadastro. */
  mode: "create" | "edit";
  /** Símbolo já gravado (edição de tipos com identificação automática). */
  currentSymbol?: string;
  /** Metadados atuais, preservados na edição. */
  currentMetadata?: Record<string, unknown>;
  /** Semente para o identificador automático (testes). */
  idSeed?: string;
  catalogName?: (ticker: string) => string | undefined;
};

function autoSymbol(prefix: string, seed?: string): string {
  const base = seed ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  return `${prefix}${base.toUpperCase().replace(/[^A-Z0-9]/g, "")}`.slice(0, 32);
}

/** Valida o rascunho e devolve os erros por campo (em português) ou o payload pronto para gravar. */
export function validateInvestmentDraft(draft: InvestmentDraft, options: ValidateOptions): DraftResult {
  const info = KIND_BY_ID[draft.kind];
  const errors: DraftErrors = {};
  const creating = options.mode === "create";
  const metadataBase: Record<string, unknown> = { ...(options.currentMetadata ?? {}), investment_kind: draft.kind };

  if (creating) {
    if (!isIsoDate(draft.date)) errors.date = draft.date ? "Data inválida." : "Informe a data.";
    else if (draft.date > options.today) errors.date = "A data não pode estar no futuro.";
  }

  let symbol = "";
  let name = draft.name.trim();
  let opening: OpeningPayload | null = null;
  const fees = draft.fees.trim() ? parseDecimalInput(draft.fees, { allowZero: true }) : "0";
  if (creating && fees === null) errors.fees = "Use um valor como 4,90.";

  if (info.mode === "market") {
    const ticker = draft.ticker.trim().toUpperCase();
    if (!ticker) errors.ticker = draft.kind === "crypto" ? "Informe o símbolo, ex.: BTC." : "Informe o código do ativo, ex.: PETR4.";
    else if (/\s/.test(ticker)) errors.ticker = "Use só o código, sem espaços (ex.: PETR4).";
    else if (!/^[A-Z0-9.]{1,32}$/.test(ticker)) errors.ticker = "Use letras, números ou ponto (até 32).";
    symbol = ticker;
    if (!name) name = options.catalogName?.(ticker) ?? ticker;
    if (creating) {
      const quantity = normalizeInvestmentQuantity(draft.quantity);
      if (!draft.quantity.trim()) errors.quantity = "Informe a quantidade.";
      else if (!quantity) errors.quantity = "Quantidade inválida. Ex.: 100 ou 0,5.";
      const price = parseDecimalInput(draft.price, { maxFractionDigits: 8, maxIntegerDigits: 10 });
      if (!draft.price.trim()) errors.price = "Informe o preço médio.";
      else if (!price) errors.price = "Preço inválido. Ex.: 32,45.";
      if (quantity && price && fees !== null) {
        const priceAtoms = toAtoms(price, 8);
        const grossCents = divRound(quantity.atoms * priceAtoms, 100_000_000_000_000n);
        const feeCents = toAtoms(fees, 2);
        if (grossCents <= 0n) errors.price = "O total da posição precisa ser maior que zero.";
        else if (grossCents + feeCents > MAX_GROSS_CENTS) errors.quantity = "O total excede o limite permitido.";
        else opening = {
          operation_type: "opening", operation_date: draft.date, quantity: quantity.normalized,
          unit_price: atomsToDecimal(priceAtoms, 8), gross_amount: atomsToDecimal(grossCents, 2),
          fees: atomsToDecimal(feeCents, 2), net_amount: atomsToDecimal(grossCents + feeCents, 2),
        };
      }
    }
  } else {
    symbol = options.currentSymbol ?? "";
    const enteredId = draft.kind === "fixed_income" ? draft.ticker.trim().toUpperCase() : "";
    if (enteredId) {
      if (!/^[A-Z0-9.]{1,32}$/.test(enteredId)) errors.ticker = "Use letras, números ou ponto, sem espaços.";
      else symbol = enteredId;
    }
    if (!symbol) symbol = autoSymbol(info.symbolPrefix, options.idSeed);

    if (draft.kind === "fixed_income") {
      const product = storedProduct(draft);
      const indexer = effectiveIndexer(draft);
      const treasury = draft.product === "Tesouro Direto";
      const savings = draft.product === "Poupança";
      const issuer = treasury ? "Tesouro Nacional" : draft.issuer.trim();
      if (!treasury && !issuer) errors.issuer = savings ? "Informe o banco da poupança." : "Informe o emissor (banco ou empresa).";
      else if (issuer.length > 100) errors.issuer = "Use até 100 caracteres.";
      let rate: string | null = null;
      if (!savings) {
        rate = parseDecimalInput(draft.rate, { maxFractionDigits: 4, maxIntegerDigits: 4 });
        if (!draft.rate.trim()) errors.rate = "Informe a taxa contratada.";
        else if (!rate || Number(rate) > 1000) errors.rate = "Taxa inválida. Ex.: 110 ou 6,5.";
      }
      const previousStart = String((options.currentMetadata?.fixed_income as Record<string, unknown> | undefined)?.start_date ?? "");
      const start = creating || isIsoDate(draft.date) ? draft.date : previousStart;
      if (!creating && isIsoDate(draft.date) && draft.date > options.today) errors.date = "A data não pode estar no futuro.";
      if (draft.maturity && (!isIsoDate(draft.maturity) || (isIsoDate(start) && draft.maturity <= start))) errors.maturity = "O vencimento precisa ser depois da aplicação.";
      if (draft.nextYieldDate && (!isIsoDate(draft.nextYieldDate) || draft.nextYieldDate < start || (draft.maturity && draft.nextYieldDate > draft.maturity))) errors.nextYieldDate = "Use uma data entre a aplicação e o vencimento.";
      const graceDays = draft.liquidity === "grace_period" ? Number(draft.graceDays) : null;
      if (draft.liquidity === "grace_period" && (!Number.isInteger(graceDays) || (graceDays ?? 0) < 1 || (graceDays ?? 0) > 36500)) errors.graceDays = "Informe a carência em dias.";
      if (!name) name = `${product}${issuer && !treasury ? " " + issuer : ""}`.trim();
      metadataBase.fixed_income = {
        product, issuer, indexer, annual_rate_percent: rate, start_date: start,
        maturity_date: draft.maturity || null, next_yield_date: draft.nextYieldDate || null,
        yield_frequency: draft.frequency, liquidity: draft.liquidity, grace_period_days: graceDays,
      };
    } else if (draft.kind === "fund") {
      if (!name) errors.name = "Informe o nome do fundo.";
      if (draft.cnpj.trim() && !isValidCnpj(draft.cnpj)) errors.cnpj = "CNPJ inválido. Confira os 14 dígitos.";
      metadataBase.fund = { cnpj: draft.cnpj.replace(/\D/g, "") || null, fund_type: draft.fundType || null };
    } else if (draft.kind === "pension") {
      if (!name) errors.name = "Informe o nome do plano.";
      metadataBase.pension = { plan_type: draft.planType, institution: draft.institution.trim() || null };
    } else {
      if (!name) errors.name = "Dê um nome ao investimento.";
      if (draft.description.trim().length > 200) errors.description = "Use até 200 caracteres.";
      metadataBase.other = { description: draft.description.trim() || null };
    }

    if (creating) {
      const amount = parseDecimalInput(draft.amount);
      if (!draft.amount.trim()) errors.amount = "Informe o valor aplicado.";
      else if (!amount) errors.amount = "Valor inválido. Ex.: 1.234,56.";
      let quantityAtoms = 100_000_000n;
      if (draft.kind === "fund" && draft.cotas.trim()) {
        const cotas = normalizeInvestmentQuantity(draft.cotas);
        if (!cotas) errors.cotas = "Quantidade de cotas inválida.";
        else quantityAtoms = cotas.atoms;
      }
      if (amount && fees !== null && !errors.cotas) {
        const grossCents = toAtoms(amount, 2);
        const feeCents = toAtoms(fees, 2);
        const priceAtoms = divRound(grossCents * 100_000_000_000_000n, quantityAtoms);
        if (grossCents + feeCents > MAX_GROSS_CENTS) errors.amount = "O valor excede o limite permitido.";
        else if (priceAtoms <= 0n || priceAtoms > MAX_UNIT_PRICE_ATOMS) errors.cotas = "Confira as cotas: o valor por cota ficou fora do limite.";
        else opening = {
          operation_type: "opening", operation_date: draft.date, quantity: atomsToDecimal(quantityAtoms, 8),
          unit_price: atomsToDecimal(priceAtoms, 8), gross_amount: atomsToDecimal(grossCents, 2),
          fees: atomsToDecimal(feeCents, 2), net_amount: atomsToDecimal(grossCents + feeCents, 2),
        };
      }
    }
  }

  if (name.length > 120) errors.name = "Use até 120 caracteres.";
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    asset: { symbol, name, asset_class: info.storageClass, fallback_class: info.fallbackClass, currency: info.mode === "amount" ? "BRL" : draft.currency, metadata: metadataBase },
    opening: creating ? opening : null,
  };
}

/** Reconstrói o rascunho a partir de um ativo salvo (edição). */
export function draftFromAsset(asset: { symbol: string; name: string; asset_class: string; currency: "BRL" | "USD"; metadata?: Record<string, unknown> | null }, today: string): InvestmentDraft {
  const kind = effectiveKind(asset);
  const draft = emptyDraft(kind, today);
  draft.name = asset.name;
  draft.currency = asset.currency;
  const metadata = asset.metadata ?? {};
  if (KIND_BY_ID[kind].mode === "market") draft.ticker = asset.symbol;
  if (kind === "fixed_income") {
    const fi = (metadata.fixed_income ?? {}) as Record<string, unknown>;
    const product = String(fi.product ?? "CDB");
    if ((TREASURY_TITLES as readonly string[]).includes(product)) { draft.product = "Tesouro Direto"; draft.treasuryTitle = product as TreasuryTitle; }
    else if ((FIXED_INCOME_PRODUCTS as readonly string[]).includes(product)) draft.product = product as FixedIncomeProductChoice;
    draft.issuer = String(fi.issuer ?? "");
    const indexer = String(fi.indexer ?? "CDI");
    draft.indexer = (["CDI", "IPCA", "PREFIXADO", "SELIC", "POUPANCA"].includes(indexer) ? indexer : "CDI") as Indexer;
    draft.rate = fi.annual_rate_percent == null ? "" : String(fi.annual_rate_percent).replace(".", ",");
    draft.maturity = String(fi.maturity_date ?? "");
    draft.nextYieldDate = String(fi.next_yield_date ?? "");
    const frequency = String(fi.yield_frequency ?? "daily");
    draft.frequency = (["daily", "monthly", "semiannual", "at_maturity"].includes(frequency) ? frequency : "daily") as YieldFrequency;
    const liquidity = String(fi.liquidity ?? "unknown");
    draft.liquidity = (["unknown", "daily", "at_maturity", "grace_period"].includes(liquidity) ? liquidity : "unknown") as Liquidity;
    draft.graceDays = fi.grace_period_days == null ? "" : String(fi.grace_period_days);
    draft.date = String(fi.start_date ?? today);
  } else if (kind === "fund") {
    const fund = (metadata.fund ?? {}) as Record<string, unknown>;
    draft.cnpj = fund.cnpj ? formatCnpj(String(fund.cnpj)) : "";
    draft.fundType = String(fund.fund_type ?? "");
  } else if (kind === "pension") {
    const pension = (metadata.pension ?? {}) as Record<string, unknown>;
    draft.planType = pension.plan_type === "VGBL" ? "VGBL" : "PGBL";
    draft.institution = String(pension.institution ?? "");
  } else if (kind === "other") {
    draft.description = String(((metadata.other ?? {}) as Record<string, unknown>).description ?? "");
  }
  return draft;
}

/** Erro do Postgres de violação de CHECK na classe do ativo (migration das classes novas ausente). */
export function isAssetClassCheckViolation(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return error.code === "23514" && /asset_class/i.test(error.message ?? "asset_class");
}
