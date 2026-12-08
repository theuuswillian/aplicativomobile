import { describe, expect, it } from "vitest";
import { alertPriceStatus, assetCurrentValue, buildAssetPosition, groupAssetsByClass, summarizePortfolio } from "../src/features/investments/portfolio-cards";
import type { IncomeEventRow, InvestmentAssetRow, RadarAlert } from "../src/types/app";
import type { InvestmentSummary } from "../src/domain/investments";

function summary(overrides: Partial<InvestmentSummary> = {}): InvestmentSummary {
  return { quantity: 0, costBasisCents: 0, averageCostCents: 0, realizedProfitCents: 0, dividendsReceivedCents: 0, error: null, ...overrides };
}

function asset(overrides: Partial<InvestmentAssetRow> = {}): InvestmentAssetRow {
  return { id: "a1", symbol: "PETR4", name: "Petrobras PN", asset_class: "stock", currency: "BRL", current_price: null, price_as_of: null, price_source: null, metadata: {}, ...overrides };
}

function incomeEvent(overrides: Partial<IncomeEventRow> = {}): IncomeEventRow {
  return { id: "e1", asset_id: "a1", event_type: "dividend", reference_date: "2026-06-01", payment_date: "2026-06-10", announced_amount: "100.00", received_amount: "100.00", status: "received", ...overrides };
}

function alert(overrides: Partial<RadarAlert> = {}): RadarAlert {
  return { id: "r1", asset_class: "stock", symbol: "PETR4", condition_type: "above", threshold: 50, generation: 1, is_enabled: true, ...overrides };
}

describe("valor atual do ativo", () => {
  it("usa quantidade × preço de referência quando há preço", () => {
    expect(assetCurrentValue(asset({ current_price: "38.50" }), summary({ quantity: 100, costBasisCents: 350000 }))).toEqual({ value: 3850, estimated: false });
  });

  it("usa o custo investido e marca estimado quando não há preço", () => {
    expect(assetCurrentValue(asset(), summary({ quantity: 100, costBasisCents: 350000 }))).toEqual({ value: 3500, estimated: true });
  });

  it("ignora preço zero ou negativo e volta para o custo", () => {
    expect(assetCurrentValue(asset({ current_price: "0" }), summary({ quantity: 10, costBasisCents: 10000 }))).toEqual({ value: 100, estimated: true });
  });

  it("vale zero sem posição", () => {
    expect(assetCurrentValue(asset({ current_price: "38.50" }), summary({ quantity: 0, costBasisCents: 0 }))).toEqual({ value: 0, estimated: false });
  });
});

