// Regras puras de "Apagar todos os dados": confirmação, chamada à Edge Function
// apagar-dados, leitura da resposta e mensagens. Sem React, para ser testável.

export const RESET_CONFIRMATION = "APAGAR";
export const RESET_FUNCTION = "apagar-dados";

/** O que o reset apaga, na linguagem da interface. */
export const RESET_DELETED_ITEMS: readonly string[] = [
  "Contas, cartões, faturas e parcelas",
  "Lançamentos, recorrências e comprovantes",
  "Categorias e orçamentos (as categorias padrão voltam)",
  "Metas, metas de renda, valores a receber e horas extras",
  "Investimentos, proventos e alertas do Radar",
  "Importações e lançamentos pendentes do WhatsApp",
];

/** O que continua depois do reset. */
export const RESET_KEPT_ITEMS: readonly string[] = [
  "Seu login, e-mail e senha",
  "Perfil e preferências, como o tema",
  "Vínculo do WhatsApp e notificações",
];

export type ResetResult = { removedReceipts: number; pendingReceipts: number };

export type ResetNotice = { tone: "success" | "warning"; message: string; description?: string };

/** O botão de confirmar só habilita com APAGAR digitado exatamente (espaços nas pontas são ignorados). */
export function isResetConfirmed(value: string): boolean {
  return value.trim() === RESET_CONFIRMATION;
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

/** Valida a resposta da Edge Function; qualquer formato inesperado é tratado como falha. */
export function parseResetResponse(payload: unknown): ResetResult {
  const data = payload && typeof payload === "object" ? (payload as { data?: unknown }).data : undefined;
  if (!data || typeof data !== "object") throw new Error("O servidor não confirmou a remoção dos dados.");
  const { reset, removed_receipts: removed, pending_receipts: pending } = data as Record<string, unknown>;
  if (reset !== true || !isCount(removed) || !isCount(pending)) {
    throw new Error("O servidor não confirmou a remoção dos dados.");
  }
  return { removedReceipts: removed, pendingReceipts: pending };
}

const GENERIC_ERROR = "Não foi possível apagar seus dados agora. Tente novamente em instantes.";

/** Mensagem em português para uma falha da chamada; lê o corpo JSON da Edge Function quando existe. */
export async function resetErrorMessage(error: unknown): Promise<string> {
  const context = error && typeof error === "object" ? (error as { context?: unknown }).context : undefined;
  if (context instanceof Response) {
    try {
      const body = await context.clone().json() as { error?: { code?: unknown; message?: unknown } };
      if (body?.error?.code === "TOO_MANY_RECEIPTS" && typeof body.error.message === "string") return body.error.message;
      if (body?.error?.code === "CONFIRMATION_REQUIRED") return "Digite APAGAR para confirmar.";
    } catch { /* corpo ausente ou não JSON: usa a mensagem genérica */ }
    if (context.status === 401) return "Sua sessão expirou. Entre novamente para apagar os dados.";
    return GENERIC_ERROR;
  }
  const message = error instanceof Error ? error.message.toLowerCase() : "";
  if (message.includes("failed to fetch") || message.includes("network") || message.includes("relay")) {
    return "Sem conexão com o servidor. Verifique sua internet; seus dados não foram apagados.";
  }
  return GENERIC_ERROR;
}

export type InvokeFunction = (
  name: string,
  options: { body: Record<string, unknown> },
) => Promise<{ data: unknown; error: unknown }>;

/** Chama apagar-dados e devolve o resultado validado; lança Error com mensagem pronta para a interface. */
export async function requestDataReset(invoke: InvokeFunction): Promise<ResetResult> {
  let response: { data: unknown; error: unknown };
  try {
    response = await invoke(RESET_FUNCTION, { body: { confirmation: RESET_CONFIRMATION } });
  } catch (error) {
    throw new Error(await resetErrorMessage(error));
  }
  if (response.error) throw new Error(await resetErrorMessage(response.error));
  return parseResetResponse(response.data);
}

/** Aviso exibido depois do reset concluído. */
export function resetNotice(result: ResetResult): ResetNotice {
  if (result.pendingReceipts > 0) {
    const description = result.pendingReceipts === 1
      ? "1 arquivo de comprovante não pôde ser removido agora e continua guardado de forma privada. Para removê-lo, apague os dados de novo antes de cadastrar informações novas."
      : `${result.pendingReceipts} arquivos de comprovante não puderam ser removidos agora e continuam guardados de forma privada. Para removê-los, apague os dados de novo antes de cadastrar informações novas.`;
    return { tone: "warning", message: "Dados apagados, com uma pendência.", description };
  }
  return { tone: "success", message: "Dados apagados. Você pode recomeçar do zero." };
}
