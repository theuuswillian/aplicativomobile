import { describe, expect, it } from "vitest";
import { authErrorMessage, errorMessage } from "../src/lib/errors";

const GENERIC = "Não foi possível concluir a operação. Tente novamente.";

describe("errorMessage sanitization", () => {
  it("replaces raw Supabase/PostgREST messages with a generic message", () => {
    expect(errorMessage(new Error("new row violates row-level security policy for table \"transactions\""))).toBe(GENERIC);
    expect(errorMessage(new Error("duplicate key value violates unique constraint \"transactions_pkey\""))).toBe(GENERIC);
    expect(errorMessage({ message: "PGRST116: The result contains 0 rows", code: "PGRST116" })).toBe(GENERIC);
    expect(errorMessage(new Error("JWT expired"))).toBe(GENERIC);
    expect(errorMessage(new Error("permission denied for table accounts"))).toBe(GENERIC);
  });

  it("translates network failures instead of leaking the raw error", () => {
    expect(errorMessage(new Error("Failed to fetch"))).toBe("Sem conexão com o servidor. Verifique sua internet e tente novamente.");
    expect(errorMessage(new TypeError("Network request failed"))).toBe("Sem conexão com o servidor. Verifique sua internet e tente novamente.");
  });

  it("keeps the applications own user-facing messages untouched", () => {
    expect(errorMessage(new Error("Valor monetário inválido"))).toBe("Valor monetário inválido");
    expect(errorMessage(new Error("A meta precisa ter valor-alvo positivo."))).toBe("A meta precisa ter valor-alvo positivo.");
  });

  it("returns the generic message for unknown or empty errors", () => {
    expect(errorMessage(undefined)).toBe(GENERIC);
    expect(errorMessage({})).toBe(GENERIC);
    expect(errorMessage(new Error(""))).toBe(GENERIC);
  });
});

describe("authErrorMessage", () => {
  it("still translates the common Supabase Auth messages", () => {
    expect(authErrorMessage(new Error("Invalid login credentials"))).toContain("E-mail ou senha incorretos");
    expect(authErrorMessage(new Error("Email not confirmed"))).toContain("ainda não foi confirmado");
    expect(authErrorMessage(new Error("User already registered"))).toContain("Já existe uma conta");
    expect(authErrorMessage(new Error("Failed to fetch"))).toContain("Sem conexão");
  });
});
