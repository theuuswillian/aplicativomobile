/** Medidor de força de senha do cadastro: só regras locais, sem enviar nada. */

export type PasswordStrength = {
  /** 0 (muito fraca) a 4 (muito forte). */
  score: number;
  label: string;
  hint: string;
};

const LABELS = ["Muito fraca", "Fraca", "Boa", "Forte", "Muito forte"] as const;

const HINTS = [
  "Use pelo menos 8 caracteres.",
  "Misture letras maiúsculas e minúsculas, números e símbolos.",
  "Adicione números e símbolos para fortalecer a senha.",
  "Quase lá: uma senha mais longa fica ainda mais forte.",
  "Senha forte. Guarde-a em um lugar seguro.",
] as const;

export function assessPasswordStrength(password: string): PasswordStrength {
  if (password.length < 8) {
    return { score: 0, label: LABELS[0], hint: HINTS[0] };
  }
  let score = 1;
  if (password.length >= 12) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  score = Math.min(score, 4);
  return { score, label: LABELS[score], hint: HINTS[score] };
}
