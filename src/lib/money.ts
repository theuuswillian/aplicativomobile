export function toCents(value: number): number {
  if (!Number.isFinite(value)) throw new TypeError("Valor monetário inválido");

  const negative = value < 0;
  const [coefficient, exponentPart] = Math.abs(value).toString().toLowerCase().split("e");
  const exponent = Number(exponentPart ?? "0");
  const [whole, fraction = ""] = coefficient.split(".");
  const digits = BigInt(`${whole}${fraction}`);
  const decimalShift = exponent - fraction.length + 2;

  let cents: bigint;
  if (decimalShift >= 0) {
    cents = digits * 10n ** BigInt(decimalShift);
  } else {
    const divisor = 10n ** BigInt(-decimalShift);
    const quotient = digits / divisor;
    const remainder = digits % divisor;
    cents = quotient + (remainder * 2n >= divisor ? 1n : 0n);
  }

  if (cents > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError("Valor monetário excede o limite seguro de centavos");
  }

  const signedCents = negative ? -cents : cents;
  return Number(signedCents);
}

/** Escala inteira usada para quantidades fracionárias (8 casas decimais, como em investimentos). */
export const QUANTITY_SCALE = 100_000_000n;

/**
 * Converte uma quantidade fracionária (até 8 casas decimais) em átomos inteiros exatos.
 * O `Math.round` aqui só remove o pó binário de `value * 1e8`; o valor em átomos é exato.
 */
export function quantityToAtoms(value: number): bigint {
  if (!Number.isFinite(value) || value < 0) throw new TypeError("Quantidade inválida.");
  return BigInt(Math.round(value * 1e8));
}

/**
 * Divide dois inteiros com arredondamento half-up exato, sem o erro binário de float
 * de `Math.round(numerador / denominador)`. Usado para ratear custo de aquisição,
 * calcular preço médio e estimar proventos em centavos.
 */
export function divideRounded(numerator: bigint, denominator: bigint): number {
  if (denominator <= 0n) throw new TypeError("Denominador inválido.");
  if (numerator < 0n) throw new TypeError("Numerador inválido.");
  const quotient = numerator / denominator;
  const remainder = numerator % denominator;
  const rounded = quotient + (remainder * 2n >= denominator ? 1n : 0n);
  if (rounded > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError("Valor excede o limite seguro de centavos.");
  }
  return Number(rounded);
}

/** Custo exato em centavos de `quantity` unidades a `unitPriceCents` centavos cada. */
export function quantityCostCents(quantity: number, unitPriceCents: number): number {
  if (!Number.isSafeInteger(unitPriceCents) || unitPriceCents < 0) {
    throw new TypeError("Preço unitário inválido.");
  }
  return divideRounded(quantityToAtoms(quantity) * BigInt(unitPriceCents), QUANTITY_SCALE);
}

const centsFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL"
});

/**
 * Converte um valor decimal vindo do banco em centavos exatos.
 * O PostgREST devolve colunas `numeric` como número JSON (ex.: 1234.5),
 * então a função aceita string ou number, inclusive negativos.
 */
export function decimalToCents(value: string | number | null | undefined): bigint {
  if (value === null || value === undefined || value === "") return 0n;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new TypeError("Valor monetário não finito.");
    return BigInt(toCents(value));
  }
  const input = value.trim();
  const match = /^(-)?(\d+)(?:\.(\d+))?$/.exec(input);
  if (!match) {
    throw new TypeError("Valor decimal inválido; a conversão foi interrompida para evitar zerar um lançamento.");
  }
  const [, sign, whole, fraction = ""] = match;
  let cents = BigInt(whole) * 100n + BigInt((fraction + "00").slice(0, 2));
  if (fraction.length > 2 && Number(fraction[2]) >= 5) cents += 1n;
  return sign ? -cents : cents;
}
