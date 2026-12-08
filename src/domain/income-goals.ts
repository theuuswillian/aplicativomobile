import { divideRounded, quantityToAtoms } from "../lib/money";
import { projectCompletionMonth } from "../lib/progress";

export type IncomeAssetClass = "stock" | "fii" | "fixed_income" | "etf" | "bdr" | "crypto" | "fund" | "pension" | "other";
export interface IncomeAsset {
  id: string;
  asset_class: IncomeAssetClass;
  currency: "BRL" | "USD";
  metadata?: Record<string, unknown> | null;
}
export interface IncomeOperation {
  asset_id: string;
  operation_type: "opening" | "buy" | "sell";
  operation_date: string;
  quantity: string | number;
  unit_price: string | number;
  gross_amount: string | number;
  fees: string | number;
}
export interface IncomeEvent {
  asset_id: string;
  event_type: "dividend" | "jcp" | "distribution" | "coupon" | "interest" | "amortization" | "other";
  reference_date: string;
  payment_date: string | null;
  received_amount: string | number;
  status: "announced" | "planned" | "received" | "cancelled";
}
export interface PassiveIncomeSnapshot {
  proventsReceived12mCents: number;
  proventsMonthlyAverageCents: number;
  allIncomeReceived12mCents: number;
  fixedIncomeEstimatedMonthlyCents: number;
  projectedMonthlyCents: number;
  unsupportedFixedIncomeCount: number;
  foreignIncomeEventCount: number;
  /**
   * Crescimento mensal estimado da renda (centavos/mês), pela tendência dos
   * proventos recebidos nos últimos 12 meses. Zero quando não há crescimento.
   * Serve só para prever quando cada meta será conquistada, se o ritmo continuar.
   */
  proventsMonthlyTrendCents: number;
}
function cents(value: string | number): bigint {
  const raw = String(value);
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(raw);
  if (!match) return 0n;
  return BigInt(match[1]) * 100n + BigInt((match[2] ?? "").padEnd(2, "0"));
}
function inLast12Months(date: string, today: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today) return false;
  const end = new Date(today + "T12:00:00");
  end.setFullYear(end.getFullYear() - 1);
  const start = end.toISOString().slice(0, 10);
  return date >= start && date <= today;
}
function investmentCostBasisCents(assetId: string, operations: readonly IncomeOperation[]): number {
  const ordered = operations.filter((item) => item.asset_id === assetId).slice().sort((a, b) =>
    a.operation_date.localeCompare(b.operation_date) || ({ opening: 0, buy: 1, sell: 2 }[a.operation_type] - { opening: 0, buy: 1, sell: 2 }[b.operation_type]));
  let quantity = 0;
  let cost = 0;
  for (const item of ordered) {
    const amount = Number(item.quantity);
    if (!Number.isFinite(amount) || amount <= 0) continue;
    if (item.operation_type === "opening") {
      quantity += amount;
      cost += Number(cents(item.gross_amount)) + Number(cents(item.fees));
    } else if (item.operation_type === "buy") {
      quantity += amount;
      cost += Number(cents(item.gross_amount)) + Number(cents(item.fees));
    } else if (item.operation_type === "sell" && amount <= quantity && quantity > 0) {
      const removed = divideRounded(BigInt(cost) * quantityToAtoms(amount), quantityToAtoms(quantity));
      cost -= removed;
      quantity -= amount;
    }
  }
  return Math.max(0, Math.round(cost));
}
/** "2026-11" → índice linear de mês, para ordenar os baldes da série mensal. */
function monthIndex(yyyyMm: string): number {
  const [year, month] = yyyyMm.split("-").map(Number);
  return year * 12 + (month - 1);
}

/**
 * Inclinação (centavos/mês) da reta de mínimos quadrados sobre a série mensal.
 * Proventos são irregulares, então a reta resume o ritmo; valores negativos
 * viram zero no snapshot (sem crescimento estimado).
 */
function leastSquaresSlopePerMonth(values: readonly number[]): number {
  const n = values.length;
  if (n < 2) return 0;
  let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;
  values.forEach((value, x) => {
    sumX += x;
    sumY += value;
    sumXY += x * value;
    sumX2 += x * x;
  });
  const denominator = n * sumX2 - sumX * sumX;
  if (denominator <= 0) return 0;
  return (n * sumXY - sumX * sumY) / denominator;
}

