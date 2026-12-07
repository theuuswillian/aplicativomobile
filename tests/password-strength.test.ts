import { describe, expect, it } from "vitest";
import { assessPasswordStrength } from "../src/lib/password-strength";

describe("assessPasswordStrength", () => {
  it("rejeita senhas com menos de 8 caracteres", () => {
    expect(assessPasswordStrength("abc123")).toEqual({
      score: 0,
      label: "Muito fraca",
      hint: "Use pelo menos 8 caracteres.",
    });
    expect(assessPasswordStrength("")).toEqual({
      score: 0,
      label: "Muito fraca",
      hint: "Use pelo menos 8 caracteres.",
    });
  });

  it("classifica senha longa só com minúsculas como boa", () => {
    const result = assessPasswordStrength("senhasimples");
    expect(result.score).toBe(2);
    expect(result.label).toBe("Boa");
  });

  it("classifica senha de 8 caracteres só com minúsculas como fraca", () => {
    const result = assessPasswordStrength("abcdefgh");
    expect(result.score).toBe(1);
    expect(result.label).toBe("Fraca");
  });

  it("sobe o nível com mistura de maiúsculas, números e símbolos", () => {
    expect(assessPasswordStrength("Senha123").score).toBe(3);
    expect(assessPasswordStrength("Senha123").label).toBe("Forte");
    expect(assessPasswordStrength("Senha123!").score).toBe(4);
    expect(assessPasswordStrength("Senha123!").label).toBe("Muito forte");
  });

  it("classifica senha longa e variada como muito forte", () => {
    const result = assessPasswordStrength("Viagem-2026-Segura!");
    expect(result.score).toBe(4);
    expect(result.label).toBe("Muito forte");
  });

  it("mantém o placar dentro de 0 a 4", () => {
    for (const password of ["a", "abcdefgh", "Abcdefg1", "Abcdefg1!", "Senha-muito-longa-123!"]) {
      const { score } = assessPasswordStrength(password);
      expect(score).toBeGreaterThanOrEqual(0);
      expect(score).toBeLessThanOrEqual(4);
    }
  });
});
