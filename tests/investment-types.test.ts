import { describe, expect, it } from "vitest";
import { draftFromAsset, effectiveKind, emptyDraft, isAssetClassCheckViolation, isValidCnpj, validateInvestmentDraft, type InvestmentDraft } from "../src/domain/investment-types";
import { normalizeInvestmentQuantity, parseDecimalInput } from "../src/lib/investment-input";
import { normalizeManualReferencePrice } from "../src/domain/investments";

const today = "2026-11-28";
const draft = (patch: Partial<InvestmentDraft>): InvestmentDraft => ({ ...emptyDraft(patch.kind ?? "stock", today), ...patch });
const create = (patch: Partial<InvestmentDraft>) => validateInvestmentDraft(draft(patch), { today, mode: "create", idSeed: "abc123", catalogName: (ticker) => ticker === "PETR4" ? "Petrobras" : undefined });

describe("números pt-BR", () => {
  it("lê milhar e decimal brasileiros", () => {
    expect(parseDecimalInput("1.234,56")).toBe("1234.56");
    expect(parseDecimalInput("R$ 10.000")).toBe("10000");
    expect(parseDecimalInput("1234.5")).toBe("1234.5");
    expect(parseDecimalInput("12,5%", { maxFractionDigits: 4 })).toBe("12.5");
    expect(parseDecimalInput("0.001", { maxFractionDigits: 8 })).toBe("0.001");
    expect(parseDecimalInput("1.234,567")).toBeNull();
    expect(parseDecimalInput("abc")).toBeNull();
    expect(parseDecimalInput("0")).toBeNull();
    expect(parseDecimalInput("0", { allowZero: true })).toBe("0");
  });
  it("quantidade com milhar não vira decimal", () => {
    expect(normalizeInvestmentQuantity("1.000")?.normalized).toBe("1000.00000000");
    expect(normalizeInvestmentQuantity("1.000,5")?.normalized).toBe("1000.50000000");
    expect(normalizeInvestmentQuantity("0.5")?.normalized).toBe("0.50000000");
  });
  it("preço de referência aceita milhar", () => {
    expect(normalizeManualReferencePrice("1.234,56")).toBe("1234.56");
    expect(normalizeManualReferencePrice("15.000,00")).toBe("15000.00");
  });
});

