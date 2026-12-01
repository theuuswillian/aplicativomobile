// Conversões e validação dos campos de data/mês em pt-BR (dd/mm/aaaa ↔ aaaa-mm-dd).


const pad = (value: number) => String(value).padStart(2, "0");

/** "2026-11-29" → "29/11/2026"; vazio ou inválido → "". */
export function isoToBR(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : "";
}

/** Aplica a máscara dd/mm/aaaa enquanto o usuário digita (só algarismos). */
export function maskDateBR(input: string): string {
  const digits = input.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

/** "29/11/2026" → "2026-11-29"; incompleta, inexistente (31/02) ou fora de 1900–2100 → null. */
export function brToIso(text: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (!match) return null;
  const [day, month, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** "2027-05" → "05/2027". */
export function isoMonthToBR(isoMonth: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(isoMonth);
  return match ? `${match[2]}/${match[1]}` : "";
}

/** Máscara mm/aaaa. */
export function maskMonthBR(input: string): string {
  const digits = input.replace(/\D/g, "").slice(0, 6);
  return digits.length <= 2 ? digits : `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

/** "05/2027" → "2027-05"; inválido → null. */
export function brMonthToIso(text: string): string | null {
  const match = /^(\d{2})\/(\d{4})$/.exec(text);
  if (!match) return null;
  const [month, year] = [Number(match[1]), Number(match[2])];
  if (year < 1900 || year > 2100 || month < 1 || month > 12) return null;
  return `${year}-${pad(month)}`;
}

/** Mensagem de validação em português para o texto digitado (vazio = válido). */
export function dateValidationMessage(text: string, { required, min, max }: { required?: boolean; min?: string; max?: string }): string {
  if (!text) return required ? "Informe a data no formato dd/mm/aaaa." : "";
  const iso = brToIso(text);
  if (!iso) return text.length < 10 ? "Complete a data no formato dd/mm/aaaa." : "Data inválida.";
  if (min && iso < min) return `Escolha uma data a partir de ${isoToBR(min)}.`;
  if (max && iso > max) return `Escolha uma data até ${isoToBR(max)}.`;
  return "";
}

/** Mensagem de validação do mês digitado (vazio = válido). */
export function monthValidationMessage(text: string, { required, min, max }: { required?: boolean; min?: string; max?: string }): string {
  if (!text) return required ? "Informe o mês no formato mm/aaaa." : "";
  const iso = brMonthToIso(text);
  if (!iso) return text.length < 7 ? "Complete o mês no formato mm/aaaa." : "Mês inválido.";
  if (min && iso < min) return `Escolha um mês a partir de ${isoMonthToBR(min)}.`;
  if (max && iso > max) return `Escolha um mês até ${isoMonthToBR(max)}.`;
  return "";
}

