import { divideRounded, quantityToAtoms } from "../lib/money";
import { projectCompletionMonth } from "../lib/progress";

export type IncomeAssetClass = "stock" | "fii" | "fixed_income" | "etf" | "bdr" | "crypto" | "fund" | "pension" | "other";
export interface IncomeAsset {
  id: string;
  asset_class: IncomeAssetClass;
  currency: "BRL" | "USD";
  symbol?: string;
  name?: string;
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
  /** Valor anunciado/previsto (para eventos ainda não recebidos). */
  announced_amount?: string | number;
  status: "announced" | "planned" | "received" | "cancelled";
}
export interface IncomeGoalInput {
  id: string;
  name: string;
  /** Saldo atual da caixinha, decimal em reais ("2500.00"). */
  current_amount: string | number;
  /**
   * Taxa anual estimada da caixinha, em % ao ano ("10.5"). Coluna
   * `yield_assumption` da tabela goals; null quando não informada.
   */
  yield_assumption?: string | number | null;
}

/** Projeção mensal de um ativo, com a base usada — mostrada na tela. */
export type AssetProjectionBasis = "last" | "expected" | "average12m" | "fixed_income" | "none";
export interface AssetMonthlyProjection {
  assetId: string;
  symbol: string;
  name: string;
  assetClass: IncomeAssetClass;
  quantity: number;
  monthlyCents: number;
  /** Centavos por cota no mês (null quando não faz sentido, ex. renda fixa). */
  monthlyPerShareCents: number | null;
  basis: AssetProjectionBasis;
  /** Último provento recebido (centavos), quando a base é "last". */
  lastAmountCents: number | null;
}