describe("posição e rentabilidade por ativo", () => {
  it("calcula valorização em valor e % do custo", () => {
    const position = buildAssetPosition(asset({ current_price: "38.50" }), summary({ quantity: 100, costBasisCents: 350000, realizedProfitCents: 20000 }), [incomeEvent()]);
    expect(position.currentValue).toBe(3850);
    expect(position.cost).toBe(3500);
    expect(position.gain).toBe(350);
    expect(position.gainPercent).toBeCloseTo(10, 10);
    expect(position.dividends).toBe(100);
    expect(position.estimated).toBe(false);
  });

  it("não calcula % quando o custo é zero", () => {
    const position = buildAssetPosition(asset({ current_price: "10" }), summary({ quantity: 5, costBasisCents: 0 }), []);
    expect(position.gain).toBe(50);
    expect(position.gainPercent).toBeNull();
  });

  it("soma só os proventos recebidos, não os anunciados", () => {
    const position = buildAssetPosition(asset(), summary({ quantity: 1, costBasisCents: 10000 }), [
      incomeEvent({ id: "e1", received_amount: "100.00", status: "received" }),
      incomeEvent({ id: "e2", announced_amount: "50.00", received_amount: "0.00", status: "announced" }),
    ]);
    expect(position.dividends).toBe(100);
  });

  it("calcula o rendimento acumulado: valorização + recebidos + realizado", () => {
    const position = buildAssetPosition(asset({ current_price: "38.50" }), summary({ quantity: 100, costBasisCents: 350000, realizedProfitCents: 20000 }), [incomeEvent()]);
    expect(position.accruedYield).toBe(650);
    expect(position.accruedYieldPercent).toBeCloseTo(18.57, 2);
    expect(position.estimated).toBe(false);
  });

  it("não conta amortização recebida como rendimento", () => {
    const position = buildAssetPosition(asset({ current_price: "10.00" }), summary({ quantity: 10, costBasisCents: 10000 }), [
      incomeEvent({ id: "e1", event_type: "coupon", received_amount: "50.00" }),
      incomeEvent({ id: "e2", event_type: "amortization", received_amount: "200.00" }),
      incomeEvent({ id: "e3", event_type: "other", received_amount: "30.00" }),
    ]);
    expect(position.dividends).toBe(50);
    expect(position.accruedYield).toBe(50);
  });

  it("sem preço de referência, o rendimento acumulado soma só recebidos e realizado", () => {
    const position = buildAssetPosition(asset(), summary({ quantity: 10, costBasisCents: 100000, realizedProfitCents: 5000 }), [
      incomeEvent({ received_amount: "80.00" }),
    ]);
    expect(position.estimated).toBe(true);
    expect(position.gain).toBe(0);
    expect(position.dividends).toBe(80);
    expect(position.accruedYield).toBe(130);
    expect(position.accruedYieldPercent).toBeCloseTo(13, 10);
  });

  it("não calcula % do rendimento acumulado quando o custo é zero", () => {
    const position = buildAssetPosition(asset({ current_price: "10" }), summary({ quantity: 5, costBasisCents: 0 }), [incomeEvent()]);
    expect(position.accruedYield).toBe(150);
    expect(position.accruedYieldPercent).toBeNull();
  });
});

describe("agrupamento por classe", () => {
  it("agrupa por classe, ordena por valor e soma totais por moeda", () => {
    const stocks = asset({ id: "a1", symbol: "PETR4", current_price: "38.50" });
    const fiis = asset({ id: "a2", symbol: "MXRF11", name: "MXRF11", asset_class: "fii", current_price: "10.00" });
    const crypto = asset({ id: "a3", symbol: "BTC", name: "Bitcoin", asset_class: "crypto", currency: "USD", current_price: "90000" });
    const summaries = new Map([
      ["a1", summary({ quantity: 100, costBasisCents: 350000 })],
      ["a2", summary({ quantity: 50, costBasisCents: 45000 })],
      ["a3", summary({ quantity: 0.5, costBasisCents: 4000000 })],
    ]);
    const groups = groupAssetsByClass([stocks, fiis, crypto], (id) => summaries.get(id) ?? summary(), []);
    expect(groups.map((group) => group.kind)).toEqual(["stock", "fii", "crypto"]);
    const stockTotals = groups[0].totals[0];
    expect(stockTotals.currency).toBe("BRL");
    expect(stockTotals.currentValue).toBe(3850);
    expect(stockTotals.cost).toBe(3500);
    expect(stockTotals.gain).toBe(350);
    expect(stockTotals.gainPercent).toBeCloseTo(10, 10);
    expect(groups[2].totals[0].currency).toBe("USD");
    expect(groups[2].totals[0].currentValue).toBe(45000);
  });

  it("lê fundo legado gravado como renda fixa pela classe efetiva", () => {
    const legacyFund = asset({ id: "a9", symbol: "FDLEGADO1", name: "Fundo Legado", asset_class: "fixed_income", metadata: { investment_kind: "fund" } });
    const groups = groupAssetsByClass([legacyFund], () => summary({ quantity: 1, costBasisCents: 250000 }), []);
    expect(groups).toHaveLength(1);
    expect(groups[0].kind).toBe("fund");
    expect(groups[0].label).toBe("Fundos");
  });

  it("separa BRL e USD dentro da mesma classe", () => {
    const brl = asset({ id: "a1", symbol: "PETR4", current_price: "38.50" });
    const usd = asset({ id: "a2", symbol: "AAPL", name: "Apple", asset_class: "stock", currency: "USD", current_price: "200" });
    const groups = groupAssetsByClass([brl, usd], (id) => id === "a1" ? summary({ quantity: 100, costBasisCents: 350000 }) : summary({ quantity: 10, costBasisCents: 150000 }), []);
    expect(groups).toHaveLength(1);
    expect(groups[0].totals.map((total) => total.currency)).toEqual(["BRL", "USD"]);
  });
});

