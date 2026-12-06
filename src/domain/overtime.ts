import { decimalToCents, parseBrlAmount } from "../lib/money";

/**
 * Regras do Banco de horas extras (variante "cartões por mês").
 * Só leitura e cálculo: nenhuma regra de negócio, RPC ou arredondamento
 * do backend muda aqui. O valor previsto no banco é a coluna gerada
 * `round(hours * hourly_rate * (1 + premium_percent / 100), 2)`;
 * a prévia abaixo replica essa conta em centavos exatos.
 */

export type OvertimeEntryLike = {
  id: string;
  work_date: string;
  hours: string | number;
  hourly_rate: string | number;
  premium_percent: string | number;
  expected_amount: string | number;
  description: string | null;
  status: "pending" | "converted" | "archived";
  conversion_batch_id?: string | null;
};

export type OvertimeMonthGroup = {
  /** "2026-11" */
  key: string;
  /** "Novembro 2026" */
  label: string;
  /** Todos os registros do mês (pendentes + convertidos), mais recentes primeiro. */
  entries: OvertimeEntryLike[];
  pending: OvertimeEntryLike[];
  converted: OvertimeEntryLike[];
  /** Soma das horas pendentes (ex.: 9, 2.5). */
  pendingHours: number;
  pendingAmountCents: bigint;
  convertedHours: number;
  convertedAmountCents: bigint;
  /** 0–100: quanto do mês (pendente + convertido, em centavos) já foi convertido. */
  convertedPercent: number;
  /** Verdadeiro quando o mês não tem mais nada pendente. */
  closed: boolean;
};

/** "2026-11-13" -> "2026-11". Devolve null quando a data não tem esse formato. */
export function overtimeMonthKey(workDate: string): string | null {
  return /^\d{4}-\d{2}-\d{2}$/.test(workDate) ? workDate.slice(0, 7) : null;
}

/** "2026-11" -> "Novembro 2026". */
export function overtimeMonthLabel(key: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(key);
  if (!match) return key;
  const label = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" })
    .format(new Date(Number(match[1]), Number(match[2]) - 1, 1));
  const withoutDe = label.replace(" de ", " ");
  return withoutDe.charAt(0).toLocaleUpperCase("pt-BR") + withoutDe.slice(1);
}

function hoursHundredths(value: string | number): number {
  return Math.round(Number(value) * 100);
}

/** Agrupa por mês (mais recente primeiro), ignorando registros arquivados. */
export function groupOvertimeByMonth(entries: readonly OvertimeEntryLike[]): OvertimeMonthGroup[] {
  const byKey = new Map<string, OvertimeEntryLike[]>();
  for (const entry of entries) {
    if (entry.status === "archived") continue;
    const key = overtimeMonthKey(entry.work_date);
    if (!key) continue;
    const list = byKey.get(key) ?? [];
    list.push(entry);
    byKey.set(key, list);
  }
  return [...byKey.entries()]
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([key, monthEntries]) => {
      const sorted = [...monthEntries].sort((a, b) =>
        a.work_date === b.work_date ? (a.id < b.id ? -1 : 1) : (a.work_date < b.work_date ? 1 : -1)
      );
      const pending = sorted.filter((entry) => entry.status === "pending");
      const converted = sorted.filter((entry) => entry.status === "converted");
      const sumHours = (list: OvertimeEntryLike[]) =>
        list.reduce((sum, entry) => sum + hoursHundredths(entry.hours), 0) / 100;
      const sumCents = (list: OvertimeEntryLike[]) =>
        list.reduce((sum, entry) => sum + decimalToCents(entry.expected_amount), 0n);
      const pendingAmountCents = sumCents(pending);
      const convertedAmountCents = sumCents(converted);
      const total = pendingAmountCents + convertedAmountCents;
      const convertedPercent = total > 0n
        ? Math.round(Number((convertedAmountCents * 10000n) / total) / 10) / 10
        : 0;
      return {
        key,
        label: overtimeMonthLabel(key),
        entries: sorted,
        pending,
        converted,
        pendingHours: sumHours(pending),
        pendingAmountCents,
        convertedHours: sumHours(converted),
        convertedAmountCents,
        convertedPercent,
        closed: pending.length === 0,
      };
    });
}

const HOURS_PATTERN = /^\d{1,2}(?:\.\d{1,2})?$/;
const PREMIUM_PATTERN = /^\d{1,3}(?:\.\d{1,2})?$/;

/**
 * Prévia do valor de um registro de horas extras, em centavos exatos.
 * Recebe os mesmos textos do formulário (horas com "," ou ".", valor da
 * hora em reais, adicional em %) e devolve null quando algum deles é
 * inválido — as mesmas regras da validação do formulário e do banco
 * (horas 0–24, adicional 0–500, valor da hora positivo).
 */
export function overtimePreviewCents(
  hoursInput: string,
  hourlyRateInput: string,
  premiumInput: string
): bigint | null {
  const hoursText = hoursInput.trim().replace(",", ".");
  const premiumText = premiumInput.trim().replace(",", ".");
  if (!HOURS_PATTERN.test(hoursText) || !PREMIUM_PATTERN.test(premiumText)) return null;
  const hours = Number(hoursText);
  const premium = Number(premiumText);
  if (!(hours > 0) || hours > 24 || premium < 0 || premium > 500) return null;
  const rate = parseBrlAmount(hourlyRateInput);
  if (!rate) return null;
  const rateCents = decimalToCents(rate);
  if (rateCents <= 0n) return null;
  const hoursHundredths = Math.round(hours * 100);
  const premiumHundredths = Math.round(premium * 100);
  // horas * valor_hora * (1 + adicional/100), com arredondamento meio para cima
  // (igual ao round(numeric, 2) do Postgres): numerador em centavos * 1_000_000.
  const numerator = BigInt(hoursHundredths) * rateCents * BigInt(10000 + premiumHundredths);
  return (numerator + 500000n) / 1000000n;
}
