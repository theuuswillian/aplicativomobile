import { describe, expect, it } from "vitest";
import { splitInstallments } from "../src/domain/finance";
import { allocateInstallments } from "../src/domain/accounting";
import { decimalToCents } from "../src/lib/money";

describe("regra única de rateio de parcelas", () => {
  it("divide R$ 100,00 em 3 parcelas de centavos exatos", () => {
    const totalCents = Number(decimalToCents("100.00"));
    expect(totalCents).toBe(10_000);
    const parts = splitInstallments(totalCents, 3);
    expect(parts).toEqual([3_334, 3_333, 3_333]);
    expect(parts.reduce((sum, part) => sum + part, 0)).toBe(totalCents);
  });

  it("distribui o resto de 2 centavos nas duas primeiras parcelas", () => {
    expect(splitInstallments(10_001, 3)).toEqual([3_334, 3_334, 3_333]);
    expect(splitInstallments(10_001, 3).reduce((sum, part) => sum + part, 0)).toBe(10_001);
  });

  it("a regra antiga de allocateInstallments não existe mais como regra própria", () => {
    expect(allocateInstallments(10_001, 3)).toEqual(splitInstallments(10_001, 3));
    expect(allocateInstallments(10_000, 3)).toEqual([3_334, 3_333, 3_333]);
  });
});
