import { describe, expect, it, vi } from "vitest";
import {
  RESET_CONFIRMATION, RESET_DELETED_ITEMS, RESET_FUNCTION, RESET_KEPT_ITEMS,
  isResetConfirmed, parseResetResponse, requestDataReset, resetErrorMessage, resetNotice,
} from "../src/features/settings/reset-data";

const okPayload = { data: { reset: true, removed_receipts: 3, pending_receipts: 0 } };

function httpError(status: number, body: unknown) {
  return { message: "Edge Function returned a non-2xx status code", context: new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }) };
}

describe("confirmação de apagar dados", () => {
  it("exige APAGAR exatamente, ignorando só espaços nas pontas", () => {
    expect(RESET_CONFIRMATION).toBe("APAGAR");
    expect(isResetConfirmed("APAGAR")).toBe(true);
    expect(isResetConfirmed("  APAGAR ")).toBe(true);
    expect(isResetConfirmed("apagar")).toBe(false);
    expect(isResetConfirmed("APAGA")).toBe(false);
    expect(isResetConfirmed("APAGAR!")).toBe(false);
    expect(isResetConfirmed("")).toBe(false);
  });

  it("explica o que é apagado e o que continua", () => {
    expect(RESET_DELETED_ITEMS.join(" ")).toMatch(/Lançamentos/);
    expect(RESET_DELETED_ITEMS.join(" ")).toMatch(/Investimentos/);
    expect(RESET_KEPT_ITEMS.join(" ")).toMatch(/Login/);
    expect(RESET_KEPT_ITEMS.join(" ")).toMatch(/WhatsApp/);
  });
});

describe("resposta de apagar-dados", () => {
  it("aceita apenas a confirmação completa do servidor", () => {
    expect(parseResetResponse(okPayload)).toEqual({ removedReceipts: 3, pendingReceipts: 0 });
    expect(() => parseResetResponse({ data: { reset: false, removed_receipts: 0, pending_receipts: 0 } })).toThrow(/não confirmou/);
    expect(() => parseResetResponse({ data: { reset: true, removed_receipts: -1, pending_receipts: 0 } })).toThrow();
    expect(() => parseResetResponse({ data: { reset: true, removed_receipts: 1.5, pending_receipts: 0 } })).toThrow();
    expect(() => parseResetResponse({ data: { reset: true, removed_receipts: 1 } })).toThrow();
    expect(() => parseResetResponse(null)).toThrow();
    expect(() => parseResetResponse("ok")).toThrow();
  });
});

describe("chamada de apagar-dados", () => {
  it("envia a confirmação para a Edge Function e devolve o resultado", async () => {
    const invoke = vi.fn().mockResolvedValue({ data: okPayload, error: null });
    await expect(requestDataReset(invoke)).resolves.toEqual({ removedReceipts: 3, pendingReceipts: 0 });
    expect(invoke).toHaveBeenCalledWith(RESET_FUNCTION, { body: { confirmation: "APAGAR" } });
    expect(RESET_FUNCTION).toBe("apagar-dados");
  });

  it("traduz falhas do servidor e da rede em mensagens em português", async () => {
    await expect(requestDataReset(vi.fn().mockResolvedValue({ data: null, error: httpError(500, { error: { code: "INTERNAL_ERROR", message: "x" } }) })))
      .rejects.toThrow("Não foi possível apagar seus dados agora. Tente novamente em instantes.");
    await expect(requestDataReset(vi.fn().mockResolvedValue({ data: null, error: httpError(413, { error: { code: "TOO_MANY_RECEIPTS", message: "Há muitos comprovantes para apagar com segurança nesta operação." } }) })))
      .rejects.toThrow("Há muitos comprovantes para apagar com segurança nesta operação.");
    await expect(requestDataReset(vi.fn().mockResolvedValue({ data: null, error: httpError(401, { error: { code: "UNAUTHENTICATED" } }) })))
      .rejects.toThrow(/sessão expirou/);
    await expect(requestDataReset(vi.fn().mockRejectedValue(new TypeError("Failed to fetch"))))
      .rejects.toThrow(/Sem conexão.*não foram apagados/);
    await expect(requestDataReset(vi.fn().mockResolvedValue({ data: { data: { reset: true } }, error: null })))
      .rejects.toThrow(/não confirmou/);
  });

  it("usa a mensagem genérica quando o corpo do erro não é JSON", async () => {
    const error = { context: new Response("falha", { status: 502 }) };
    await expect(resetErrorMessage(error)).resolves.toBe("Não foi possível apagar seus dados agora. Tente novamente em instantes.");
    await expect(resetErrorMessage(httpError(400, { error: { code: "CONFIRMATION_REQUIRED" } }))).resolves.toBe("Digite APAGAR para confirmar.");
    await expect(resetErrorMessage("??")).resolves.toMatch(/Não foi possível/);
  });
});

describe("aviso depois de apagar", () => {
  it("confirma o recomeço do zero", () => {
    expect(resetNotice({ removedReceipts: 2, pendingReceipts: 0 })).toEqual({ tone: "success", message: "Dados apagados. Você pode recomeçar do zero." });
  });

  it("avisa sobre comprovantes que ficaram pendentes, no singular e no plural", () => {
    const one = resetNotice({ removedReceipts: 1, pendingReceipts: 1 });
    expect(one.tone).toBe("warning");
    expect(one.description).toMatch(/^1 arquivo de comprovante não pôde ser removido/);
    const many = resetNotice({ removedReceipts: 0, pendingReceipts: 4 });
    expect(many.description).toMatch(/^4 arquivos de comprovante não puderam ser removidos/);
  });
});
