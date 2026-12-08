// Carteira de investimentos em cartões por classe (variante 3): cada classe mostra o
// total em destaque, a rentabilidade (valor atual × custo) e os ativos da classe.
// A renda fixa aparece como cartão-resumo (capital aplicado e rendimentos recebidos);
// os títulos continuam em detalhe no painel de renda fixa, no início da tela.
//
// Mantém os ganchos usados pelos testes e2e: cada ativo continua sendo um
// `.investment-asset-card` cuja primeira linha de valores é o custo investido.
import type { FormEvent, ReactNode } from "react";
import { Bitcoin, Building2, Globe, Landmark, Layers, Package, PieChart, ShieldCheck, TrendingUp, type LucideIcon } from "lucide-react";
import type { IncomeEventRow, InvestmentAssetRow } from "../../types/app";
import type { calculateInvestmentSummary } from "../../domain/investments";
import { Button, Disclosure, Money, ProgressBar } from "../../components/ui";
import { KIND_BY_ID, effectiveKind, type InvestmentKind } from "../../domain/investment-types";
import { formatGainPercent, groupAssetsByClass, summarizePortfolio, type ClassCardData } from "./portfolio-cards";

const KIND_ICON: Record<InvestmentKind, LucideIcon> = {
  fixed_income: Landmark,
  fund: PieChart,
  stock: TrendingUp,
  fii: Building2,
  etf: Layers,
  bdr: Globe,
  crypto: Bitcoin,
  pension: ShieldCheck,
  other: Package,
};

