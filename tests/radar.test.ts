import { describe, expect, it } from "vitest";
import {
  evaluateRadarAlert,
  type RadarEvaluationAlert,
  type RadarQuote,
} from "../supabase/functions/_shared/radar-evaluation";
import {
  isRadarAlertId,
  validateRadarAlertInput,
  validateRadarAlertPatch,
} from "../supabase/functions/_shared/radar-validation";

// Regras de domínio do Radar, espelhadas em supabase/functions/_shared/radar-evaluation.ts
// e radar-validation.ts (usadas por radar-alertas e radar-worker). O worker avalia uma
// página de até 20 alertas por execução; estes testes cobrem a avaliação em si.

const NOW = Date.parse("2026-12-06T12:00:00Z");

function alert(overrides: Partial<RadarEvaluationAlert> = {}): RadarEvaluationAlert {
  return {
    id: "alert-1",
    generation: 1,
    asset_class: "stock",
    symbol: "PETR4",
    condition_type: "above",
    threshold: 40,
    ...overrides,
  };
}

function quote(overrides: Partial<RadarQuote> = {}): RadarQuote {
  return {
    symbol: "PETR4",
    price: 42,
    asset_class: "stock",
    source: "brapi",
    saved_at: "2026-12-06T11:50:00Z",
    ...overrides,
  };
}

describe("evaluateRadarAlert — condições de disparo", () => {
  it("dispara 'above' quando o preço atinge o limite, inclusive na igualdade", () => {
    expect(evaluateRadarAlert(alert(), quote(), NOW)).toEqual({
      shouldFire: true,
      price: 42,
      reason: "above",
    });
    expect(evaluateRadarAlert(alert(), quote({ price: 40 }), NOW).shouldFire).toBe(true);
    expect(evaluateRadarAlert(alert(), quote({ price: 39.99 }), NOW)).toEqual({
      shouldFire: false,
      price: 39.99,
      reason: "not_triggered",
    });
  });

  it("dispara 'below' quando o preço cai até o limite, inclusive na igualdade", () => {
    const below = alert({ condition_type: "below", threshold: 40 });
    expect(evaluateRadarAlert(below, quote({ price: 40 }), NOW).shouldFire).toBe(true);
    expect(evaluateRadarAlert(below, quote({ price: 40.01 }), NOW).shouldFire).toBe(false);
  });

  it("dispara 'daily_drop' quando a queda desde o fechamento anterior atinge o percentual", () => {
    const drop = alert({ condition_type: "daily_drop", threshold: 10 });
    const fired = evaluateRadarAlert(
      drop,
      quote({ price: 90, previous_close: 100 }),
      NOW,
    );
    expect(fired).toEqual({ shouldFire: true, price: 90, reason: "daily_drop" });
    expect(
      evaluateRadarAlert(drop, quote({ price: 91, previous_close: 100 }), NOW).shouldFire,
    ).toBe(false);
  });

  it("rejeita 'daily_drop' sem fechamento anterior válido", () => {
    const drop = alert({ condition_type: "daily_drop", threshold: 5 });
    expect(evaluateRadarAlert(drop, quote({ price: 90 }), NOW)).toEqual({
      shouldFire: false,
      price: 90,
      reason: "invalid_quote",
    });
    expect(
      evaluateRadarAlert(drop, quote({ price: 90, previous_close: 0 }), NOW).reason,
    ).toBe("invalid_quote");
  });

  it("compara símbolos sem diferenciar maiúsculas de minúsculas", () => {
    expect(evaluateRadarAlert(alert(), quote({ symbol: "petr4" }), NOW).shouldFire).toBe(true);
    expect(evaluateRadarAlert(alert(), quote({ symbol: "VALE3" }), NOW)).toEqual({
      shouldFire: false,
      price: null,
      reason: "invalid_quote",
    });
  });
});

describe("evaluateRadarAlert — frescor e validade da cotação", () => {
  it("rejeita cotação ausente, sem preço válido ou sem fonte declarada", () => {
    expect(evaluateRadarAlert(alert(), null, NOW)).toEqual({
      shouldFire: false,
      price: null,
      reason: "invalid_quote",
    });
    expect(evaluateRadarAlert(alert(), quote({ price: 0 }), NOW).reason).toBe("invalid_quote");
    expect(evaluateRadarAlert(alert(), quote({ price: "sem-cotacao" }), NOW).reason).toBe(
      "invalid_quote",
    );
    expect(evaluateRadarAlert(alert(), quote({ source: "  " }), NOW).reason).toBe(
      "invalid_quote",
    );
    expect(evaluateRadarAlert(alert(), quote({ source: "x".repeat(81) }), NOW).reason).toBe(
      "invalid_quote",
    );
    expect(evaluateRadarAlert(alert({ threshold: 0 }), quote(), NOW).reason).toBe(
      "invalid_quote",
    );
  });

  it("não dispara quando a classe do ativo da cotação difere da do alerta", () => {
    expect(evaluateRadarAlert(alert(), quote({ asset_class: "fii" }), NOW)).toEqual({
      shouldFire: false,
      price: null,
      reason: "asset_mismatch",
    });
    // Cotação sem classe declarada também não casa com o alerta.
    expect(evaluateRadarAlert(alert(), quote({ asset_class: undefined }), NOW).reason).toBe(
      "asset_mismatch",
    );
  });

  it("considera a cotação obsoleta após 45 minutos para ações e 15 para cripto", () => {
    const stockStale = evaluateRadarAlert(alert(), quote({ saved_at: "2026-12-06T11:14:00Z" }), NOW);
    expect(stockStale).toEqual({ shouldFire: false, price: 42, reason: "stale_quote" });
    const stockFresh = evaluateRadarAlert(alert(), quote({ saved_at: "2026-12-06T11:16:00Z" }), NOW);
    expect(stockFresh.shouldFire).toBe(true);

    const cryptoAlert = alert({ asset_class: "crypto", symbol: "BTC" });
    const cryptoQuote = quote({
      symbol: "BTC",
      asset_class: "crypto",
      saved_at: "2026-12-06T11:44:00Z",
    });
    expect(evaluateRadarAlert(cryptoAlert, cryptoQuote, NOW).reason).toBe("stale_quote");
    expect(
      evaluateRadarAlert(
        cryptoAlert,
        { ...cryptoQuote, saved_at: "2026-12-06T11:46:00Z" },
        NOW,
      ).shouldFire,
    ).toBe(true);
  });

  it("rejeita cotação do futuro além da tolerância de 2 minutos e prefere observed_at", () => {
    expect(
      evaluateRadarAlert(alert(), quote({ observed_at: "2026-12-06T12:05:00Z" }), NOW).reason,
    ).toBe("stale_quote");
    // observed_at recente prevalece sobre saved_at antigo.
    expect(
      evaluateRadarAlert(
        alert(),
        quote({ saved_at: "2026-12-06T10:00:00Z", observed_at: "2026-12-06T11:55:00Z" }),
        NOW,
      ).shouldFire,
    ).toBe(true);
    expect(
      evaluateRadarAlert(alert(), quote({ saved_at: "não-é-data" }), NOW).reason,
    ).toBe("stale_quote");
  });
});

