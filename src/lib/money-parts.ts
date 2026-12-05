import { decimalToCents } from "./money";

export type MoneyCurrency = "BRL" | "USD";
export type MoneySign = "auto" | "always" | "never";

export type MoneyParts = {
  sign: "" | "−" | "+";
  symbol: string;
  separator: string;
  integer: string;
  decimal: string;
  fraction: string;
  text: string;
  cents: bigint;
};

const wholeFormatters: Record<MoneyCurrency, Intl.NumberFormat> = {
  BRL: new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 0, maximumFractionDigits: 0 }),
  USD: new Intl.NumberFormat("pt-BR", { style: "currency", currency: "USD", minimumFractionDigits: 0, maximumFractionDigits: 0 }),
};

/**
 * Mesmo contrato de formatBRL: bigint são centavos; número ou texto são reais (decimal do banco).
 * Valores inválidos viram zero para nunca quebrar a tela.
 */
export function moneyToCents(value: string | number | bigint | null | undefined): bigint {
  if (typeof value === "bigint") return value;
  if (typeof value === "number" && !Number.isFinite(value)) return 0n;
  try {
    return decimalToCents(value);
  } catch {
    return 0n;
  }
}

/** Divide um valor em sinal, símbolo, parte inteira e centavos, sem ponto flutuante. */
export function moneyParts(cents: bigint, currency: MoneyCurrency = "BRL", sign: MoneySign = "auto"): MoneyParts {
  const negative = cents < 0n;
  const absolute = negative ? -cents : cents;
  const parts = wholeFormatters[currency].formatToParts(absolute / 100n);
  const symbol = parts.filter((part) => part.type === "currency").map((part) => part.value).join("");
  const integer = parts.filter((part) => part.type === "integer" || part.type === "group").map((part) => part.value).join("");
  const separator = parts.find((part) => part.type === "literal")?.value ?? "\u00a0";
  const fraction = String(absolute % 100n).padStart(2, "0");
  const signText: MoneyParts["sign"] = sign === "never" || absolute === 0n ? "" : negative ? "−" : sign === "always" ? "+" : "";
  const decimal = ",";
  return { sign: signText, symbol, separator, integer, decimal, fraction, text: `${signText}${symbol}${separator}${integer}${decimal}${fraction}`, cents };
}

/** Texto do valor formatado (ex.: "−R$ 1.234,56"), com o sinal tipográfico de menos. */
export function formatMoney(value: string | number | bigint | null | undefined, currency: MoneyCurrency = "BRL", sign: MoneySign = "auto"): string {
  return moneyParts(moneyToCents(value), currency, sign).text;
}

/** Máscara usada quando "Ocultar saldos" está ativo. */
export function moneyMask(currency: MoneyCurrency = "BRL"): string {
  return `${currency === "USD" ? "US$" : "R$"} ••••••`;
}

/** Centavos com sinal de fluxo: despesa negativa, receita e transferência positivas. */
export function flowCents(kind: string, amount: string | number | bigint | null | undefined): bigint {
  const cents = moneyToCents(amount);
  const absolute = cents < 0n ? -cents : cents;
  return kind === "expense" ? -absolute : absolute;
}

/** Valor absoluto em centavos. */
export function absCents(cents: bigint): bigint {
  return cents < 0n ? -cents : cents;
}
