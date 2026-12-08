import { describe, expect, it, vi } from "vitest";
import {
  DELETE_ACCOUNT_CONFIRMATION,
  MAX_DISPLAY_NAME_LENGTH,
  PROFILE_FUNCTION,
  THEME_OPTIONS,
  effectiveThemeLabel,
  isDeleteAccountConfirmed,
  normalizeDisplayName,
  parseProfileResponse,
  parseThemePreference,
  profileErrorMessage,
  requestProfileNameUpdate,
  resolveEffectiveTheme,
} from "../src/features/settings/settings";

function httpError(status: number, body: unknown) {
  return { message: "Edge Function returned a non-2xx status code", context: new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }) };
}

describe("preferência de tema", () => {
  it("aceita claro, escuro e sistema, e volta para o escuro com valor desconhecido", () => {
    expect(parseThemePreference("light")).toBe("light");
    expect(parseThemePreference("dark")).toBe("dark");
    expect(parseThemePreference("system")).toBe("system");
    expect(parseThemePreference("auto")).toBe("dark");
    expect(parseThemePreference(null)).toBe("dark");
    expect(parseThemePreference(undefined)).toBe("dark");
  });

  it("oferece as três opções na ordem exibida", () => {
    expect(THEME_OPTIONS.map((option) => option.value)).toEqual(["light", "dark", "system"]);
    expect(THEME_OPTIONS.map((option) => option.label)).toEqual(["Claro", "Escuro", "Sistema"]);
  });

  it("resolve o tema do sistema para o tema do aparelho", () => {
    expect(resolveEffectiveTheme("light", true)).toBe("light");
    expect(resolveEffectiveTheme("dark", false)).toBe("dark");
    expect(resolveEffectiveTheme("system", true)).toBe("dark");
    expect(resolveEffectiveTheme("system", false)).toBe("light");
    expect(effectiveThemeLabel("dark")).toBe("escuro");
    expect(effectiveThemeLabel("light")).toBe("claro");
  });
});

describe("nome do perfil", () => {
  it("remove espaços nas pontas e aceita vazio para limpar o nome", () => {
    expect(normalizeDisplayName("  Ana  ")).toEqual({ ok: true, value: "Ana" });
    expect(normalizeDisplayName("   ")).toEqual({ ok: true, value: null });
    expect(normalizeDisplayName("")).toEqual({ ok: true, value: null });
    expect(normalizeDisplayName("Ana Exemplo")).toEqual({ ok: true, value: "Ana Exemplo" });
  });

  it("rejeita texto com mais de 80 caracteres e valores que não são texto", () => {
    expect(MAX_DISPLAY_NAME_LENGTH).toBe(80);
    expect(normalizeDisplayName("x".repeat(80))).toEqual({ ok: true, value: "x".repeat(80) });
    expect(normalizeDisplayName("x".repeat(81))).toEqual({ ok: false });
    expect(normalizeDisplayName(42)).toEqual({ ok: false });
    expect(normalizeDisplayName(null)).toEqual({ ok: false });
  });
});

describe("confirmação de exclusão de conta", () => {
  it("exige EXCLUIR_CONTA exatamente, ignorando só espaços nas pontas", () => {
    expect(DELETE_ACCOUNT_CONFIRMATION).toBe("EXCLUIR_CONTA");
    expect(isDeleteAccountConfirmed("EXCLUIR_CONTA")).toBe(true);
    expect(isDeleteAccountConfirmed("  EXCLUIR_CONTA ")).toBe(true);
    expect(isDeleteAccountConfirmed("excluir_conta")).toBe(false);
    expect(isDeleteAccountConfirmed("EXCLUIR_CONT")).toBe(false);
    expect(isDeleteAccountConfirmed("EXCLUIR_CONTA!")).toBe(false);
    expect(isDeleteAccountConfirmed("")).toBe(false);
  });
});

describe("resposta de minha-conta", () => {
  it("aceita apenas o perfil confirmado pelo servidor", () => {
    expect(parseProfileResponse({ data: { profile: { id: "1", display_name: "Ana" } } })).toEqual({ displayName: "Ana" });
    expect(parseProfileResponse({ data: { profile: { id: "1", display_name: null } } })).toEqual({ displayName: null });
    expect(() => parseProfileResponse({ data: {} })).toThrow(/não confirmou/);
    expect(() => parseProfileResponse({ data: { profile: { id: "1" } } })).toThrow(/não confirmou/);
    expect(() => parseProfileResponse({ data: { profile: { id: "1", display_name: 42 } } })).toThrow();
    expect(() => parseProfileResponse(null)).toThrow();
    expect(() => parseProfileResponse("ok")).toThrow();
  });
});

describe("chamada de minha-conta", () => {
  it("envia o nome para a Edge Function e devolve o nome confirmado", async () => {
    const invoke = vi.fn().mockResolvedValue({ data: { data: { profile: { id: "1", display_name: "Ana" } } }, error: null });
    await expect(requestProfileNameUpdate(invoke, "Ana")).resolves.toEqual({ displayName: "Ana" });
    expect(invoke).toHaveBeenCalledWith(PROFILE_FUNCTION, { body: { action: "atualizar", display_name: "Ana" } });
    expect(PROFILE_FUNCTION).toBe("minha-conta");
  });

  it("envia null para limpar o nome", async () => {
    const invoke = vi.fn().mockResolvedValue({ data: { data: { profile: { id: "1", display_name: null } } }, error: null });
    await expect(requestProfileNameUpdate(invoke, null)).resolves.toEqual({ displayName: null });
    expect(invoke).toHaveBeenCalledWith(PROFILE_FUNCTION, { body: { action: "atualizar", display_name: null } });
  });

  it("traduz falhas do servidor e da rede em mensagens em português", async () => {
    await expect(requestProfileNameUpdate(vi.fn().mockResolvedValue({ data: null, error: httpError(500, { error: { code: "INTERNAL_ERROR", message: "x" } }) }), "Ana"))
      .rejects.toThrow("Não foi possível atualizar seu nome agora. Tente novamente em instantes.");
    await expect(requestProfileNameUpdate(vi.fn().mockResolvedValue({ data: null, error: httpError(400, { error: { code: "INVALID_PROFILE", message: "O nome deve ser um texto com até 80 caracteres." } }) }), "Ana"))
      .rejects.toThrow("O nome deve ser um texto com até 80 caracteres.");
    await expect(requestProfileNameUpdate(vi.fn().mockResolvedValue({ data: null, error: httpError(401, { error: { code: "UNAUTHENTICATED" } }) }), "Ana"))
      .rejects.toThrow(/sessão expirou/);
    await expect(requestProfileNameUpdate(vi.fn().mockRejectedValue(new TypeError("Failed to fetch")), "Ana"))
      .rejects.toThrow(/Sem conexão.*não foi alterado/);
    await expect(profileErrorMessage(httpError(404, { error: { code: "PROFILE_NOT_FOUND" } })))
      .resolves.toMatch(/Perfil não encontrado/);
  });
});
