// Carteira de investimentos em cartões por classe (variante 3) com a mistura
// escolhida pelo usuário das propostas 2 (Briefing do Pierre) + 5 (Foco em
// proventos) da galeria de FIIs: cada classe abre com uma manchete direta
// ("Você tem R$ X em FIIs."), uma linha de briefing com os números que
// importam e um bloco de rendimento com os proventos em destaque. O botão de
// atualizar o preço de referência é a ação principal visível de cada ativo, e
// a falta de cotação vira selo/alerta curto, não texto corrido. Sem repetição
// de valores entre o cartão da classe e o do ativo: o cartão do ativo mostra
// quantidade, custo, custo médio e os proventos/resultado do ativo; valor
// atual e valorização por ativo só aparecem quando a classe tem mais de um
// ativo (com um ativo só, são os totais da classe).
// A renda fixa aparece como cartão-resumo (capital aplicado e rendimentos recebidos);
// os títulos continuam em detalhe no painel de renda fixa, no início da tela.
//
// Mantém os ganchos usados pelos testes e2e: cada ativo continua sendo um
// `.investment-asset-card` cuja primeira linha de valores é o custo investido, e
// o botão de atualizar o preço mantém o rótulo "Atualizar preço de referência manual".
import { useState, type FormEvent, type ReactNode } from "react";
import { AlertTriangle, Bitcoin, Building2, Globe, Landmark, Layers, Package, PieChart, RefreshCw, ShieldCheck, TrendingUp, type LucideIcon } from "lucide-react";
import type { IncomeEventRow, InvestmentAssetRow } from "../../types/app";
import type { calculateInvestmentSummary } from "../../domain/investments";
import { Button, Money, ProgressBar } from "../../components/ui";
import { KIND_BY_ID, effectiveKind, type InvestmentKind } from "../../domain/investment-types";
import { formatGainPercent, groupAssetsByClass, summarizePortfolio, type AssetPosition, type ClassCardData } from "./portfolio-cards";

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

/** Tom discreto (cinza) para valores zerados; verde/vermelho só quando há ganho ou perda. */
function zeroTone(value: number): "muted" | "auto" {
  return value === 0 ? "muted" : "auto";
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
  return <div className="portfolio-rentability grid gap-3 rounded-card border border-border-soft bg-elevated p-4" aria-label="Patrimônio investido hoje e rentabilidade">
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <strong className="text-section font-semibold text-foreground">Quanto tenho hoje</strong>
      <span className="text-caption font-medium text-muted-foreground">Valor atual · por moeda</span>
    </div>
    {totals.map((total) => <div key={total.currency} className="grid gap-0.5 border-t border-border pt-3 first:border-t-0 first:pt-0">
      <span className="text-[13px] text-muted-foreground">Patrimônio investido · {total.currency}</span>
      <Money value={total.currentValue} currency={total.currency} variant="figure" className="text-[clamp(24px,8cqi,28px)] leading-tight text-foreground" />
      <span className="text-[13px] text-muted-foreground tabular-nums">Custo <Money value={total.cost} currency={total.currency} variant="inline" /> · Valorização <Money value={total.gain} currency={total.currency} variant="inline" tone="auto" />{total.gainPercent !== null && ` (${formatGainPercent(total.gainPercent)})`}</span>
      <span className="text-[13px] text-muted-foreground tabular-nums">Resultado realizado <Money value={total.realized} currency={total.currency} variant="inline" tone="auto" /> · Proventos recebidos <Money value={total.dividends} currency={total.currency} variant="inline" /></span>
      {total.estimated && <small className="text-caption text-muted-foreground">Parte do total usa o custo investido, porque nem todo ativo tem preço de referência.</small>}
    </div>)}
    <p className="text-caption leading-relaxed text-muted-foreground">O valor atual usa o preço de referência manual quando disponível; sem ele, usa o custo investido. Não é cotação de mercado nem rentabilidade garantida.</p>
  </div>;
}

/** Cartão de um ativo: posição, rendimento do ativo e a atualização do preço como ação principal.
 * Anti-overflow: grade de uma coluna `minmax(0, 1fr)` para a coluna poder encolher
 * abaixo do min-content do botão (rótulo longo com `whitespace-nowrap`); sem isso,
 * o botão dimensionava a coluna e todas as linhas do cartão (selo, dados, botão,
 * histórico) estouravam a borda direita no celular. Os dados da posição são uma
 * grade de definição 2 colunas (rótulo acima do valor), nunca uma linha longa com
 * " · " — o primeiro `.money` continua sendo o custo. */
