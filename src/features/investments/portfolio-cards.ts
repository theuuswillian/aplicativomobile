// Cartões por classe da carteira (variante 3): agrupamento por classe, valor atual
// ("quanto tenho hoje"), rentabilidade e distância dos alertas do Radar até o gatilho.
//
// Regras mantidas do código existente (sem mudar cálculos de negócio):
// - Valor atual do ativo = quantidade × preço de referência quando há preço positivo;
//   sem preço, usa o custo investido e marca `estimated` (mesma regra de
//   PortfolioAllocation e do total investido do App).
// - BRL e USD nunca se misturam: todos os totais são separados por moeda.
// - "Valorização" é o ganho não realizado (valor atual − custo). Resultado realizado
//   e proventos recebidos continuam separados, como já mostravam os cartões antigos.
// - "Rendimento acumulado" por título = valorização + proventos de renda recebidos
//   + resultado realizado. Amortização (devolução de principal) e eventos "other"
//   não são rendimento e ficam fora dos proventos recebidos.
// - Alertas do Radar usam gatilhos em reais; a distância só é calculada quando o
//   ativo correspondente está na carteira, tem preço de referência e é em BRL.

import { KIND_BY_ID, effectiveKind, type InvestmentKind } from "../../domain/investment-types";
import type { calculateInvestmentSummary } from "../../domain/investments";
import type { IncomeEventRow, InvestmentAssetRow, RadarAlert } from "../../types/app";

export type AssetSummary = ReturnType<typeof calculateInvestmentSummary>;

/** Distância considerada "próxima" do gatilho (em % do valor do gatilho). */
export const NEAR_TRIGGER_PERCENT = 5;

export type AssetPosition = {
  asset: InvestmentAssetRow;
  summary: AssetSummary;
  /** Proventos de renda com status "received" do ativo, em reais (ou USD, conforme a moeda). Amortização (devolução de principal) e eventos "other" não entram aqui. */
  dividends: number;
  /** Valor atual: quantidade × preço de referência, ou custo quando não há preço. */
  currentValue: number;
  /** Custo investido (costBasisCents / 100). */
  cost: number;
  /** Valorização não realizada: valor atual − custo. */
  gain: number;
  /** Valorização em % do custo; null quando o custo é zero. */
  gainPercent: number | null;
  /** Rendimento acumulado: valorização + proventos de renda recebidos + resultado realizado. Sem preço de referência, a valorização é zero e ele soma só recebidos e realizado. */
  accruedYield: number;
  /** Rendimento acumulado em % do custo; null quando o custo é zero. */
  accruedYieldPercent: number | null;
  /** Sem preço de referência: o valor atual é o custo, não uma cotação. */
  estimated: boolean;
};

export type ClassCurrencyTotals = {
  currency: "BRL" | "USD";
  assetCount: number;
  currentValue: number;
  cost: number;
  gain: number;
  gainPercent: number | null;
  /** Resultado realizado com vendas (realizedProfitCents / 100). */
  realized: number;
  /** Proventos de renda recebidos da classe (amortização e "other" fora). */
  dividends: number;
  /** Algum ativo da classe sem preço de referência. */
  estimated: boolean;
};

export type ClassCardData = {
  kind: InvestmentKind;
  label: string;
  positions: AssetPosition[];
  /** Totais por moeda presente na classe (BRL antes de USD). */
  totals: ClassCurrencyTotals[];
};

export type PortfolioTotals = ClassCurrencyTotals;

/** "+10,5%" / "−3,25%" (sem casas extras quando o valor é inteiro). */
export function formatGainPercent(value: number): string {
  return `${value.toLocaleString("pt-BR", { signDisplay: "exceptZero", maximumFractionDigits: 2 })}%`;
}

