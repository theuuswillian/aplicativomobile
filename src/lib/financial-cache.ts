import {
  readFinancialRecord,
  saveFinancialRecord,
} from "./secure-storage";
import type {
  AccountRow,
  BudgetRow,
  BudgetSpendRow,
  CardInvoiceInstallmentRow,
  CardInvoicePaymentRow,
  CardRow,
  CategoryRow,
  GoalContributionRow,
  GoalRow,
  IncomeEventRow,
  InvestmentAssetRow,
  InvestmentOperationRow,
  RecurrenceRow,
  TransactionRow,
} from "../types/app";

const CACHE_RECORD_ID = "financial-snapshot-v1";
const CACHE_SCHEMA_VERSION = 1;
export const FINANCIAL_CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export interface FinancialSnapshotData {
  budgetPeriod: string;
  accounts: AccountRow[];
  transactions: TransactionRow[];
  cards: CardRow[];
  invoicePayments: CardInvoicePaymentRow[];
  cardInstallments: CardInvoiceInstallmentRow[];
  categories: CategoryRow[];
  recurrences: RecurrenceRow[];
  budgets: BudgetRow[];
  budgetSpend: BudgetSpendRow[];
  goals: GoalRow[];
  goalContributions: GoalContributionRow[];
  investmentAssets: InvestmentAssetRow[];
  investmentOperations: InvestmentOperationRow[];
  incomeEvents: IncomeEventRow[];
}

interface StoredFinancialSnapshot extends FinancialSnapshotData {
  schemaVersion: typeof CACHE_SCHEMA_VERSION;
  userId: string;
  savedAt: string;
}

/** Persists only a complete server snapshot; secure-storage never falls back to plaintext. */
export async function saveFinancialSnapshot(
  userId: string,
  snapshot: FinancialSnapshotData,
  now = Date.now(),
): Promise<void> {
  const stored: StoredFinancialSnapshot = {
    ...snapshot,
    schemaVersion: CACHE_SCHEMA_VERSION,
    userId,
    savedAt: new Date(now).toISOString(),
  };
  await saveFinancialRecord(userId, CACHE_RECORD_ID, stored);
}

/** Returns a recent snapshot for the same authenticated user, never another user's cache. */
export async function readFinancialSnapshot(
  userId: string,
  currentBudgetPeriod: string,
  now = Date.now(),
): Promise<FinancialSnapshotData | null> {
  const stored = await readFinancialRecord<StoredFinancialSnapshot>(userId, CACHE_RECORD_ID);
  if (!stored || stored.schemaVersion !== CACHE_SCHEMA_VERSION || stored.userId !== userId) return null;

  const savedAt = Date.parse(stored.savedAt);
  const age = now - savedAt;
  if (!Number.isFinite(savedAt) || age < 0 || age > FINANCIAL_CACHE_MAX_AGE_MS) return null;

  return {
    budgetPeriod: stored.budgetPeriod,
    accounts: stored.accounts,
    transactions: stored.transactions,
    cards: stored.cards,
    invoicePayments: stored.invoicePayments,
    cardInstallments: stored.cardInstallments,
    categories: stored.categories,
    recurrences: stored.recurrences,
    budgets: stored.budgetPeriod === currentBudgetPeriod ? stored.budgets : [],
    budgetSpend: stored.budgetPeriod === currentBudgetPeriod ? stored.budgetSpend : [],
    goals: stored.goals,
    goalContributions: stored.goalContributions,
    investmentAssets: stored.investmentAssets,
    investmentOperations: stored.investmentOperations,
    incomeEvents: stored.incomeEvents,
  };
}