export interface UpcomingPayment {
  date: string;
  assetId: string;
  symbol: string;
  amountCents: number;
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
  /** Soma por ativo da projeção mensal (último provento, dividendo esperado ou média). */
  proventsProjectedMonthlyCents: number;
  /** Renda mensal estimada das caixinhas com taxa de rendimento informada. */
  savingsMonthlyCents: number;
  /** Projeção por ativo, só para classes com renda mensal projetável. */
  perAsset: AssetMonthlyProjection[];
  /** Projeção por caixinha com saldo e taxa informada. */
  savings: { goalId: string; name: string; principalCents: number; annualRatePercent: number | null; monthlyCents: number }[];
  /** Total anunciado/previsto para os próximos 30 dias. */
  upcomingCents30d: number;
  upcomingCount: number;
  nextPayment: UpcomingPayment | null;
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

/** Quantidade atual de um ativo (cotas), a partir das operações. */
function investmentQuantity(assetId: string, operations: readonly IncomeOperation[]): number {
  let quantity = 0;
  for (const item of operations.filter((entry) => entry.asset_id === assetId)) {
    const amount = Number(item.quantity);
    if (!Number.isFinite(amount) || amount <= 0) continue;
    if (item.operation_type === "opening" || item.operation_type === "buy") quantity += amount;
    else if (item.operation_type === "sell" && amount <= quantity) quantity -= amount;
  }
  return Math.max(0, Math.round(quantity * 1e8) / 1e8);
}

/** Taxa anual em % ("10,5" ou 10.5) → número, ou null quando inválida. */
function parseAnnualRatePercent(value: unknown): number | null {
  const rate = Number(String(value ?? "").replace(",", "."));
  return Number.isFinite(rate) && rate > 0 && rate <= 1000 ? rate : null;
}

/** Taxa mensal equivalente (fração) de uma taxa anual em %. */
function monthlyRateFromAnnual(annualPercent: number): number {
  return Math.pow(1 + annualPercent / 100, 1 / 12) - 1;
}

/**
 * Dividendo mensal esperado por cota, guardado em `metadata.expected_monthly_dividend_per_share`
 * (decimal em reais por cota, até 8 casas). Devolve átomos (1e-8 de real) ou null.
 */
function expectedDividendPerShareAtoms(asset: IncomeAsset): bigint | null {
  const raw = asset.metadata?.expected_monthly_dividend_per_share;
  if (typeof raw !== "string" && typeof raw !== "number") return null;
  const match = /^(\d+)(?:\.(\d{1,8}))?$/.exec(String(raw).trim());
  if (!match) return null;
  const atoms = BigInt(match[1]) * 100_000_000n + BigInt((match[2] ?? "").padEnd(8, "0"));
  return atoms > 0n ? atoms : null;
}

/** Centavos por mês de um dividendo por cota (átomos) vezes a quantidade de cotas. */
function monthlyCentsFromPerShare(perShareAtoms: bigint, quantity: number): number {
  // perShare (1e-8 BRL) × qty (1e-8 cotas) × 100 centavos/BRL ÷ 1e16.
  return divideRounded(perShareAtoms * quantityToAtoms(quantity) * 100n, 10n ** 16n);
}

/** Data ISO N dias antes de `today` (AAAA-MM-DD). */
function daysBeforeIso(today: string, days: number): string {
  const date = new Date(`${today}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

/** Data ISO N dias depois de `today` (AAAA-MM-DD). */
function daysAfterIso(today: string, days: number): string {
  const date = new Date(`${today}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function calculatePassiveIncomeSnapshot(input: {
  assets: readonly IncomeAsset[];
  operations: readonly IncomeOperation[];
  events: readonly IncomeEvent[];
  today: string;
  /** Caixinhas (metas de economia) para a projeção de rendimento. */
  goals?: readonly IncomeGoalInput[];
}): PassiveIncomeSnapshot {
  const assets = new Map(input.assets.map((asset) => [asset.id, asset]));
  let proventsReceived12mCents = 0n;
  let allIncomeReceived12mCents = 0n;
  let foreignIncomeEventCount = 0;
  // Série mensal de proventos (12 baldes, do mês mais antigo ao mês atual).
  const monthlyProventsCents = Array.from({ length: 12 }, () => 0);
  const firstBucketIndex = monthIndex(input.today.slice(0, 7)) - 11;
  // Totais de proventos por ativo nos últimos 12 meses, e o último recebido.
  const provents12mByAsset = new Map<string, bigint>();
  const lastReceivedByAsset = new Map<string, { date: string; amountCents: number }>();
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
      provents12mByAsset.set(event.asset_id, (provents12mByAsset.get(event.asset_id) ?? 0n) + amount);
      const date = event.payment_date ?? event.reference_date;
      const previous = lastReceivedByAsset.get(event.asset_id);
      if (!previous || date >= previous.date) lastReceivedByAsset.set(event.asset_id, { date, amountCents: Number(amount) });
      const bucket = monthIndex((event.payment_date ?? event.reference_date).slice(0, 7)) - firstBucketIndex;
      // Os poucos dias do mês parcial anterior ao primeiro balde caem nele.
      monthlyProventsCents[Math.min(11, Math.max(0, bucket))] += Number(amount);
    }
  }
  // Próximos recebimentos: anunciados/previstos com pagamento nos próximos 30 dias.
  const upcomingEnd = daysAfterIso(input.today, 30);
  let upcomingCents30d = 0;
  let upcomingCount = 0;
  let nextPayment: UpcomingPayment | null = null;
  for (const event of input.events) {
    if (!["announced", "planned"].includes(event.status) || !event.payment_date) continue;
    if (event.payment_date < input.today || event.payment_date > upcomingEnd) continue;
    const asset = assets.get(event.asset_id);
    if (!asset || asset.currency !== "BRL") continue;
    const amountCents = Number(cents(event.announced_amount ?? event.received_amount));
    if (amountCents <= 0) continue;
    upcomingCents30d += amountCents;
    upcomingCount += 1;
    if (!nextPayment || event.payment_date < nextPayment.date) {
      nextPayment = { date: event.payment_date, assetId: event.asset_id, symbol: asset.symbol ?? asset.id, amountCents };
    }
  }
  let fixedIncomeEstimatedMonthlyCents = 0;
  const fixedIncomeMonthlyByAsset = new Map<string, number>();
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
    const monthly = Math.round(principalCents * monthlyRate);
    fixedIncomeMonthlyByAsset.set(asset.id, monthly);
    fixedIncomeEstimatedMonthlyCents += monthly;
  }
  // Projeção mensal por ativo. FII paga todo mês: o último provento recebido
  // (até 90 dias) é a melhor estimativa; sem ele, vale o dividendo esperado por
  // cota informado; sem nenhum dos dois, a média dos últimos 12 meses. Ações
  // pagam de forma irregular, então a média de 12 meses vem primeiro.
  const recentThreshold = daysBeforeIso(input.today, 90);
  const perAsset: AssetMonthlyProjection[] = [];
  let proventsProjectedMonthlyCents = 0;
  for (const asset of input.assets) {
    if (asset.currency !== "BRL") continue;
    if (asset.asset_class === "fixed_income") {
      const monthly = fixedIncomeMonthlyByAsset.get(asset.id);
      if (monthly === undefined) continue;
      perAsset.push({
        assetId: asset.id, symbol: asset.symbol ?? asset.id, name: asset.name ?? asset.symbol ?? asset.id,
        assetClass: asset.asset_class, quantity: investmentQuantity(asset.id, input.operations),
        monthlyCents: monthly, monthlyPerShareCents: null, basis: "fixed_income", lastAmountCents: null,
      });
      continue;
    }
    if (asset.asset_class !== "stock" && asset.asset_class !== "fii" &&
        asset.asset_class !== "etf" && asset.asset_class !== "bdr") continue;
    const quantity = investmentQuantity(asset.id, input.operations);
    const total12m = Number(provents12mByAsset.get(asset.id) ?? 0n);
    const average12m = Math.round(total12m / 12);
    const expectedAtoms = expectedDividendPerShareAtoms(asset);
    const last = lastReceivedByAsset.get(asset.id);
    const lastRecent = last && last.date >= recentThreshold ? last : null;
    // Sem quantidade registrada, o último provento e a média ainda projetam:
    // só o dividendo esperado por cota precisa da quantidade de cotas.
    if (quantity <= 0) {
      if (asset.asset_class === "fii" && lastRecent) {
        proventsProjectedMonthlyCents += lastRecent.amountCents;
        perAsset.push({
          assetId: asset.id, symbol: asset.symbol ?? asset.id, name: asset.name ?? asset.symbol ?? asset.id,
          assetClass: asset.asset_class, quantity: 0, monthlyCents: lastRecent.amountCents,
          monthlyPerShareCents: null, basis: "last", lastAmountCents: lastRecent.amountCents,
        });
      } else if (average12m > 0) {
        proventsProjectedMonthlyCents += average12m;
        perAsset.push({
          assetId: asset.id, symbol: asset.symbol ?? asset.id, name: asset.name ?? asset.symbol ?? asset.id,
          assetClass: asset.asset_class, quantity: 0, monthlyCents: average12m,
          monthlyPerShareCents: null, basis: "average12m", lastAmountCents: lastRecent ? lastRecent.amountCents : null,
        });
      }
      continue;
    }
    let monthlyCents = 0;
    let basis: AssetProjectionBasis = "none";
    let monthlyPerShareCents: number | null = null;
    if (asset.asset_class === "fii" && lastRecent) {
      monthlyCents = lastRecent.amountCents;
      basis = "last";
      monthlyPerShareCents = Math.round(monthlyCents / quantity);
    } else if (asset.asset_class === "fii" && expectedAtoms !== null) {
      monthlyCents = monthlyCentsFromPerShare(expectedAtoms, quantity);
      basis = "expected";
      monthlyPerShareCents = divideRounded(expectedAtoms, 1_000_000n);
    } else if (average12m > 0) {
      monthlyCents = average12m;
      basis = "average12m";
      monthlyPerShareCents = Math.round(monthlyCents / quantity);
    } else if (expectedAtoms !== null) {
      monthlyCents = monthlyCentsFromPerShare(expectedAtoms, quantity);
      basis = "expected";
      monthlyPerShareCents = divideRounded(expectedAtoms, 1_000_000n);
    }
    proventsProjectedMonthlyCents += monthlyCents;
    perAsset.push({
      assetId: asset.id, symbol: asset.symbol ?? asset.id, name: asset.name ?? asset.symbol ?? asset.id,
      assetClass: asset.asset_class, quantity, monthlyCents, monthlyPerShareCents, basis,
      lastAmountCents: lastRecent ? lastRecent.amountCents : null,
    });
  }
  // Caixinhas: saldo atual × taxa mensal equivalente à taxa anual informada.
  const savings: PassiveIncomeSnapshot["savings"] = [];
  let savingsMonthlyCents = 0;
  for (const goal of input.goals ?? []) {
    const principalCents = Number(cents(goal.current_amount));
    if (principalCents <= 0) continue;
    const annualRatePercent = parseAnnualRatePercent(goal.yield_assumption);
    const monthlyCents = annualRatePercent === null ? 0 : Math.round(principalCents * monthlyRateFromAnnual(annualRatePercent));
    savingsMonthlyCents += monthlyCents;
    savings.push({ goalId: goal.id, name: goal.name, principalCents, annualRatePercent, monthlyCents });
  }
  const provents = Number(proventsReceived12mCents);
  const average = Math.round(provents / 12);
  return {
    proventsReceived12mCents: provents,
    proventsMonthlyAverageCents: average,
    allIncomeReceived12mCents: Number(allIncomeReceived12mCents),
    fixedIncomeEstimatedMonthlyCents,
    projectedMonthlyCents: proventsProjectedMonthlyCents + fixedIncomeEstimatedMonthlyCents + savingsMonthlyCents,
    unsupportedFixedIncomeCount,
    foreignIncomeEventCount,
    proventsMonthlyTrendCents: Math.max(0, Math.round(leastSquaresSlopePerMonth(monthlyProventsCents))),
    proventsProjectedMonthlyCents,
    savingsMonthlyCents,
    perAsset,
    savings,
    upcomingCents30d,
    upcomingCount,
    nextPayment,
  };
}