describe("totais da carteira", () => {
  it("soma todas as classes por moeda", () => {
    const groups = groupAssetsByClass(
      [asset({ id: "a1", current_price: "38.50" }), asset({ id: "a2", symbol: "MXRF11", name: "MXRF11", asset_class: "fii", current_price: "10.00" })],
      (id) => id === "a1" ? summary({ quantity: 100, costBasisCents: 350000, realizedProfitCents: 5000 }) : summary({ quantity: 50, costBasisCents: 45000 }),
      [incomeEvent({ asset_id: "a1" })],
    );
    const totals = summarizePortfolio(groups);
    expect(totals).toHaveLength(1);
    expect(totals[0].currentValue).toBe(4350);
    expect(totals[0].cost).toBe(3950);
    expect(totals[0].gain).toBe(400);
    expect(totals[0].realized).toBe(50);
    expect(totals[0].dividends).toBe(100);
  });
});

describe("distância do alerta do Radar até o gatilho", () => {
  const priced = asset({ current_price: "38.50", price_as_of: "2026-12-06T10:00:00Z", price_source: "manual" });

  it("calcula quanto falta para um gatilho acima", () => {
    const status = alertPriceStatus(alert({ threshold: 50 }), [priced]);
    expect(status.asset?.symbol).toBe("PETR4");
    expect(status.currentPrice).toBe(38.5);
    expect(status.distance).toEqual({ value: 11.5, percent: 23, state: "far", direction: "above" });
  });

  it("marca como próximo quando a distância é de até 5% do gatilho", () => {
    const status = alertPriceStatus(alert({ threshold: 40 }), [priced]);
    expect(status.distance?.state).toBe("near");
    expect(status.distance?.percent).toBeCloseTo(3.75, 10);
  });

  it("marca como atingido quando o preço já passou do gatilho acima", () => {
    const status = alertPriceStatus(alert({ threshold: 35 }), [priced]);
    expect(status.distance?.state).toBe("triggered");
    expect(status.distance?.value).toBe(3.5);
    expect(status.distance?.percent).toBe(10);
  });

  it("calcula a distância para gatilho abaixo e marca atingido quando o preço caiu", () => {
    expect(alertPriceStatus(alert({ condition_type: "below", threshold: 30 }), [priced]).distance).toEqual({ value: 8.5, percent: expect.closeTo(28.333333333333332, 10), state: "far", direction: "below" });
    expect(alertPriceStatus(alert({ condition_type: "below", threshold: 40 }), [priced]).distance?.state).toBe("triggered");
  });

  it("mostra o preço atual sem distância para queda diária", () => {
    const status = alertPriceStatus(alert({ condition_type: "daily_drop", threshold: 5 }), [priced]);
    expect(status.currentPrice).toBe(38.5);
    expect(status.distance).toBeNull();
    expect(status.noDistanceReason).toBe("daily-drop");
  });

  it("indica quando não há ativo ou preço na carteira", () => {
    expect(alertPriceStatus(alert(), []).noDistanceReason).toBe("no-asset");
    expect(alertPriceStatus(alert(), [asset()]).noDistanceReason).toBe("no-price");
    expect(alertPriceStatus(alert(), [asset()]).currentPrice).toBeNull();
  });

  it("não calcula distância para ativo em dólar, porque o gatilho é em reais", () => {
    const usd = asset({ symbol: "BTC", asset_class: "crypto", currency: "USD", current_price: "90000" });
    const status = alertPriceStatus(alert({ asset_class: "crypto", symbol: "BTC", threshold: 500000 }), [usd]);
    expect(status.currentPrice).toBe(90000);
    expect(status.distance).toBeNull();
    expect(status.noDistanceReason).toBe("foreign-currency");
  });

  it("rejeita gatilho inválido", () => {
    expect(alertPriceStatus(alert({ threshold: 0 }), [priced]).noDistanceReason).toBe("invalid-threshold");
  });
});
