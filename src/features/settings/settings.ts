// Regras puras de Ajustes: tema, nome do perfil e confirmação de exclusão de conta.
// Sem React, para ser testável. Espelha as validações do servidor
// (supabase/functions/_shared/validation.ts e settings-validation.ts).

import type { Theme } from "../../types/app";
import type { InvokeFunction } from "./reset-data";

export const PROFILE_FUNCTION = "minha-conta";
export const MAX_DISPLAY_NAME_LENGTH = 80;

/** Opções de tema da tela de aparência, na ordem exibida. */
export const THEME_OPTIONS: readonly { value: Theme; label: string }[] = [
  { value: "light", label: "Claro" },
  { value: "dark", label: "Escuro" },
  { value: "system", label: "Sistema" },
];

/** Lê a preferência de tema guardada; qualquer valor desconhecido volta para o escuro. */
export function parseThemePreference(value: unknown): Theme {
  return value === "light" || value === "dark" || value === "system" ? value : "dark";
}

/** Resolve a preferência para o tema aplicado: "system" segue o aparelho. */
export function resolveEffectiveTheme(preference: Theme, systemPrefersDark: boolean): "dark" | "light" {
  if (preference !== "system") return preference;
  return systemPrefersDark ? "dark" : "light";
}

/** Nome exibido no tema do sistema, para a tela de aparência dizer qual está em uso. */
export function effectiveThemeLabel(theme: "dark" | "light"): string {
  return theme === "dark" ? "escuro" : "claro";
}

export type DisplayNameValidation =
  | { ok: true; value: string | null }
  | { ok: false };

/** Igual ao servidor: texto com até 80 caracteres; vazio limpa o nome. */
export function normalizeDisplayName(value: unknown): DisplayNameValidation {
  if (typeof value !== "string") return { ok: false };
  const normalized = value.trim();
  if (normalized.length > MAX_DISPLAY_NAME_LENGTH) return { ok: false };
  return { ok: true, value: normalized || null };
}

export type ProfileNameResult = { displayName: string | null };

/** Valida a resposta de minha-conta; qualquer formato inesperado é tratado como falha. */
export function parseProfileResponse(payload: unknown): ProfileNameResult {
  const data = payload && typeof payload === "object" ? (payload as { data?: unknown }).data : undefined;
  const profile = data && typeof data === "object" ? (data as { profile?: unknown }).profile : undefined;
  if (!profile || typeof profile !== "object" || !("display_name" in profile)) {
    throw new Error("O servidor não confirmou a atualização do nome.");
  }
  const displayName = (profile as { display_name?: unknown }).display_name;
  if (displayName !== null && typeof displayName !== "string") {
    throw new Error("O servidor não confirmou a atualização do nome.");
  }
  return { displayName: displayName ?? null };
}

const GENERIC_PROFILE_ERROR = "Não foi possível atualizar seu nome agora. Tente novamente em instantes.";

/** Mensagem em português para uma falha da chamada; lê o corpo JSON da Edge Function quando existe. */
export async function profileErrorMessage(error: unknown): Promise<string> {
  const context = error && typeof error === "object" ? (error as { context?: unknown }).context : undefined;
  if (context instanceof Response) {
    try {
      const body = await context.clone().json() as { error?: { code?: unknown; message?: unknown } };
      if (body?.error?.code === "INVALID_PROFILE" && typeof body.error.message === "string") return body.error.message;
    } catch { /* corpo ausente ou não JSON: usa a mensagem genérica */ }
    if (context.status === 401) return "Sua sessão expirou. Entre novamente para atualizar seu nome.";
    if (context.status === 404) return "Perfil não encontrado. Entre novamente para atualizar seu nome.";
    return GENERIC_PROFILE_ERROR;
  }
  const message = error instanceof Error ? error.message.toLowerCase() : "";
  if (message.includes("failed to fetch") || message.includes("network") || message.includes("relay")) {
    return "Sem conexão com o servidor. Verifique sua internet; seu nome não foi alterado.";
  }
  return GENERIC_PROFILE_ERROR;
}

/** Atualiza o nome do perfil via minha-conta e devolve o nome confirmado; lança Error com mensagem pronta para a interface. */
export async function requestProfileNameUpdate(invoke: InvokeFunction, displayName: string | null): Promise<ProfileNameResult> {
  let response: { data: unknown; error: unknown };
  try {
    response = await invoke(PROFILE_FUNCTION, { body: { action: "atualizar", display_name: displayName } });
  } catch (error) {
    throw new Error(await profileErrorMessage(error));
  }
  if (response.error) throw new Error(await profileErrorMessage(response.error));
  return parseProfileResponse(response.data);
}

export const DELETE_ACCOUNT_CONFIRMATION = "EXCLUIR_CONTA";

/** O botão de confirmar só habilita com EXCLUIR_CONTA digitado exatamente (espaços nas pontas são ignorados). */
export function isDeleteAccountConfirmed(value: string): boolean {
  return value.trim() === DELETE_ACCOUNT_CONFIRMATION;
}
