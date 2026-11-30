import { describe, expect, it } from "vitest";
import { coreLoadMessage, optionalModuleHint } from "../src/lib/load-status";

describe("aviso de carregamento", () => {
  it("módulos opcionais não geram aviso global", () => {
    expect(coreLoadMessage([])).toBeNull();
  });
  it("dados essenciais geram uma frase curta em português, sem repetir itens", () => {
    expect(coreLoadMessage(["contas"])).toBe("Não conseguimos carregar contas. O restante continua disponível.");
    expect(coreLoadMessage(["contas", "lancamentos", "contas", "metas"])).toBe("Não conseguimos carregar contas, lançamentos e metas. O restante continua disponível.");
  });
  it("cada módulo opcional tem um aviso discreto e tranquilizador", () => {
    expect(optionalModuleHint("radar")).toMatch(/alertas continuam salvos/);
    expect(optionalModuleHint("whatsapp")).toMatch(/continua salvo/);
  });
});
