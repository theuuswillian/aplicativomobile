import { parseIsoDate, toIsoDate } from "../lib/date";

export type RecurrenceFrequency = "daily" | "weekly" | "biweekly" | "monthly" | "yearly" | "interval";

export interface RecurrenceRule {
  id: string;
  frequency: RecurrenceFrequency;
  startsOn: string;
  endsOn?: string | null;
  intervalCount?: number;
  intervalUnit?: "day" | "week" | "month";
  weekday?: number;
  monthDay?: number;
  monthOfYear?: number;
}

function addDays(d: Date, n: number): Date { const x = new Date(d); x.setUTCDate(x.getUTCDate() + n); return x; }
function addMonthsFrom(anchor: Date, n: number, day = anchor.getUTCDate()): Date {
  const y = anchor.getUTCFullYear(), m = anchor.getUTCMonth() + n;
  const target = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(day, target), 12));
}

export function generateOccurrences(rule: RecurrenceRule, from: string, through: string): string[] {
  const start = parseIsoDate(rule.startsOn), end = parseIsoDate(through), lower = parseIsoDate(from);
  if (end < lower || (rule.endsOn && end > parseIsoDate(rule.endsOn) && parseIsoDate(rule.endsOn) < lower)) return [];
  const until = rule.endsOn ? new Date(Math.min(end.getTime(), parseIsoDate(rule.endsOn).getTime())) : end;
  const interval = rule.intervalCount ?? 1;
  if (!Number.isInteger(interval) || interval < 1 || interval > 366) throw new TypeError("Intervalo inválido.");
  const out: string[] = [];
  const push = (d: Date) => { const s = toIsoDate(d); if (d >= lower && d >= start && d <= until) out.push(s); };
  if (rule.frequency === "weekly") {
    const weekday = rule.weekday ?? start.getUTCDay();
    if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) throw new TypeError("Dia da semana inválido.");
    let d = new Date(start);
    d.setUTCDate(d.getUTCDate() + ((weekday - d.getUTCDay() + 7) % 7));
    for (; d <= until; d = addDays(d, 7 * interval)) push(d);
    return out;
  }
  if (rule.frequency === "daily" || rule.frequency === "biweekly" ||
      (rule.frequency === "interval" && (rule.intervalUnit ?? "day") !== "month")) {
    const step = rule.frequency === "daily" ? 1 : rule.frequency === "biweekly" ? 14 :
      interval * ((rule.intervalUnit ?? "day") === "week" ? 7 : 1);
    let d = new Date(start);
    while (d < lower) d = addDays(d, step);
    for (; d <= until; d = addDays(d, step)) push(d);
    return out;
  }
  const yearly = rule.frequency === "yearly";
  const anchor = yearly && rule.monthOfYear !== undefined
    ? new Date(Date.UTC(start.getUTCFullYear(), rule.monthOfYear - 1, 1, 12))
    : start;
  const day = rule.monthDay ?? start.getUTCDate();
  if (rule.monthDay !== undefined && (!Number.isInteger(rule.monthDay) || rule.monthDay < 1 || rule.monthDay > 31)) {
    throw new TypeError("Dia do mês inválido.");
  }
  if (yearly && rule.monthOfYear !== undefined && (!Number.isInteger(rule.monthOfYear) || rule.monthOfYear < 1 || rule.monthOfYear > 12)) {
    throw new TypeError("Mês do ano inválido.");
  }
  const step = yearly ? 12 : rule.frequency === "interval" ? interval : 1;
  let offset = 0;
  while (addMonthsFrom(anchor, offset, day) < lower) offset += step;
  for (let d = addMonthsFrom(anchor, offset, day); d <= until; offset += step, d = addMonthsFrom(anchor, offset, day)) push(d);
  return out;
}

/**
 * Equivalente mensal (centavos) de uma recorrência de despesa, para comparar
 * com a renda passiva do mês. Devolve null para frequência "interval" sem
 * unidade conhecida — esses casos ficam fora da comparação, sem chutar valor.
 */
export function monthlyEquivalentCents(rule: {
  frequency: RecurrenceFrequency;
  intervalCount?: number | null;
  intervalUnit?: "day" | "week" | "month";
  amountCents: number;
}): number | null {
  const amount = Math.round(rule.amountCents);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const interval = rule.intervalCount ?? 1;
  if (!Number.isInteger(interval) || interval < 1) return null;
  switch (rule.frequency) {
    case "daily": return Math.round((amount * 30) / interval);
    case "weekly": return Math.round((amount * 52) / 12 / interval);
    case "biweekly": return Math.round((amount * 26) / 12 / interval);
    case "monthly": return Math.round(amount / interval);
    case "yearly": return Math.round(amount / 12 / interval);
    case "interval":
      if (rule.intervalUnit === "day") return Math.round((amount * 30) / interval);
      if (rule.intervalUnit === "week") return Math.round((amount * 52) / 12 / interval);
      if (rule.intervalUnit === "month") return Math.round(amount / interval);
      return null;
  }
}
