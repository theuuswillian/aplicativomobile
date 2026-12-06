/** Fuso horário de negócio do app: todas as datas de exibição e de referência usam São Paulo. */
export const BUSINESS_TIME_ZONE = "America/Sao_Paulo";

export function todayInBrazil(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

/** Exibe uma data ISO (AAAA-MM-DD ou timestamp) como DD/MM/AAAA sem deslocar o dia. */
export function formatDateBR(value: string | null | undefined): string {
  if (!value) return "—";
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return value;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

/**
 * Converte uma data ISO (AAAA-MM-DD) em Date ao meio-dia UTC; lança TypeError se inválida.
 * Regra única de parsing usada por finanças e recorrências (antes duplicada em cada módulo).
 */
export function parseIsoDate(value: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new TypeError("Data inválida.");
  const date = new Date(`${value}T12:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new TypeError("Data inválida.");
  }
  return date;
}

/** Data ISO (AAAA-MM-DD) de um Date, sempre em UTC. */
export function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Formata uma data ISO ou um Date como DD/MM/AAAA no fuso de negócio; lança TypeError se inválida.
 * Diferente de `formatDateBR` (que só fatia a string e devolve "—" para vazio), esta é a
 * formatação estrita: use-a quando a data pode vir como Date ou precisar de validação.
 */
export function formatBusinessDate(value: string | Date): string {
  const date = typeof value === "string" ? new Date(`${value.slice(0, 10)}T12:00:00Z`) : value;
  if (Number.isNaN(date.getTime())) throw new TypeError("Data inválida");
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: BUSINESS_TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  }).format(date);
}

/** Valida uma data no formato AAAA-MM-DD (o valor entregue por <input type="date">). */
export function isIsoDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const date = new Date(0);
  date.setUTCHours(12, 0, 0, 0);
  date.setUTCFullYear(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return date.toISOString().slice(0, 10) === value;
}

/** Valida um mês no formato AAAA-MM (o valor entregue por <input type="month">). */
export function isIsoMonth(value: string): boolean {
  const match = /^(\d{4})-(\d{2})$/.exec(value);
  return Boolean(match) && Number(match![2]) >= 1 && Number(match![2]) <= 12;
}

/** Soma dias civis a uma data ISO sem depender do fuso horário do dispositivo. */
export function addIsoDays(value: string, days: number): string {
  if (!isIsoDate(value) || !Number.isSafeInteger(days)) throw new TypeError("Data ou intervalo inválido.");
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(0);
  date.setUTCHours(12, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, day + days);
  return date.toISOString().slice(0, 10);
}

/** Diferença em dias civis entre duas datas ISO, independente do fuso horário. */
export function daysBetweenIsoDates(from: string, to: string): number {
  if (!isIsoDate(from) || !isIsoDate(to)) throw new TypeError("Data inválida.");
  const [fromYear, fromMonth, fromDay] = from.split("-").map(Number);
  const [toYear, toMonth, toDay] = to.split("-").map(Number);
  const start = new Date(0);
  start.setUTCHours(12, 0, 0, 0);
  start.setUTCFullYear(fromYear, fromMonth - 1, fromDay);
  const end = new Date(0);
  end.setUTCHours(12, 0, 0, 0);
  end.setUTCFullYear(toYear, toMonth - 1, toDay);
  return Math.round((end.getTime() - start.getTime()) / 86_400_000);
}
