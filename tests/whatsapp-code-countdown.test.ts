import { describe, expect, it } from "vitest";
import { formatCountdown } from "../src/features/connections/WhatsappCodeCountdown";

// Contador do código de 6 dígitos de vinculação do WhatsApp: o código expira
// em 10 minutos e a tela mostra quanto tempo resta.

describe("formatCountdown — mm:ss do código de vinculação", () => {
  it("formata minutos e segundos com dois dígitos", () => {
    expect(formatCountdown(600_000)).toBe("10:00");
    expect(formatCountdown(599_000)).toBe("09:59");
    expect(formatCountdown(61_500)).toBe("01:01");
    expect(formatCountdown(5_000)).toBe("00:05");
  });

  it("zera quando o tempo acaba ou é negativo", () => {
    expect(formatCountdown(0)).toBe("00:00");
    expect(formatCountdown(-1_000)).toBe("00:00");
  });
});