function AssetCard({ position, multiAsset, manualPriceInputs, onManualPriceChange, onUpdateReference, renderActions, busy }: {
  position: AssetPosition;
  /** A classe tem mais de um ativo: mostra valor atual e valorização do ativo (com um ativo só, são os totais da classe). */
  multiAsset: boolean;
  manualPriceInputs: Record<string, string>;
  onManualPriceChange: (assetId: string, value: string) => void;
  onUpdateReference: (event: FormEvent<HTMLFormElement>, asset: InvestmentAssetRow) => void;
  renderActions?: (asset: InvestmentAssetRow) => ReactNode;
  busy: boolean;
}) {
  const asset = position.asset;
  const summary = position.summary;
  const [priceFormOpen, setPriceFormOpen] = useState(false);
  return <li className="investment-asset-card grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2 rounded-card border border-border-soft bg-elevated p-4">
    <div className="flex min-w-0 items-start justify-between gap-2">
      <strong className="min-w-0 text-body font-semibold text-foreground [overflow-wrap:anywhere]">{KIND_BY_ID[effectiveKind(asset)].mode === "market" ? `${asset.symbol} · ${asset.name}` : asset.name}</strong>
      {position.estimated && <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-warning-soft px-2 py-1 text-[11px] font-semibold text-warning"><span className="size-1.5 rounded-full bg-warning" aria-hidden="true" />Sem cotação</span>}
    </div>
    <span className="text-caption text-muted-foreground">{KIND_BY_ID[effectiveKind(asset)].singular} · {asset.currency}</span>
    <dl className="m-0 grid grid-cols-2 gap-x-3 gap-y-2">
      <div className="grid min-w-0 content-start gap-0.5">
        <dt className="text-caption text-muted-foreground">Quantidade</dt>
        <dd className="m-0 text-[13px] font-medium tabular-nums text-foreground [overflow-wrap:anywhere]">{summary.quantity.toLocaleString("pt-BR", { maximumFractionDigits: 8 })}</dd>
      </div>
      <div className="grid min-w-0 content-start gap-0.5">
        <dt className="text-caption text-muted-foreground">Custo</dt>
        <dd className="m-0"><Money value={BigInt(summary.costBasisCents)} currency={asset.currency} variant="inline" /></dd>
      </div>
      <div className="grid min-w-0 content-start gap-0.5">
        <dt className="text-caption text-muted-foreground">Custo médio</dt>
        <dd className="m-0"><Money value={BigInt(summary.averageCostCents)} currency={asset.currency} variant="inline" /></dd>
      </div>
      <div className="grid min-w-0 content-start gap-0.5">
        <dt className="text-caption text-muted-foreground">Proventos recebidos</dt>
        <dd className="m-0"><Money value={position.dividends} currency={asset.currency} variant="inline" tone={zeroTone(position.dividends)} /></dd>
      </div>
      <div className="grid min-w-0 content-start gap-0.5">
        <dt className="text-caption text-muted-foreground">Resultado realizado</dt>
        <dd className="m-0"><Money value={BigInt(summary.realizedProfitCents)} currency={asset.currency} variant="inline" tone={zeroTone(summary.realizedProfitCents / 100)} /></dd>
      </div>
      {multiAsset && <>
        <div className="grid min-w-0 content-start gap-0.5">
          <dt className="text-caption text-muted-foreground">Valor atual</dt>
          <dd className="m-0"><span className="font-semibold text-foreground"><Money value={position.currentValue} currency={asset.currency} variant="inline" /></span></dd>
        </div>
        <div className="grid min-w-0 content-start gap-0.5">
          <dt className="text-caption text-muted-foreground">Valorização</dt>
          <dd className="m-0"><Money value={position.gain} currency={asset.currency} variant="inline" tone={zeroTone(position.gain)} />{position.gainPercent !== null && <span className="text-muted-foreground"> ({formatGainPercent(position.gainPercent)})</span>}</dd>
        </div>
      </>}
    </dl>
    {summary.error && <small className="text-caption text-warning">{summary.error}</small>}
    {asset.current_price != null && asset.price_as_of && <small className="text-caption text-muted-foreground tabular-nums">Preço de referência: {new Intl.NumberFormat("pt-BR", { style: "currency", currency: asset.currency, minimumFractionDigits: 2, maximumFractionDigits: 8 }).format(Number(asset.current_price))} · Fonte: {asset.price_source === "brapi.dev" ? "brapi.dev" : asset.price_source === "manual" ? "informado manualmente" : "origem não identificada"}{asset.price_source === "brapi.dev" ? " · atraso de origem aproximado de 30 min" : " · não é cotação automática"}{asset.price_source === "brapi.dev" && Date.now() - Date.parse(asset.price_as_of) > 45 * 60_000 ? " · cotação possivelmente desatualizada" : ""} · registrado em {new Date(asset.price_as_of).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</small>}
    {priceFormOpen
      ? <form className="grid gap-3" onSubmit={(event) => onUpdateReference(event, asset)}>
        <label>Preço informado ({asset.currency})<input className="tabular-nums" inputMode="decimal" value={manualPriceInputs[asset.id] ?? ""} onChange={(event) => onManualPriceChange(asset.id, event.target.value)} placeholder="Ex.: 32,45" disabled={busy} /></label>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" type="submit" className="min-h-11 flex-1" disabled={busy || !(manualPriceInputs[asset.id] ?? "").trim()}>Salvar referência</Button>
          <Button variant="quiet" className="min-h-11" disabled={busy} onClick={() => setPriceFormOpen(false)}>Cancelar</Button>
        </div>
      </form>
      : <Button variant="primary" size="lg" icon={RefreshCw} className="min-h-13 w-full min-w-0 whitespace-normal text-center leading-snug" disabled={busy} onClick={() => setPriceFormOpen(true)}>Atualizar preço de referência manual</Button>}
    {renderActions?.(asset)}
  </li>;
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
  return <article className="investment-class-card grid min-w-0 content-start gap-3 rounded-card border border-border-soft bg-elevated p-4" aria-label={`Classe ${group.label}`}>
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
      const estimatedPositions = group.positions.filter((item) => item.asset.currency === total.currency && item.estimated);
      return <div key={total.currency} className="grid min-w-0 gap-3 rounded-control bg-elevated p-3">
        {isFixedIncome ? <>
          <span className="text-caption text-muted-foreground">Capital aplicado · {total.currency}</span>
          <Money value={total.cost} currency={total.currency} variant="figure" className="text-[clamp(24px,6vw,28px)] leading-tight text-foreground" />
          <span className="text-[13px] text-muted-foreground tabular-nums">Rendimentos recebidos <Money value={total.dividends} currency={total.currency} variant="inline" /></span>
        </> : <>
          <p className="min-w-0 text-[clamp(19px,5.5vw,23px)] font-semibold leading-snug text-foreground">Você tem <Money value={total.currentValue} currency={total.currency} variant="figure" className="text-primary" /> em {group.label}.</p>
          <span className="text-[13px] text-muted-foreground tabular-nums">{formatShare(share)} da sua carteira{assetCount === 1 ? ` · tudo num ativo só: ${group.positions[0].asset.symbol}` : ` · ${plural(assetCount, "ativo", "ativos")}`} · Custo <Money value={total.cost} currency={total.currency} variant="inline" /></span>
          <div className="grid min-w-0 gap-2 min-[480px]:grid-cols-[1.25fr_1fr]">
            <div className="grid min-w-0 content-start gap-0.5 rounded-control border border-border-soft bg-primary-soft p-3">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-primary">Proventos recebidos</span>
              <Money value={total.dividends} currency={total.currency} variant="figure" tone={zeroTone(total.dividends)} className="text-[clamp(20px,5vw,24px)] leading-tight" />
              {total.dividends === 0 && <span className="text-caption text-muted-foreground">Nenhum provento registrado ainda.</span>}
            </div>
            <div className="grid min-w-0 gap-2">
              <div className="grid min-w-0 gap-0.5 rounded-control border border-border-soft bg-elevated p-3">
                <span className="text-caption text-muted-foreground">Valorização</span>
                <span className="text-[15px] font-semibold tabular-nums"><Money value={total.gain} currency={total.currency} variant="inline" tone={zeroTone(total.gain)} />{total.gainPercent !== null && <span className="text-muted-foreground"> ({formatGainPercent(total.gainPercent)})</span>}</span>
              </div>
              <div className="grid min-w-0 gap-0.5 rounded-control border border-border-soft bg-elevated p-3">
                <span className="text-caption text-muted-foreground">Resultado realizado</span>
                <span className="text-[15px] font-semibold tabular-nums"><Money value={total.realized} currency={total.currency} variant="inline" tone={zeroTone(total.realized)} /></span>
              </div>
            </div>
          </div>
          {total.estimated && <p className="flex items-start gap-2 rounded-control bg-warning-soft px-3 py-2 text-[13px] leading-snug text-warning"><AlertTriangle size={16} strokeWidth={1.75} className="mt-0.5 shrink-0" aria-hidden="true" />{estimatedPositions.length === 1 ? `${estimatedPositions[0].asset.symbol} sem cotação. O valor acima é o custo de compra, não o preço de mercado.` : "Alguns ativos sem cotação. O valor acima usa o custo de compra, não o preço de mercado."}</p>}
        </>}
        <div className="grid gap-1">
          <div className="flex justify-between gap-2 text-caption text-muted-foreground"><span>Participação na carteira</span><strong className="font-semibold tabular-nums text-foreground">{formatShare(share)}</strong></div>
          <ProgressBar value={share} label={`Participação de ${group.label} na carteira em ${total.currency}`} />
        </div>
      </div>;
    })}
    {isFixedIncome
      ? <p className="text-[13px] text-muted-foreground">Os títulos aparecem em detalhe no painel de renda fixa, no início desta tela — lá cada título mostra o rendimento acumulado.</p>
      : <ul className="m-0 grid min-w-0 list-none gap-3 p-0">{group.positions.map((position) => <AssetCard key={position.asset.id} position={position} multiAsset={assetCount > 1} manualPriceInputs={manualPriceInputs} onManualPriceChange={onManualPriceChange} onUpdateReference={onUpdateReference} renderActions={renderActions} busy={busy} />)}</ul>}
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
