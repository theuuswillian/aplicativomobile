import { describe, expect, it } from "vitest";
import { formatBrlInput, parseBrlAmount, receiptAmountToBrlInput } from "../src/lib/money";

describe("valor do rascunho do comprovante", () => {
  it("converte o decimal extraído para o formato de digitação brasileiro", () => {
    expect(receiptAmountToBrlInput("1234.5")).toBe("1.234,50");
    expect(receiptAmountToBrlInput("89.90")).toBe("89,90");
    expect(receiptAmountToBrlInput("7")).toBe("7,00");
  });

  it("deixa vazio (nunca zero) quando o valor não é legível", () => {
    for (const value of [null, undefined, "", "  ", "abc", "1,234.56.7", "0", "0.00", "-5.00"]) {
      expect(receiptAmountToBrlInput(value), String(value)).toBe("");
    }
  });

  it("a máscara de digitação e a gravação preservam os centavos", () => {
    const typed = formatBrlInput(receiptAmountToBrlInput("1234.56") + "7");
    expect(typed).toBe("12.345,67");
    expect(parseBrlAmount(typed)).toBe("12345.67");
    expect(parseBrlAmount(receiptAmountToBrlInput("1234.56"))).toBe("1234.56");
  });
});