describe("validateRadarAlertInput — criação de alertas", () => {
  const valid = {
    asset_class: "fii",
    symbol: "MXRF11",
    provider_asset_id: "mxrf11",
    condition_type: "above",
    threshold: 10.5,
  };

  it("aceita um alerta válido e normaliza provider_asset_id ausente para null", () => {
    expect(validateRadarAlertInput(valid)).toEqual({ ok: true, value: valid });
    const withoutProvider = {
      asset_class: "fii" as const,
      symbol: "MXRF11",
      condition_type: "above" as const,
      threshold: 10.5,
    };
    expect(validateRadarAlertInput(withoutProvider)).toEqual({
      ok: true,
      value: { ...valid, provider_asset_id: null },
    });
  });

  it("rejeita classe, símbolo, condição ou limite fora das regras", () => {
    expect(validateRadarAlertInput({ ...valid, asset_class: "bond" })).toEqual({ ok: false });
    expect(validateRadarAlertInput({ ...valid, symbol: "mxrf11" })).toEqual({ ok: false });
    expect(validateRadarAlertInput({ ...valid, symbol: "X".repeat(33) })).toEqual({ ok: false });
    expect(validateRadarAlertInput({ ...valid, condition_type: "crosses" })).toEqual({
      ok: false,
    });
    expect(validateRadarAlertInput({ ...valid, threshold: 0 })).toEqual({ ok: false });
    expect(validateRadarAlertInput({ ...valid, threshold: 1_000_000_001 })).toEqual({
      ok: false,
    });
    expect(validateRadarAlertInput({ ...valid, provider_asset_id: "com espaço" })).toEqual({
      ok: false,
    });
    expect(validateRadarAlertInput({ ...valid, extra: true })).toEqual({ ok: false });
    expect(validateRadarAlertInput(null)).toEqual({ ok: false });
    expect(validateRadarAlertInput([])).toEqual({ ok: false });
  });

  it("limita o limite de queda diária a 100%", () => {
    const drop = { ...valid, condition_type: "daily_drop", threshold: 100 };
    expect(validateRadarAlertInput(drop).ok).toBe(true);
    expect(validateRadarAlertInput({ ...drop, threshold: 100.01 }).ok).toBe(false);
  });
});

describe("validateRadarAlertPatch — edição de alertas", () => {
  it("aceita edição parcial e rejeita patch vazio ou com chave desconhecida", () => {
    expect(validateRadarAlertPatch({ threshold: 50 })).toEqual({
      ok: true,
      value: { threshold: 50 },
    });
    expect(validateRadarAlertPatch({})).toEqual({ ok: false });
    expect(validateRadarAlertPatch({ asset_class: "fii" })).toEqual({ ok: false });
    expect(validateRadarAlertPatch({ symbol: "vale3" })).toEqual({ ok: false });
  });

  it("valida o limite contra a condição do próprio patch", () => {
    expect(
      validateRadarAlertPatch({ condition_type: "daily_drop", threshold: 150 }),
    ).toEqual({ ok: false });
    expect(validateRadarAlertPatch({ condition_type: "daily_drop", threshold: 15 })).toEqual({
      ok: true,
      value: { condition_type: "daily_drop", threshold: 15 },
    });
    // Sem condição no patch, o limite é validado como preço ("above").
    expect(validateRadarAlertPatch({ threshold: 150 }).ok).toBe(true);
  });
});

describe("isRadarAlertId", () => {
  it("aceita UUID válido e rejeita outros formatos", () => {
    expect(isRadarAlertId("123e4567-e89b-42d3-a456-426614174000")).toBe(true);
    expect(isRadarAlertId("123e4567-e89b-92d3-a456-426614174000")).toBe(false);
    expect(isRadarAlertId("não-é-uuid")).toBe(false);
    expect(isRadarAlertId(42)).toBe(false);
  });
});
