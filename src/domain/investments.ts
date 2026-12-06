import { isIsoDate } from "../lib/date";
import { parseDecimalInput } from "../lib/investment-input";
import { divideRounded, QUANTITY_SCALE, quantityCostCents, quantityToAtoms } from "../lib/money";

export type InvestmentOperation =
  | { type: "opening"; date: string; quantity: number; costCents: number }
  | { type: "buy"; date: string; quantity: number; unitPriceCents: number; feesCents?: number }
  | { type: "sell"; date: string; quantity: number; unitPriceCents: number; feesCents?: number }
  | { type: "dividend"; date: string; amountCents: number };

export interface InvestmentSummary {
  quantity: number;
  costBasisCents: number;
  averageCostCents: number;
  realizedProfitCents: number;
  dividendsReceivedCents: number;
  error: string | null;
}

export function calculateInvestmentSummary(operations: readonly InvestmentOperation[]): InvestmentSummary {
  const ordered = [...operations].sort((a, b) => a.date.localeCompare(b.date) ||
    (a.type === "opening" ? -1 : b.type === "opening" ? 1 : 0));
  let quantity = 0, costBasisCents = 0, realizedProfitCents = 0, dividendsReceivedCents = 0;
  let error: string | null = null;
  for (const operation of ordered) {
    if (!isIsoDate(operation.date)) throw new TypeError("Data de operação inválida.");
    if (operation.type === "opening") {
      if (!Number.isFinite(operation.quantity) || operation.quantity < 0 || !Number.isSafeInteger(operation.costCents) || operation.costCents < 0) throw new TypeError("Posição inicial inválida.");
      quantity = roundQuantity(quantity + operation.quantity);
      costBasisCents += operation.costCents;
    } else if (operation.type === "buy") {
      if (!Number.isFinite(operation.quantity) || operation.quantity <= 0 || !Number.isSafeInteger(operation.unitPriceCents) || operation.unitPriceCents < 0 || !Number.isSafeInteger(operation.feesCents ?? 0) || (operation.feesCents ?? 0) < 0) throw new TypeError("Compra inválida.");
      quantity = roundQuantity(quantity + operation.quantity);
      costBasisCents += quantityCostCents(operation.quantity, operation.unitPriceCents) + (operation.feesCents ?? 0);
    } else if (operation.type === "sell") {
      if (!Number.isFinite(operation.quantity) || operation.quantity <= 0 || !Number.isSafeInteger(operation.unitPriceCents) || operation.unitPriceCents < 0 || !Number.isSafeInteger(operation.feesCents ?? 0) || (operation.feesCents ?? 0) < 0 || operation.quantity > quantity + 1e-9) {
        error ??= "Venda superior à posição disponível na data da operação.";
        continue;
      }
      const costRemoved = quantity > 0 ? divideRounded(BigInt(costBasisCents) * quantityToAtoms(operation.quantity), quantityToAtoms(quantity)) : 0;
      realizedProfitCents += quantityCostCents(operation.quantity, operation.unitPriceCents) - (operation.feesCents ?? 0) - costRemoved;
      costBasisCents -= costRemoved;
      quantity = roundQuantity(quantity - operation.quantity);
      if (quantity <= 0) { quantity = 0; costBasisCents = 0; }
    } else {
      if (!Number.isSafeInteger(operation.amountCents) || operation.amountCents < 0) throw new TypeError("Provento inválido.");
      dividendsReceivedCents += operation.amountCents;
    }
  }
  return {
    quantity,
    costBasisCents,
    averageCostCents: quantity > 0 ? divideRounded(BigInt(costBasisCents) * QUANTITY_SCALE, quantityToAtoms(quantity)) : 0,
    realizedProfitCents,
    dividendsReceivedCents,
    error
  };
}

function roundQuantity(value: number): number { return Math.round(value * 1e8) / 1e8; }

/** Preço de referência manual (até 8 casas), aceitando "1.234,56", "32,45" ou "0.00000001". */
export function normalizeManualReferencePrice(input: string): string | null {
  return parseDecimalInput(input, { maxFractionDigits: 8, maxIntegerDigits: 10 });
}
