import { describe, expect, it } from "vitest";
import { getLegalDocument, LEGAL_DOCUMENTS } from "../src/features/auth/legal";

describe("conteúdo legal da tela de login", () => {
  it("tem termos de uso e política de privacidade com seções", () => {
    for (const id of ["termos", "privacidade"] as const) {
      const document = getLegalDocument(id);
      expect(document.id).toBe(id);
      expect(document.title.length).toBeGreaterThan(0);
      expect(document.intro.length).toBeGreaterThan(0);
      expect(document.sections.length).toBeGreaterThanOrEqual(4);
      for (const section of document.sections) {
        expect(section.heading.length).toBeGreaterThan(0);
        expect(section.paragraphs.length).toBeGreaterThan(0);
      }
    }
    expect(Object.keys(LEGAL_DOCUMENTS).sort()).toEqual(["privacidade", "termos"]);
  });

  it("cita a LGPD na política de privacidade", () => {
    const privacy = getLegalDocument("privacidade");
    const text = [privacy.intro, ...privacy.sections.flatMap((section) => [section.heading, ...section.paragraphs])].join(" ");
    expect(text).toContain("LGPD");
    expect(text).toContain("Lei nº 13.709/2018");
    expect(text).toContain("exclusão");
  });

  it("não usa termos proibidos pela política do repositório", () => {
    const text = Object.values(LEGAL_DOCUMENTS)
      .flatMap((document) => [document.intro, ...document.sections.flatMap((section) => [section.heading, ...section.paragraphs])])
      .join(" ");
    expect(text).not.toMatch(/pluggy/i);
    expect(text).not.toMatch(/mercado\s*pago|mercadopago/i);
    expect(text).not.toMatch(/\bbilling\b/i);
    expect(text).not.toMatch(/\bsubscription/i);
  });
});