export function calculatePassiveIncomeSnapshot(input: {
  assets: readonly IncomeAsset[];
  operations: readonly IncomeOperation[];
  events: readonly IncomeEvent[];
  today: string;
}): PassiveIncomeSnapshot {
  const assets = new Map(input.assets.map((asset) => [asset.id, asset]));
  let proventsReceived12mCents = 0n;
  let allIncomeReceived12mCents = 0n;
  let foreignIncomeEventCount = 0;
  // Série mensal de proventos (12 baldes, do mês mais antigo ao mês atual).
  const monthlyProventsCents = Array.from({ length: 12 }, () => 0);
  const firstBucketIndex = monthIndex(input.today.slice(0, 7)) - 11;
  for (const event of input.events) {
    if (event.status !== "received" || !inLast12Months(event.payment_date ?? event.reference_date, input.today)) continue;
    const asset = assets.get(event.asset_id);
    if (!asset) continue;
    if (asset.currency !== "BRL") {
      foreignIncomeEventCount += 1;
      continue;
    }
    const amount = cents(event.received_amount);
    allIncomeReceived12mCents += amount;
    if ((asset.asset_class === "stock" || asset.asset_class === "fii") &&
        ["dividend", "jcp", "distribution"].includes(event.event_type)) {
      proventsReceived12mCents += amount;
      const bucket = monthIndex((event.payment_date ?? event.reference_date).slice(0, 7)) - firstBucketIndex;
      // Os poucos dias do mês parcial anterior ao primeiro balde caem nele.
      monthlyProventsCents[Math.min(11, Math.max(0, bucket))] += Number(amount);
    }
  }
  let fixedIncomeEstimatedMonthlyCents = 0;
  let unsupportedFixedIncomeCount = 0;
  for (const asset of input.assets) {
    if (asset.asset_class !== "fixed_income" || asset.currency !== "BRL") continue;
    // Linhas antigas de fundos/previdência/outros gravadas como fixed_income (tipo real nos metadados)
    // não são títulos de renda fixa: ficam fora da estimativa. As novas já têm a própria classe.
    const declaredKind = asset.metadata?.investment_kind;
    if (typeof declaredKind === "string" && declaredKind !== "fixed_income") continue;
    const config = asset.metadata?.fixed_income;
    if (!config || typeof config !== "object" || Array.isArray(config)) {
      unsupportedFixedIncomeCount += 1;
      continue;
    }
    const details = config as Record<string, unknown>;
    if (details.indexer !== "PREFIXADO") {
      unsupportedFixedIncomeCount += 1;
      continue;
    }
    const annualRate = Number(String(details.annual_rate_percent ?? "").replace(",", "."));
    const maturity = typeof details.maturity_date === "string" ? details.maturity_date : "";
    const start = typeof details.start_date === "string" ? details.start_date : "";
    if (!Number.isFinite(annualRate) || annualRate <= 0 || annualRate > 1000 ||
        !/^\d{4}-\d{2}-\d{2}$/.test(maturity) || maturity < input.today ||
        !/^\d{4}-\d{2}-\d{2}$/.test(start) || start > input.today) {
      unsupportedFixedIncomeCount += 1;
      continue;
    }
    const principalCents = investmentCostBasisCents(asset.id, input.operations);
    if (principalCents <= 0) continue;
    const monthlyRate = Math.pow(1 + annualRate / 100, 1 / 12) - 1;
    fixedIncomeEstimatedMonthlyCents += Math.round(principalCents * monthlyRate);
  }
  const provents = Number(proventsReceived12mCents);
  const average = Math.round(provents / 12);
  return {
    proventsReceived12mCents: provents,
    proventsMonthlyAverageCents: average,
    allIncomeReceived12mCents: Number(allIncomeReceived12mCents),
    fixedIncomeEstimatedMonthlyCents,
    projectedMonthlyCents: average + fixedIncomeEstimatedMonthlyCents,
    unsupportedFixedIncomeCount,
    foreignIncomeEventCount,
    proventsMonthlyTrendCents: Math.max(0, Math.round(leastSquaresSlopePerMonth(monthlyProventsCents))),
  };
}

export interface IncomeGoalAllocation {
  goalId: string;
  targetMonthlyCents: number;
  /** Quanto da renda mensal estimada esta meta recebe, depois das anteriores. */
  allocatedCents: number;
  remainingCents: number;
  reached: boolean;
}