function plural(count: number, singular: string, pluralForm: string): string {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

function formatShare(value: number): string {
  return `${value.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
}

type InvestmentClassCardsProps = {
  assets: readonly InvestmentAssetRow[];
  incomeEvents: readonly IncomeEventRow[];
  investmentSummary: (assetId: string) => ReturnType<typeof calculateInvestmentSummary>;
  manualPriceInputs: Record<string, string>;
  onManualPriceChange: (assetId: string, value: string) => void;
  onUpdateReference: (event: FormEvent<HTMLFormElement>, asset: InvestmentAssetRow) => void;
  /** Editar/excluir e histórico de operações de cada ativo. */
  renderActions?: (asset: InvestmentAssetRow) => ReactNode;
  busy: boolean;
};

/** "Quanto tenho hoje" por moeda, com custo, valorização, realizado e proventos. */
function PortfolioTotals({ groups }: { groups: readonly ClassCardData[] }) {
  const totals = summarizePortfolio(groups);
  return <div className="portfolio-rentability grid gap-3 rounded-card border border-border-soft bg-background p-4" aria-label="Patrimônio investido hoje e rentabilidade">
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <strong className="text-section font-semibold text-foreground">Quanto tenho hoje</strong>
      <span className="text-caption font-medium text-muted-foreground">Valor atual · por moeda</span>
    </div>
    {totals.map((total) => <div key={total.currency} className="grid gap-0.5 border-t border-border pt-3 first:border-t-0 first:pt-0">
      <span className="text-[13px] text-muted-foreground">Patrimônio investido · {total.currency}</span>
      <Money value={total.currentValue} currency={total.currency} variant="figure" className="text-[clamp(22px,8cqi,26px)] leading-tight text-foreground" />
      <span className="text-[13px] text-muted-foreground tabular-nums">Custo <Money value={total.cost} currency={total.currency} variant="inline" /> · Valorização <Money value={total.gain} currency={total.currency} variant="inline" tone="auto" />{total.gainPercent !== null && ` (${formatGainPercent(total.gainPercent)})`}</span>
      <span className="text-[13px] text-muted-foreground tabular-nums">Resultado realizado <Money value={total.realized} currency={total.currency} variant="inline" tone="auto" /> · Proventos recebidos <Money value={total.dividends} currency={total.currency} variant="inline" /></span>
      {total.estimated && <small className="text-caption text-muted-foreground">Parte do total usa o custo investido, porque nem todo ativo tem preço de referência.</small>}
    </div>)}
    <p className="text-caption leading-relaxed text-muted-foreground">O valor atual usa o preço de referência manual quando disponível; sem ele, usa o custo investido. Não é cotação de mercado nem rentabilidade garantida.</p>
  </div>;
}

function ClassCard({ group, totals, manualPriceInputs, onManualPriceChange, onUpdateReference, renderActions, busy }: {
  group: ClassCardData;
  totals: readonly { currency: "BRL" | "USD"; currentValue: number }[];
  manualPriceInputs: Record<string, string>;
  onManualPriceChange: (assetId: string, value: string) => void;
  onUpdateReference: (event: FormEvent<HTMLFormElement>, asset: InvestmentAssetRow) => void;
  renderActions?: (asset: InvestmentAssetRow) => ReactNode;
  busy: boolean;
}) {
  const Icon = KIND_ICON[group.kind];
  const isFixedIncome = group.kind === "fixed_income";
  const assetCount = group.positions.length;
  return <article className="investment-class-card grid min-w-0 content-start gap-3 rounded-card border border-border-soft bg-background p-4" aria-label={`Classe ${group.label}`}>
    <div className="flex min-w-0 items-center gap-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-control bg-primary-soft text-primary" aria-hidden="true"><Icon size={18} strokeWidth={1.75} /></span>
      <div className="grid min-w-0 flex-1">
        <strong className="truncate text-body font-semibold text-foreground">{group.label}</strong>
        <span className="text-caption text-muted-foreground">{plural(assetCount, "ativo", "ativos")}</span>
      </div>
      {isFixedIncome && <a className="shrink-0 text-[13px] font-medium text-primary" href="#patrimonio-renda-fixa">Ver títulos</a>}
    </div>
    {group.totals.map((total) => {
      const portfolioTotal = totals.find((item) => item.currency === total.currency)?.currentValue ?? 0;
      const share = portfolioTotal > 0 ? total.currentValue / portfolioTotal * 100 : 0;
      return <div key={total.currency} className="grid gap-0.5 rounded-control bg-elevated p-3">
        <span className="text-caption text-muted-foreground">{isFixedIncome ? "Capital aplicado" : "Valor atual"} · {total.currency}</span>
        <Money value={isFixedIncome ? total.cost : total.currentValue} currency={total.currency} variant="figure" className="text-[clamp(20px,6vw,24px)] leading-tight text-foreground" />
        {isFixedIncome
          ? <span className="text-[13px] text-muted-foreground tabular-nums">Rendimentos recebidos <Money value={total.dividends} currency={total.currency} variant="inline" /></span>
          : <span className="text-[13px] text-muted-foreground tabular-nums">Custo <Money value={total.cost} currency={total.currency} variant="inline" /> · Valorização <Money value={total.gain} currency={total.currency} variant="inline" tone="auto" />{total.gainPercent !== null && ` (${formatGainPercent(total.gainPercent)})`}</span>}
        {!isFixedIncome && <span className="text-[13px] text-muted-foreground tabular-nums">Resultado realizado <Money value={total.realized} currency={total.currency} variant="inline" tone="auto" /> · Proventos <Money value={total.dividends} currency={total.currency} variant="inline" /></span>}
        <div className="mt-1.5 grid gap-1">
          <div className="flex justify-between gap-2 text-caption text-muted-foreground"><span>Participação na carteira</span><strong className="font-semibold tabular-nums text-foreground">{formatShare(share)}</strong></div>
          <ProgressBar value={share} label={`Participação de ${group.label} na carteira em ${total.currency}`} />
        </div>
        {total.estimated && !isFixedIncome && <small className="text-caption text-muted-foreground">Parte do valor usa o custo investido (sem preço de referência).</small>}
      </div>;
    })}
    {isFixedIncome
      ? <p className="text-[13px] text-muted-foreground">Os títulos aparecem em detalhe no painel de renda fixa, no início desta tela. O rendimento acumulado por título ainda não é calculado.</p>
      : <ul className="m-0 grid list-none gap-3 p-0">{group.positions.map((position) => {
        const asset = position.asset;
        const summary = position.summary;
        return <li className="investment-asset-card grid min-w-0 gap-1 rounded-card border border-border-soft bg-background p-4" key={asset.id}>
          <strong className="text-body font-semibold text-foreground [overflow-wrap:anywhere]">{KIND_BY_ID[effectiveKind(asset)].mode === "market" ? `${asset.symbol} · ${asset.name}` : asset.name}</strong>
          <span className="text-caption text-muted-foreground">{KIND_BY_ID[effectiveKind(asset)].singular} · {asset.currency}</span>
          <small className="text-caption text-muted-foreground tabular-nums">Quantidade: {summary.quantity.toLocaleString("pt-BR", { maximumFractionDigits: 8 })} · Custo: <Money value={BigInt(summary.costBasisCents)} currency={asset.currency} variant="inline" /> · Custo médio: <Money value={BigInt(summary.averageCostCents)} currency={asset.currency} variant="inline" /></small>
          <small className="text-caption tabular-nums"><span className="font-semibold text-foreground">Valor atual: <Money value={position.currentValue} currency={asset.currency} variant="inline" /></span><span className="text-muted-foreground"> · Valorização: </span><Money value={position.gain} currency={asset.currency} variant="inline" tone="auto" />{position.gainPercent !== null && <span className="text-muted-foreground"> ({formatGainPercent(position.gainPercent)})</span>}{position.estimated && <span className="text-muted-foreground"> · sem cotação — usa o custo</span>}</small>
          <small className="text-caption text-muted-foreground tabular-nums">Resultado realizado: <Money value={BigInt(summary.realizedProfitCents)} currency={asset.currency} variant="inline" tone="auto" />{summary.error ? ` · ${summary.error}` : ""}</small>
          <small className="text-caption text-muted-foreground tabular-nums">Proventos recebidos: <Money value={position.dividends} currency={asset.currency} variant="inline" /></small>
          {asset.current_price != null && asset.price_as_of ? <small className="text-caption text-muted-foreground tabular-nums">Preço de referência: {new Intl.NumberFormat("pt-BR", { style: "currency", currency: asset.currency, minimumFractionDigits: 2, maximumFractionDigits: 8 }).format(Number(asset.current_price))} · Fonte: {asset.price_source === "brapi.dev" ? "brapi.dev" : asset.price_source === "manual" ? "informado manualmente" : "origem não identificada"}{asset.price_source === "brapi.dev" ? " · atraso de origem aproximado de 30 min" : " · não é cotação automática"}{asset.price_source === "brapi.dev" && Date.now() - Date.parse(asset.price_as_of) > 45 * 60_000 ? " · cotação possivelmente desatualizada" : ""} · registrado em {new Date(asset.price_as_of).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</small> : <small className="text-caption text-muted-foreground tabular-nums">Sem preço de referência cadastrado.</small>}
          <Disclosure variant="inline" className="mt-1" summary="Atualizar preço de referência manual"><form className="grid gap-3 min-[560px]:grid-cols-[minmax(0,1fr)_auto] min-[560px]:items-end" onSubmit={(event) => onUpdateReference(event, asset)}>
            <label>Preço informado ({asset.currency})<input className="tabular-nums" inputMode="decimal" value={manualPriceInputs[asset.id] ?? ""} onChange={(event) => onManualPriceChange(asset.id, event.target.value)} placeholder="Ex.: 32,45" disabled={busy} /></label>
            <Button variant="quiet" type="submit" className="min-h-11 lg:min-h-10" disabled={busy || !(manualPriceInputs[asset.id] ?? "").trim()}>Salvar referência</Button>
          </form></Disclosure>
          {renderActions?.(asset)}
        </li>;
      })}</ul>}
  </article>;
}

export function InvestmentClassCards({ assets, incomeEvents, investmentSummary, manualPriceInputs, onManualPriceChange, onUpdateReference, renderActions, busy }: InvestmentClassCardsProps) {
  const groups = groupAssetsByClass(assets, investmentSummary, incomeEvents);
  if (groups.length === 0) return null;
  const totals = summarizePortfolio(groups);
  return <div className="investment-class-cards grid gap-3">
    <PortfolioTotals groups={groups} />
    <div className="investment-class-grid grid gap-3 md:grid-cols-2">
      {groups.map((group) => <ClassCard key={group.kind} group={group} totals={totals} manualPriceInputs={manualPriceInputs} onManualPriceChange={onManualPriceChange} onUpdateReference={onUpdateReference} renderActions={renderActions} busy={busy} />)}
    </div>
  </div>;
}
