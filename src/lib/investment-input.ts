/**
 * Lê um número digitado no padrão brasileiro e devolve a string decimal para o banco ("1234.56").
 * Aceita "1.234,56", "1234,56", "1.234" (milhar), "0.5"/"1.5" (ponto decimal), "R$ 10", "12,5%".
 * Com vírgula, pontos são separadores de milhar. Sem vírgula, "1.234"/"12.345.678" contam como
 * milhar (pt-BR) e os demais pontos únicos como decimal.
 */
export function parseDecimalInput(value: string, options: { maxFractionDigits?: number; allowZero?: boolean; maxIntegerDigits?: number } = {}): string | null {
  const { maxFractionDigits = 2, allowZero = false, maxIntegerDigits = 12 } = options;
  const input = value.trim().replace(/^R\$\s*/i, "").replace(/%$/, "").replace(/[\s\u00a0]/g, "");
  if (!input || input.startsWith("-")) return null;
  let whole: string;
  let fraction = "";
  if (input.includes(",")) {
    if (!/^(?:\d{1,3}(?:\.\d{3})+|\d+),\d*$/.test(input)) return null;
    [whole, fraction = ""] = input.replace(/\./g, "").split(",");
  } else if (/^[1-9]\d{0,2}(?:\.\d{3})+$/.test(input)) {
    whole = input.replace(/\./g, "");
  } else if (/^\d+(?:\.\d+)?$/.test(input)) {
    [whole, fraction = ""] = input.split(".");
  } else {
    return null;
  }
  if (fraction.length > maxFractionDigits) return null;
  whole = whole.replace(/^0+(?=\d)/, "") || "0";
  if (whole.length > maxIntegerDigits) return null;
  const normalized = fraction ? `${whole}.${fraction}` : whole;
  if (!allowZero && !/[1-9]/.test(normalized)) return null;
  return normalized;
}

/** Normalizes a fractional asset quantity to eight decimal places without floating-point drift. */
export function normalizeInvestmentQuantity(value: string): { atoms: bigint; normalized: string } | null {
  const parsed = parseDecimalInput(value, { maxFractionDigits: 8, maxIntegerDigits: 10 });
  if (!parsed) return null;
  const [whole = "0", fraction = ""] = parsed.split(".");
  const atoms = BigInt(whole) * 100_000_000n + BigInt(fraction.padEnd(8, "0"));
  if (atoms <= 0n || atoms > 1_000_000_000n * 100_000_000n) return null;
  return { atoms, normalized: `${whole}.${fraction.padEnd(8, "0")}` };
}