/**
 * Distribui a renda mensal estimada entre as metas, na ordem exibida (cascata):
 * cada meta recebe o que sobrou das anteriores, até o seu valor mensal. Assim o
 * mesmo valor de renda nunca aparece como se pagasse duas metas ao mesmo tempo.
 */
export function allocateMonthlyIncome(
  goals: readonly { id: string; targetMonthlyCents: number }[],
  projectedMonthlyCents: number,
): IncomeGoalAllocation[] {
  let remainingIncome = Math.max(0, Math.round(projectedMonthlyCents));
  return goals.map((goal) => {
    const target = Math.max(0, Math.round(goal.targetMonthlyCents));
    const allocated = Math.min(target, remainingIncome);
    remainingIncome -= allocated;
    return {
      goalId: goal.id,
      targetMonthlyCents: target,
      allocatedCents: allocated,
      remainingCents: target - allocated,
      reached: target > 0 && allocated >= target,
    };
  });
}

/**
 * Mês previsto ("AAAA-MM") para cada meta ser conquistada, na ordem da cascata.
 * O crescimento mensal da renda primeiro cobre o que falta nas metas anteriores,
 * então a previsão de uma meta soma o que falta em todas até ela. Devolve null
 * para metas já conquistadas ou quando não há crescimento estimado da renda.
 */
export function forecastIncomeGoalCompletion(
  allocations: readonly IncomeGoalAllocation[],
  trendMonthlyCents: number,
  todayIso: string,
): (string | null)[] {
  if (!(trendMonthlyCents > 0)) return allocations.map(() => null);
  let cumulativeRemaining = 0;
  return allocations.map((allocation) => {
    cumulativeRemaining += allocation.remainingCents;
    if (allocation.reached || cumulativeRemaining <= 0) return null;
    return projectCompletionMonth(0, cumulativeRemaining, trendMonthlyCents, todayIso);
  });
}

export type IncomeGoalSortMode = "closest" | "forecast" | "smallest" | "largest" | "registered";

export interface SortableIncomeGoal {
  id: string;
  targetMonthlyCents: number;
  sortOrder: number;
}

/**
 * Ordena as metas de rendimento. "closest": menor valor restante primeiro (as
 * conquistadas abrem a lista). "forecast": previsão mais próxima, pela renda
 * total estimada — na exibição, a cascata pode adiar a previsão das últimas
 * metas. "smallest"/"largest": pelo valor mensal. "registered": ordem cadastrada.
 */
export function sortIncomeGoals<T extends SortableIncomeGoal>(
  goals: readonly T[],
  mode: IncomeGoalSortMode,
  projectedMonthlyCents: number,
  trendMonthlyCents: number,
  todayIso: string,
): T[] {
  const remainingOf = (goal: T) => Math.max(0, goal.targetMonthlyCents - projectedMonthlyCents);
  const forecastOf = (goal: T) => projectedMonthlyCents >= goal.targetMonthlyCents
    ? "reached"
    : projectCompletionMonth(projectedMonthlyCents, goal.targetMonthlyCents, trendMonthlyCents, todayIso);
  const byRemaining = (a: T, b: T) => remainingOf(a) - remainingOf(b)
    || a.targetMonthlyCents - b.targetMonthlyCents
    || a.sortOrder - b.sortOrder;
  const comparators: Record<IncomeGoalSortMode, (a: T, b: T) => number> = {
    closest: byRemaining,
    forecast: (a, b) => {
      const fa = forecastOf(a), fb = forecastOf(b);
      if (fa === "reached" && fb !== "reached") return -1;
      if (fb === "reached" && fa !== "reached") return 1;
      if (fa === null && fb !== null) return 1;
      if (fb === null && fa !== null) return -1;
      if (fa !== null && fb !== null && fa !== "reached" && fb !== "reached" && fa !== fb) return fa.localeCompare(fb);
      return byRemaining(a, b);
    },
    smallest: (a, b) => a.targetMonthlyCents - b.targetMonthlyCents || a.sortOrder - b.sortOrder,
    largest: (a, b) => b.targetMonthlyCents - a.targetMonthlyCents || a.sortOrder - b.sortOrder,
    registered: (a, b) => a.sortOrder - b.sortOrder,
  };
  return [...goals].sort(comparators[mode]);
}
