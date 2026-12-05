import { describe, expect, it } from "vitest";
import { absCents, flowCents, formatMoney, moneyMask, moneyParts, moneyToCents } from "../src/lib/money-parts";

const NBSP = "\u00a0";

describe("moneyToCents", () => {
  it("segue o contrato de formatBRL: bigint em centavos, número e texto em reais", () => {
    expect(moneyToCents(123456n)).toBe(123456n);
    expect(moneyToCents(1234.56)).toBe(123456n);
    expect(moneyToCents("1234.56")).toBe(123456n);
    expect(moneyToCents("-0.5")).toBe(-50n);
  });

  it("transforma valores vazios ou inválidos em zero sem lançar erro", () => {
    expect(moneyToCents(null)).toBe(0n);
    expect(moneyToCents(undefined)).toBe(0n);
    expect(moneyToCents("")).toBe(0n);
    expect(moneyToCents("abc")).toBe(0n);
    expect(moneyToCents(Number.NaN)).toBe(0n);
    expect(moneyToCents(Number.POSITIVE_INFINITY)).toBe(0n);
  });
});

describe("moneyParts", () => {
  it("separa símbolo, parte inteira com milhar e centavos", () => {
    const parts = moneyParts(123456789n);
    expect(parts.sign).toBe("");
    expect(parts.symbol).toBe("R$");
    expect(parts.integer).toBe("1.234.567");
    expect(parts.decimal).toBe(",");
    expect(parts.fraction).toBe("89");
    expect(parts.text).toBe(`R$${NBSP}1.234.567,89`);
  });

  it("usa o sinal tipográfico de menos e o + apenas quando pedido", () => {
    expect(moneyParts(-6430n).text).toBe(`−R$${NBSP}64,30`);
    expect(moneyParts(618725n, "BRL", "always").text).toBe(`+R$${NBSP}6.187,25`);
    expect(moneyParts(-618725n, "BRL", "never").text).toBe(`R$${NBSP}6.187,25`);
  });

  it("não mostra sinal no zero", () => {
    expect(moneyParts(0n, "BRL", "always").text).toBe(`R$${NBSP}0,00`);
    expect(moneyParts(5n).fraction).toBe("05");
  });

  it("formata dólar sem converter moeda", () => {
    expect(moneyParts(150000n, "USD").text).toBe(`US$${NBSP}1.500,00`);
  });

  it("mantém precisão acima do limite seguro de número", () => {
    expect(moneyParts(900719925474099312n).text).toBe(`R$${NBSP}9.007.199.254.740.993,12`);
  });
});

describe("helpers", () => {
  it("formatMoney devolve o texto completo", () => {
    expect(formatMoney("10.5")).toBe(`R$${NBSP}10,50`);
    expect(formatMoney(-250n, "BRL", "always")).toBe(`−R$${NBSP}2,50`);
  });

  it("moneyMask esconde o valor e mantém a moeda", () => {
    expect(moneyMask()).toBe("R$ ••••••");
    expect(moneyMask("USD")).toBe("US$ ••••••");
  });

  it("flowCents deixa despesa negativa e receita/transferência positivas", () => {
    expect(flowCents("expense", "45.90")).toBe(-4590n);
    expect(flowCents("expense", "-45.90")).toBe(-4590n);
    expect(flowCents("income", "6500")).toBe(650000n);
    expect(flowCents("transfer", 800)).toBe(80000n);
  });

  it("absCents devolve o valor absoluto", () => {
    expect(absCents(-10n)).toBe(10n);
    expect(absCents(10n)).toBe(10n);
  });
});
