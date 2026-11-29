import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import {
  FINANCIAL_CACHE_MAX_AGE_MS,
  readFinancialSnapshot,
  saveFinancialSnapshot,
  type FinancialSnapshotData,
} from "../src/lib/financial-cache";

const DATABASE_NAME = "granaviva-secure-cache";

function deleteDatabase(): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(DATABASE_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Database deletion blocked"));
  });
}

function snapshot(budgetPeriod = "2026-11"): FinancialSnapshotData {
  return {
    budgetPeriod,
    accounts: [], transactions: [], cards: [], invoicePayments: [],
    cardInstallments: [], categories: [], recurrences: [], budgets: [],
    budgetSpend: [], goals: [], goalContributions: [], investmentAssets: [],
    investmentOperations: [], incomeEvents: [],
  };
}

describe("encrypted financial snapshot cache", () => {
  beforeEach(async () => deleteDatabase());

  it("round-trips a snapshot only for its owning user", async () => {
    const now = Date.parse("2026-11-29T12:00:00.000Z");
    await saveFinancialSnapshot("user-a", snapshot(), now);
    await expect(readFinancialSnapshot("user-a", "2026-11", now)).resolves.toEqual(snapshot());
    await expect(readFinancialSnapshot("user-b", "2026-11", now)).resolves.toBeNull();
  });

  it("rejects snapshots older than seven days", async () => {
    const savedAt = Date.parse("2026-11-20T12:00:00.000Z");
    await saveFinancialSnapshot("user-a", snapshot(), savedAt);
    await expect(readFinancialSnapshot(
      "user-a",
      "2026-11",
      savedAt + FINANCIAL_CACHE_MAX_AGE_MS + 1,
    )).resolves.toBeNull();
  });

  it("does not reuse a previous month's budget totals", async () => {
    const now = Date.parse("2026-11-29T12:00:00.000Z");
    await saveFinancialSnapshot("user-a", snapshot("2026-10"), now);
    const restored = await readFinancialSnapshot("user-a", "2026-11", now);
    expect(restored?.budgets).toEqual([]);
    expect(restored?.budgetSpend).toEqual([]);
  });
});
