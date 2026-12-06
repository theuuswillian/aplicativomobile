import { divideRounded, quantityToAtoms } from "../lib/money";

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