/** Arredonda um valor monetário em centavos (evita poeira de ponto flutuante na tela). */
export function roundCents(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

function toNumber(value: string | number | null | undefined): number {
  const parsed = typeof value === "number" ? value : Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Valor atual de um ativo e se ele é estimado (sem preço de referência). */
export function assetCurrentValue(asset: InvestmentAssetRow, summary: AssetSummary): { value: number; estimated: boolean } {
  const currentPrice = asset.current_price == null ? null : Number(asset.current_price);
  if (summary.quantity > 0 && currentPrice != null && Number.isFinite(currentPrice) && currentPrice > 0) {
    return { value: roundCents(currentPrice * summary.quantity), estimated: false };
  }
  return { value: roundCents(summary.costBasisCents / 100), estimated: summary.quantity > 0 && (currentPrice == null || !(currentPrice > 0)) };
}

/** Tipos de evento de provento que são rendimento (cupom, juros, dividendo, JCP, distribuição). Amortização é devolução de principal e "other" não é rendimento. */
export const INCOME_EVENT_TYPES: ReadonlySet<IncomeEventRow["event_type"]> = new Set(["coupon", "interest", "dividend", "jcp", "distribution"]);

/**
 * Proventos de renda recebidos de um ativo, em reais (ou USD, conforme a moeda):
 * soma `received_amount` dos eventos com status "received" e tipo de rendimento.
 * Amortização e "other" ficam de fora — não são rendimento.
 */
export function receivedIncome(events: readonly IncomeEventRow[], assetId: string): number {
  return roundCents(
    events
      .filter((event) => event.asset_id === assetId && event.status === "received" && INCOME_EVENT_TYPES.has(event.event_type))
      .reduce((total, event) => total + toNumber(event.received_amount), 0),
  );
}

/** Posição de um ativo com valor atual, custo, valorização e proventos recebidos. */
export function buildAssetPosition(
  asset: InvestmentAssetRow,
  summary: AssetSummary,
  incomeEvents: readonly IncomeEventRow[],
): AssetPosition {
  const dividends = receivedIncome(incomeEvents, asset.id);
  const { value: currentValue, estimated } = assetCurrentValue(asset, summary);
  const cost = roundCents(summary.costBasisCents / 100);
  const gain = roundCents(currentValue - cost);
  const realized = roundCents(summary.realizedProfitCents / 100);
  const accruedYield = roundCents(gain + dividends + realized);
  return {
    asset,
    summary,
    dividends: roundCents(dividends),
    currentValue,
    cost,
    gain,
    gainPercent: cost > 0 ? (gain / cost) * 100 : null,
    accruedYield,
    accruedYieldPercent: cost > 0 ? (accruedYield / cost) * 100 : null,
    estimated,
  };
}

function sumTotals(currency: "BRL" | "USD", positions: readonly AssetPosition[]): ClassCurrencyTotals {
  const currentValue = roundCents(positions.reduce((total, item) => total + item.currentValue, 0));
  const cost = roundCents(positions.reduce((total, item) => total + item.cost, 0));
  const gain = roundCents(currentValue - cost);
  return {
    currency,
    assetCount: positions.length,
    currentValue,
    cost,
    gain,
    gainPercent: cost > 0 ? (gain / cost) * 100 : null,
    realized: roundCents(positions.reduce((total, item) => total + item.summary.realizedProfitCents / 100, 0)),
    dividends: roundCents(positions.reduce((total, item) => total + item.dividends, 0)),
    estimated: positions.some((item) => item.estimated),
  };
}

/**
 * Agrupa os ativos por classe (tipo efetivo, que entende o formato legado de
 * fundos/previdência/outros gravados como renda fixa), com totais por moeda.
 * Ordena por valor atual em BRL, depois USD, depois nome da classe.
 */
export function groupAssetsByClass(
  assets: readonly InvestmentAssetRow[],
  investmentSummary: (assetId: string) => AssetSummary,
  incomeEvents: readonly IncomeEventRow[],
): ClassCardData[] {
  const byKind = new Map<InvestmentKind, AssetPosition[]>();
  for (const asset of assets) {
    const kind = effectiveKind(asset);
    const positions = byKind.get(kind) ?? [];
    positions.push(buildAssetPosition(asset, investmentSummary(asset.id), incomeEvents));
    byKind.set(kind, positions);
  }
  return [...byKind.entries()]
    .map(([kind, positions]) => {
      const sorted = [...positions].sort((a, b) => b.currentValue - a.currentValue || a.asset.symbol.localeCompare(b.asset.symbol, "pt-BR"));
      const totals = (["BRL", "USD"] as const)
        .map((currency) => sumTotals(currency, sorted.filter((item) => item.asset.currency === currency)))
        .filter((item) => item.assetCount > 0);
      return { kind, label: KIND_BY_ID[kind]?.label ?? kind, positions: sorted, totals };
    })
    .sort((a, b) => {
      const aBrl = a.totals.find((item) => item.currency === "BRL")?.currentValue ?? 0;
      const bBrl = b.totals.find((item) => item.currency === "BRL")?.currentValue ?? 0;
      const aUsd = a.totals.find((item) => item.currency === "USD")?.currentValue ?? 0;
      const bUsd = b.totals.find((item) => item.currency === "USD")?.currentValue ?? 0;
      return bBrl - aBrl || bUsd - aUsd || a.label.localeCompare(b.label, "pt-BR");
    });
}

/** Totais da carteira por moeda, somando todas as classes. */
export function summarizePortfolio(groups: readonly ClassCardData[]): PortfolioTotals[] {
  const all = groups.flatMap((group) => group.positions);
  return (["BRL", "USD"] as const)
    .map((currency) => sumTotals(currency, all.filter((item) => item.asset.currency === currency)))
    .filter((item) => item.assetCount > 0);
}

export type AlertDistance = {
  /** Quanto falta (positivo) ou quanto já passou do gatilho (positivo), em reais. */
  value: number;
  /** |distância| em % do valor do gatilho. */
  percent: number;
  state: "triggered" | "near" | "far";
  direction: "above" | "below";
};

export type AlertPriceStatus = {
  /** Ativo da carteira correspondente ao símbolo do alerta (null quando não há). */
  asset: InvestmentAssetRow | null;
  /** Preço de referência atual do ativo, em reais/unidade (null sem preço). */
  currentPrice: number | null;
  priceAsOf: string | null;
  priceSource: InvestmentAssetRow["price_source"] | null;
  distance: AlertDistance | null;
  /** Por que não há distância: sem ativo, sem preço, gatilho de queda diária, moeda estrangeira ou gatilho inválido. */
  noDistanceReason: "no-asset" | "no-price" | "daily-drop" | "foreign-currency" | "invalid-threshold" | null;
};

/**
 * Preço atual e distância até o gatilho de um alerta do Radar, usando o preço de
 * referência do ativo correspondente na carteira. "Queda diária" não tem distância:
 * depende da variação do dia, e o app não tem o fechamento anterior.
 */
export function alertPriceStatus(alert: RadarAlert, assets: readonly InvestmentAssetRow[]): AlertPriceStatus {
  const symbol = alert.symbol.trim().toUpperCase();
  const asset = assets.find((item) => item.symbol.toUpperCase() === symbol && effectiveKind(item) === alert.asset_class)
    ?? assets.find((item) => item.symbol.toUpperCase() === symbol)
    ?? null;
  if (!asset) {
    return { asset: null, currentPrice: null, priceAsOf: null, priceSource: null, distance: null, noDistanceReason: "no-asset" };
  }
  const rawPrice = asset.current_price == null ? null : Number(asset.current_price);
  const currentPrice = rawPrice != null && Number.isFinite(rawPrice) && rawPrice > 0 ? rawPrice : null;
  const base = { asset, currentPrice, priceAsOf: asset.price_as_of ?? null, priceSource: asset.price_source ?? null };
  if (alert.condition_type === "daily_drop") return { ...base, distance: null, noDistanceReason: "daily-drop" };
  if (currentPrice === null) return { ...base, distance: null, noDistanceReason: "no-price" };
  if (asset.currency !== "BRL") return { ...base, distance: null, noDistanceReason: "foreign-currency" };
  if (!Number.isFinite(alert.threshold) || alert.threshold <= 0) return { ...base, distance: null, noDistanceReason: "invalid-threshold" };
  const difference = alert.condition_type === "above" ? currentPrice - alert.threshold : alert.threshold - currentPrice;
  const percent = Math.abs(difference) / alert.threshold * 100;
  return {
    ...base,
    distance: {
      value: roundCents(Math.abs(difference)),
      percent,
      state: difference >= 0 ? "triggered" : percent <= NEAR_TRIGGER_PERCENT ? "near" : "far",
      direction: alert.condition_type,
    },
    noDistanceReason: null,
  };
}