/** Compromisso mensal que a renda passiva pode pagar (fatura, recorrência, categoria). */
export interface IncomeCommitment {
  id: string;
  label: string;
  /** Detalhe curto, ex. "vence dia 17" ou "média mensal". */
  detail?: string;
  amountCents: number;
}

export interface IncomeCoverage {
  /** % da despesa média mensal coberta pela renda projetada; null sem despesa média. */
  coveragePercent: number | null;
  covered: { id: string; label: string; detail?: string; amountCents: number; allocatedCents: number }[];
  /** Próximo compromisso ainda não coberto, com quanto falta. */
  next: { id: string; label: string; detail?: string; amountCents: number; remainingCents: number } | null;
  remainingIncomeCents: number;
  uncoveredCommitmentsCents: number;
}

/**
 * Cascata de cobertura: a renda mensal projetada paga os compromissos na ordem
 * informada (fatura, recorrências, categorias) e nunca é contada duas vezes.
 * O mesmo valor não aparece como se pagasse dois compromissos ao mesmo tempo.
 */
export function calculateIncomeCoverage(input: {
  projectedMonthlyCents: number;
  averageMonthlyExpenseCents: number;
  commitments: readonly IncomeCommitment[];
}): IncomeCoverage {
  const projected = Math.max(0, Math.round(input.projectedMonthlyCents));
  const average = Math.max(0, Math.round(input.averageMonthlyExpenseCents));
  let remaining = projected;
  const covered: IncomeCoverage["covered"] = [];
  let next: IncomeCoverage["next"] = null;
  let uncoveredCommitmentsCents = 0;
  for (const commitment of input.commitments) {
    const amount = Math.max(0, Math.round(commitment.amountCents));
    if (amount <= 0) continue;
    if (next) {
      uncoveredCommitmentsCents += amount;
      continue;
    }
    const allocated = Math.min(amount, remaining);
    remaining -= allocated;
    if (allocated >= amount) {
      covered.push({ id: commitment.id, label: commitment.label, detail: commitment.detail, amountCents: amount, allocatedCents: allocated });
    } else {
      next = { id: commitment.id, label: commitment.label, detail: commitment.detail, amountCents: amount, remainingCents: amount - allocated };
      uncoveredCommitmentsCents += amount - allocated;
    }
  }
  return {
    coveragePercent: average > 0 ? Math.round((projected / average) * 100) : null,
    covered,
    next,
    remainingIncomeCents: remaining,
    uncoveredCommitmentsCents,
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