describe("cadastro de investimentos", () => {
  it("ação: ticker, quantidade e preço médio geram a posição inicial exata", () => {
    const result = create({ kind: "stock", ticker: "petr4", quantity: "100", price: "32,45", fees: "4,90" });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.asset).toMatchObject({ symbol: "PETR4", name: "Petrobras", asset_class: "stock", currency: "BRL" });
    expect(result.asset.metadata.investment_kind).toBe("stock");
    expect(result.opening).toEqual({ operation_type: "opening", operation_date: today, quantity: "100.00000000", unit_price: "32.45000000", gross_amount: "3245.00", fees: "4.90", net_amount: "3249.90" });
  });

  it("ação: rejeita nome com espaço no lugar do código e campos vazios, em português", () => {
    const result = create({ kind: "stock", ticker: "Banco do Brasil" });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.ticker).toMatch(/sem espaços/);
    expect(result.errors.quantity).toBe("Informe a quantidade.");
    expect(result.errors.price).toBe("Informe o preço médio.");
  });

  it("renda fixa: CDB com valor aplicado em pt-BR, sem exigir identificação", () => {
    const result = create({ kind: "fixed_income", product: "CDB", issuer: "Banco Exemplo", indexer: "CDI", rate: "110", amount: "10.000,00", maturity: "2028-11-28", liquidity: "daily" });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.asset).toMatchObject({ symbol: "RFABC123", name: "CDB Banco Exemplo", asset_class: "fixed_income" });
    expect(result.asset.metadata.fixed_income).toMatchObject({ product: "CDB", issuer: "Banco Exemplo", indexer: "CDI", annual_rate_percent: "110", start_date: today, maturity_date: "2028-11-28", liquidity: "daily" });
    expect(result.opening).toMatchObject({ quantity: "1.00000000", unit_price: "10000.00000000", gross_amount: "10000.00", net_amount: "10000.00" });
  });

  it("renda fixa: identificação com espaços ganha erro claro (era a causa do bloqueio)", () => {
    const result = create({ kind: "fixed_income", ticker: "CDB Banco X", issuer: "Banco X", rate: "100", amount: "1000" });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.ticker).toMatch(/sem espaços/);
  });

  it("Tesouro e poupança definem indexador e emissor sozinhos", () => {
    const treasury = create({ kind: "fixed_income", product: "Tesouro Direto", treasuryTitle: "Tesouro IPCA+", rate: "6,5", amount: "500" });
    expect(treasury.ok && treasury.asset.metadata.fixed_income).toMatchObject({ product: "Tesouro IPCA+", indexer: "IPCA", issuer: "Tesouro Nacional", annual_rate_percent: "6.5" });
    const savings = create({ kind: "fixed_income", product: "Poupança", issuer: "Caixa", amount: "200" });
    expect(savings.ok && savings.asset.metadata.fixed_income).toMatchObject({ product: "Poupança", indexer: "POUPANCA", annual_rate_percent: null });
  });

  it("renda fixa: valida vencimento, taxa, carência e emissor", () => {
    const result = create({ kind: "fixed_income", product: "LCI", issuer: "", rate: "x", maturity: "2020-01-01", liquidity: "grace_period", graceDays: "", amount: "" });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(Object.keys(result.errors).sort()).toEqual(["amount", "graceDays", "issuer", "maturity", "rate"]);
  });

  it("fundo: nome obrigatório, CNPJ opcional validado e cotas opcionais", () => {
    expect(isValidCnpj("11.222.333/0001-81")).toBe(true);
    expect(isValidCnpj("11.222.333/0001-80")).toBe(false);
    const invalid = create({ kind: "fund", name: "", cnpj: "123", amount: "1000" });
    expect(!invalid.ok && invalid.errors).toMatchObject({ name: "Informe o nome do fundo.", cnpj: expect.stringMatching(/CNPJ/) });
    const result = create({ kind: "fund", name: "Fundo Exemplo RF", cnpj: "11.222.333/0001-81", amount: "2.500,00", cotas: "1.000" });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.asset).toMatchObject({ asset_class: "fund", symbol: "FDABC123" });
    expect(result.asset).not.toHaveProperty("fallback_class");
    expect(result.asset.metadata).toMatchObject({ investment_kind: "fund", fund: { cnpj: "11222333000181" } });
    expect(result.opening).toMatchObject({ quantity: "1000.00000000", unit_price: "2.50000000", gross_amount: "2500.00" });
  });

  it("previdência e outros usam valor aplicado e gravam a própria classe", () => {
    const pension = create({ kind: "pension", name: "Plano Exemplo", planType: "VGBL", amount: "300" });
    expect(pension.ok && pension.asset).toMatchObject({ asset_class: "pension", metadata: { investment_kind: "pension", pension: { plan_type: "VGBL" } } });
    const other = create({ kind: "other", name: "COE Exemplo", amount: "1.000" });
    expect(other.ok && other.asset).toMatchObject({ asset_class: "other", metadata: { investment_kind: "other" } });
  });

  it("não aceita data futura", () => {
    const result = create({ kind: "stock", ticker: "PETR4", quantity: "1", price: "10", date: "2030-01-01" });
    expect(!result.ok && result.errors.date).toMatch(/futuro/);
  });

  it("edição preserva o símbolo automático e metadados desconhecidos, sem posição inicial", () => {
    const asset = { symbol: "RFX1", name: "CDB Antigo", asset_class: "fixed_income", currency: "BRL" as const, metadata: { custom: 1, fixed_income: { product: "Tesouro Selic", indexer: "SELIC", annual_rate_percent: "0.1", start_date: "2025-01-02" } } };
    const editing = draftFromAsset(asset, today);
    expect(editing).toMatchObject({ kind: "fixed_income", product: "Tesouro Direto", treasuryTitle: "Tesouro Selic", rate: "0,1", date: "2025-01-02" });
    const result = validateInvestmentDraft({ ...editing, name: "Tesouro Selic 2029" }, { today, mode: "edit", currentSymbol: asset.symbol, currentMetadata: asset.metadata });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.opening).toBeNull();
    expect(result.asset.symbol).toBe("RFX1");
    expect(result.asset.metadata).toMatchObject({ custom: 1, investment_kind: "fixed_income", fixed_income: { start_date: "2025-01-02" } });
  });

  it("tipo efetivo e detecção do CHECK de classe", () => {
    expect(effectiveKind({ asset_class: "fixed_income", metadata: { investment_kind: "fund" } })).toBe("fund");
    expect(effectiveKind({ asset_class: "stock" })).toBe("stock");
    expect(isAssetClassCheckViolation({ code: "23514", message: 'new row for relation "investment_assets" violates check constraint "investment_assets_asset_class_check"' })).toBe(true);
    expect(isAssetClassCheckViolation({ code: "23505", message: "duplicate" })).toBe(false);
    expect(isAssetClassCheckViolation({ code: "23514", message: "violates check constraint gross_amount" })).toBe(false);
    expect(isAssetClassCheckViolation({ code: "23514" })).toBe(false);
  });

  it("lê linhas novas e antigas de fundos, previdência e outros com o mesmo tipo", () => {
    for (const kind of ["fund", "pension", "other"] as const) {
      expect(effectiveKind({ asset_class: kind, metadata: { investment_kind: kind } })).toBe(kind);
      expect(effectiveKind({ asset_class: kind })).toBe(kind);
      expect(effectiveKind({ asset_class: "fixed_income", metadata: { investment_kind: kind } })).toBe(kind);
    }
    expect(effectiveKind({ asset_class: "fixed_income" })).toBe("fixed_income");
    expect(effectiveKind({ asset_class: "fixed_income", metadata: { investment_kind: "fixed_income" } })).toBe("fixed_income");
    expect(effectiveKind({ asset_class: "fixed_income", metadata: { investment_kind: "desconhecido" } })).toBe("fixed_income");
    expect(effectiveKind({ asset_class: "fund", metadata: { investment_kind: "fixed_income" } })).toBe("fund");
    expect(effectiveKind({ asset_class: "desconhecida" })).toBe("other");
  });

  it("editar uma linha antiga (fixed_income + tipo nos metadados) grava a classe real e mantém os dados", () => {
    const legacy = { symbol: "FDOLD1", name: "Fundo Antigo", asset_class: "fixed_income", currency: "BRL" as const, metadata: { investment_kind: "fund", fund: { cnpj: "11222333000181", fund_type: "Multimercado" }, extra: true } };
    const editing = draftFromAsset(legacy, today);
    expect(editing).toMatchObject({ kind: "fund", name: "Fundo Antigo", cnpj: "11.222.333/0001-81", fundType: "Multimercado" });
    const result = validateInvestmentDraft(editing, { today, mode: "edit", currentSymbol: legacy.symbol, currentMetadata: legacy.metadata });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.asset).toMatchObject({ symbol: "FDOLD1", asset_class: "fund", metadata: { investment_kind: "fund", extra: true, fund: { cnpj: "11222333000181", fund_type: "Multimercado" } } });
    const pension = draftFromAsset({ symbol: "PVOLD1", name: "Plano Antigo", asset_class: "fixed_income", currency: "BRL", metadata: { investment_kind: "pension", pension: { plan_type: "VGBL", institution: "Seguradora" } } }, today);
    const pensionResult = validateInvestmentDraft(pension, { today, mode: "edit", currentSymbol: "PVOLD1" });
    expect(pensionResult.ok && pensionResult.asset).toMatchObject({ asset_class: "pension", metadata: { investment_kind: "pension", pension: { plan_type: "VGBL", institution: "Seguradora" } } });
  });
});
