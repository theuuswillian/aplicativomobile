import { describe, expect, it } from "vitest";
import { brMonthToIso, brToIso, dateValidationMessage, isoMonthToBR, isoToBR, maskDateBR, maskMonthBR, monthValidationMessage } from "../src/lib/date-input";

describe("campos de data em pt-BR (dd/mm/aaaa)", () => {
  it("converte ISO ↔ texto brasileiro", () => {
    expect(isoToBR("2026-11-29")).toBe("29/11/2026");
    expect(isoToBR("")).toBe("");
    expect(isoToBR("29/11/2026")).toBe("");
    expect(brToIso("29/11/2026")).toBe("2026-11-29");
    expect(brToIso("01/01/1900")).toBe("1900-01-01");
  });

  it("aplica a máscara enquanto digita, ignorando letras e excesso", () => {
    expect(maskDateBR("2")).toBe("2");
    expect(maskDateBR("291")).toBe("29/1");
    expect(maskDateBR("29112026")).toBe("29/11/2026");
    expect(maskDateBR("29/11/2026999")).toBe("29/11/2026");
    expect(maskDateBR("ab29c11d2026")).toBe("29/11/2026");
  });

  it("recusa datas incompletas, inexistentes ou fora de 1900–2100", () => {
    expect(brToIso("29/11/26")).toBeNull();
    expect(brToIso("31/02/2026")).toBeNull();
    expect(brToIso("29/02/2027")).toBeNull();
    expect(brToIso("29/02/2028")).toBe("2028-02-29");
    expect(brToIso("00/10/2026")).toBeNull();
    expect(brToIso("10/13/2026")).toBeNull();
    expect(brToIso("10/10/1899")).toBeNull();
    expect(brToIso("10/10/2101")).toBeNull();
  });

  it("explica em português o que falta ou o que está errado", () => {
    expect(dateValidationMessage("", {})).toBe("");
    expect(dateValidationMessage("", { required: true })).toBe("Informe a data no formato dd/mm/aaaa.");
    expect(dateValidationMessage("29/11", {})).toBe("Complete a data no formato dd/mm/aaaa.");
    expect(dateValidationMessage("31/02/2026", {})).toBe("Data inválida.");
    expect(dateValidationMessage("01/11/2026", { min: "2026-11-10" })).toBe("Escolha uma data a partir de 10/11/2026.");
    expect(dateValidationMessage("20/11/2026", { max: "2026-11-10" })).toBe("Escolha uma data até 10/11/2026.");
    expect(dateValidationMessage("10/11/2026", { required: true, min: "2026-11-10", max: "2026-11-10" })).toBe("");
  });
});

describe("campos de mês em pt-BR (mm/aaaa)", () => {
  it("converte e mascara", () => {
    expect(isoMonthToBR("2027-05")).toBe("05/2027");
    expect(isoMonthToBR("2027-05-01")).toBe("");
    expect(maskMonthBR("052027")).toBe("05/2027");
    expect(maskMonthBR("05")).toBe("05");
    expect(brMonthToIso("05/2027")).toBe("2027-05");
    expect(brMonthToIso("13/2027")).toBeNull();
    expect(brMonthToIso("5/2027")).toBeNull();
  });

  it("valida obrigatório, incompleto e limites", () => {
    expect(monthValidationMessage("", { required: true })).toBe("Informe o mês no formato mm/aaaa.");
    expect(monthValidationMessage("05/20", {})).toBe("Complete o mês no formato mm/aaaa.");
    expect(monthValidationMessage("13/2027", {})).toBe("Mês inválido.");
    expect(monthValidationMessage("01/2026", { min: "2026-03" })).toBe("Escolha um mês a partir de 03/2026.");
    expect(monthValidationMessage("05/2027", { max: "2027-04" })).toBe("Escolha um mês até 04/2027.");
    expect(monthValidationMessage("04/2027", {})).toBe("");
  });
});
