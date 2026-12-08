import type { FormEvent, ReactNode } from "react";
import { Droplets, Landmark, Plus, ShieldCheck } from "lucide-react";
import type { IncomeEventRow, InvestmentAssetRow } from "../../types/app";
import { addIsoDays, daysBetweenIsoDates, formatDateBR, isIsoDate, todayInBrazil } from "../../lib/date";
import type { calculateInvestmentSummary } from "../../domain/investments";
import { Badge, Button, Card, Disclosure, EmptyState, Money, ProgressBar } from "../../components/ui";
import { effectiveKind } from "../../domain/investment-types";
import { buildAssetPosition, formatGainPercent } from "./portfolio-cards";
import { cn } from "@/lib/utils";

const EYEBROW = "inline-flex items-center gap-2 text-caption font-medium uppercase tracking-[.04em] text-muted-foreground";
const LABEL = "text-caption text-muted-foreground";
const TILE = "grid gap-0.5 rounded-control bg-elevated p-3";
const METRIC = "grid min-w-0 gap-0.5";
const METRIC_VALUE = "text-[13px] font-semibold tabular-nums text-foreground [overflow-wrap:anywhere]";
const DETAIL_VALUE = "text-[13px] font-medium text-foreground";
const TIMELINE_ROW = "flex flex-wrap justify-between gap-2 text-caption text-muted-foreground";
const TAG = "inline-flex items-center gap-1.5 rounded-pill border border-border px-2.5 py-0.5 text-caption text-muted-foreground";
const LEARNING = [
  ["Prefixado", "Taxa definida na contratação. O valor combinado depende de manter o título até o vencimento."],
  ["Pós-fixado", "Acompanha um indicador, como CDI ou Selic. O resultado varia conforme esse indicador ao longo do tempo."],
  ["Híbrido", "Combina inflação (IPCA) com uma taxa adicional. Ajuda a proteger o poder de compra no longo prazo."],
] as const;

type FixedIncomeHubProps = {
  assets: readonly InvestmentAssetRow[];
  incomeEvents: readonly IncomeEventRow[];
  investmentSummary: (assetId: string) => ReturnType<typeof calculateInvestmentSummary>;
  manualPriceInputs: Record<string, string>;
  onManualPriceChange: (assetId: string, value: string) => void;
  onUpdateReference: (event: FormEvent<HTMLFormElement>, asset: InvestmentAssetRow) => void;
  onAddTitle: () => void;
  /** Editar/excluir e histórico de operações de cada título. */
  renderActions?: (asset: InvestmentAssetRow) => ReactNode;
  busy: boolean;
};

/** Renda fixa: capital aplicado, prazos, taxas e referência manual por título. */
export function FixedIncomeHub({ assets, incomeEvents, investmentSummary, manualPriceInputs, onManualPriceChange, onUpdateReference, onAddTitle, renderActions, busy }: FixedIncomeHubProps) {
  const fixedIncomeAssets = assets.filter((asset) => effectiveKind(asset) === "fixed_income");
  const positions = fixedIncomeAssets.map((asset) => buildAssetPosition(asset, investmentSummary(asset.id), incomeEvents));
  const totalInvested = positions.reduce((total, position) => total + position.cost, 0);
  const totalReceived = positions.reduce((total, position) => total + position.dividends, 0);
  const maturityDates = fixedIncomeAssets.map((asset) => String((asset.metadata?.fixed_income as Record<string, unknown> | undefined)?.maturity_date ?? "")).filter(Boolean);
  const today = todayInBrazil();
  const thirtyDaysFromToday = addIsoDays(today, 30);
  const upcoming = maturityDates.filter((date) => isIsoDate(date) && date >= today && date <= thirtyDaysFromToday).length;
  return <Card className="fixed-income-hub gap-4" id="patrimonio-renda-fixa" aria-labelledby="fixed-income-title">
    <header className="flex justify-between gap-3">
      <div className="grid min-w-0 gap-1">
        <span className={EYEBROW}>RENDA FIXA · VISÃO INTELIGENTE</span>
        <h3 id="fixed-income-title" className="text-xl font-bold tracking-tight">Seu dinheiro em movimento</h3>
        <p className="text-[13px] text-muted-foreground">Acompanhe prazos, taxas, capital aplicado e rendimentos sem confundir projeções com resultados reais.</p>
      </div>
      <span className="grid size-10 shrink-0 place-items-center rounded-control bg-primary-soft text-primary" aria-hidden="true"><Landmark size={20} strokeWidth={1.75} /></span>
    </header>
    <div className="@container grid gap-2 rounded-card border border-border-soft bg-background p-4">
      <div className="grid gap-0.5">
        <span className={LABEL}>Capital aplicado</span>
        <Money value={totalInvested} variant="figure" className="text-[clamp(24px,9cqi,30px)] leading-tight text-foreground" />
        <small className={LABEL}>{fixedIncomeAssets.length} {fixedIncomeAssets.length === 1 ? "título na carteira" : "títulos na carteira"}</small>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <div className={TILE}><span className={LABEL}>Rendimentos recebidos</span><Money value={totalReceived} className="text-body text-foreground" /></div>
        <div className={TILE}><span className={LABEL}>Vencimentos em 30 dias</span><strong className="text-body font-semibold tabular-nums text-foreground">{upcoming}</strong></div>
      </div>
    </div>
    <Disclosure summary="Entenda a renda fixa sem complicação">
      <p className="text-[13px] text-muted-foreground">Na renda fixa, você empresta recursos a um banco, ao governo ou a uma empresa e recebe conforme as condições do título. A previsibilidade depende do tipo de taxa e de respeitar as condições de resgate.</p>
      <div className="grid gap-2 min-[560px]:grid-cols-3">
        {LEARNING.map(([title, text]) => <div key={title} className="grid gap-0.5 rounded-control bg-surface p-3 text-[13px]"><strong className="text-foreground">{title}</strong><span className="text-muted-foreground">{text}</span></div>)}
      </div>
      <p className="text-[13px] text-muted-foreground">Resgatar antes do prazo pode mudar o resultado. Confira sempre liquidez, carência, emissor, taxas e tributação.</p>
    </Disclosure>
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <div className="grid"><strong className="text-section font-semibold text-foreground">Seus títulos</strong><span className={LABEL}>{fixedIncomeAssets.length ? "Acompanhamento individual" : "Comece sua carteira"}</span></div>
      <Button variant="secondary" icon={Plus} className="min-h-11 lg:min-h-10" onClick={onAddTitle}>Novo título</Button>
    </div>
    {fixedIncomeAssets.length === 0 ? <EmptyState icon={Landmark} title="Sua renda fixa começa aqui" action={<Button variant="primary" className="min-h-11 lg:min-h-10" onClick={onAddTitle}>Cadastrar primeiro título</Button>}>Cadastre CDB, LCI, LCA, Tesouro ou outros títulos e acompanhe cada etapa até o vencimento.</EmptyState> : <div className="grid gap-3">
      {fixedIncomeAssets.map((asset) => {
        const metadata = (asset.metadata?.fixed_income ?? {}) as Record<string, unknown>;
        const summary = investmentSummary(asset.id);
        const position = buildAssetPosition(asset, summary, incomeEvents);
        const invested = position.cost;
        const received = position.dividends;
        const product = String(metadata.product ?? asset.name);
        const issuer = String(metadata.issuer ?? "");
        const indexer = String(metadata.indexer ?? "");
        const rate = String(metadata.annual_rate_percent ?? "");
        const maturity = String(metadata.maturity_date ?? "");
        const start = String(metadata.start_date ?? "");
        const maturityValid = isIsoDate(maturity);
        const startValid = isIsoDate(start);
        const daysLeft = maturityValid ? daysBetweenIsoDates(today, maturity) : null;
        const elapsed = startValid && maturityValid && maturity > start
          ? Math.max(0, Math.min(100, daysBetweenIsoDates(start, today) / daysBetweenIsoDates(start, maturity) * 100))
          : null;
        const progress = elapsed === null ? 0 : elapsed;
        const frequency = ({daily:"Diário (dias úteis)",monthly:"Mensal",semiannual:"Semestral",at_maturity:"No vencimento"} as Record<string,string>)[String(metadata.yield_frequency ?? "")] ?? "Não informado";
        const rateLabel = indexer === "CDI" ? rate + "% do CDI" : indexer === "SELIC" ? rate + "% da Selic" : indexer === "IPCA" ? "IPCA + " + rate + "% a.a." : indexer === "PREFIXADO" ? rate + "% a.a. prefixado" : indexer === "POUPANCA" ? "Rendimento da poupança" : "Taxa não informada";
        const productKey = product.toLocaleUpperCase("pt-BR");
        const taxLabel = ["LCI","LCA","CRI","CRA","POUPANÇA"].includes(productKey) ? "Isenção de IR para pessoa física, conforme regras do produto" : ["CDB","LC","TESOURO SELIC","TESOURO IPCA+","TESOURO PREFIXADO"].includes(productKey) ? "IR regressivo sobre o rendimento; IOF pode incidir antes de 30 dias" : "Tributação depende das características do título";
        const fgcEligible = ["CDB","LCI","LCA","LC","POUPANÇA"].includes(productKey);
        const hasPosition = summary.quantity > 0;
        const progressValue = maturity && daysLeft !== null && daysLeft < 0 ? 100 : progress;
        return <article className="grid min-w-0 gap-3 rounded-card border border-border-soft bg-background p-4" key={asset.id}>
          <div className="grid grid-cols-[40px_minmax(0,1fr)] items-center gap-3"><span className="grid size-10 place-items-center rounded-control bg-primary-soft text-primary" aria-hidden="true"><Landmark size={18} strokeWidth={1.75} /></span><div className="grid min-w-0"><strong className="truncate text-foreground">{asset.name}</strong><span className={LABEL}>{product}{issuer ? " · " + issuer : ""}</span></div><Badge className="col-span-full justify-self-start" tone={!maturity && daysLeft === null ? "neutral" : !maturityValid ? "warning" : daysLeft !== null && daysLeft < 0 ? "negative" : daysLeft !== null && daysLeft <= 30 ? "warning" : "positive"}>{!maturity ? "Prazo aberto" : !maturityValid ? "Revisar vencimento" : daysLeft !== null && daysLeft < 0 ? "Vencido" : daysLeft !== null && daysLeft <= 30 ? "Próximo do vencimento" : "Em andamento"}</Badge></div>
          <div className="grid gap-0.5 rounded-control bg-elevated p-3"><strong className="text-xl font-bold tabular-nums text-primary">{rateLabel}</strong><span className={LABEL}>{indexer === "CDI" ? "Acompanha o CDI; o percentual contratado não é uma taxa anual fixa" : indexer === "SELIC" ? "Acompanha a taxa Selic conforme a regra do título" : indexer === "IPCA" ? "Combina inflação medida pelo IPCA com uma taxa adicional" : indexer === "POUPANCA" ? "Segue a regra oficial da poupança (TR + 0,5% ao mês ou 70% da Selic)" : "Taxa definida na contratação, sujeita às condições de vencimento"}</span></div>
          <div className="grid grid-cols-2 gap-2 min-[560px]:grid-cols-4"><div className={METRIC}><span className={LABEL}>Capital investido</span><strong className={METRIC_VALUE}><Money value={invested} /></strong></div><div className={METRIC}><span className={LABEL}>Rendimentos recebidos</span><strong className={METRIC_VALUE}><Money value={received} /></strong></div><div className={METRIC}><span className={LABEL}>Rendimento acumulado</span><strong className={METRIC_VALUE}><Money value={position.accruedYield} tone="auto" />{position.accruedYieldPercent !== null && ` (${formatGainPercent(position.accruedYieldPercent)})`}</strong>{position.estimated && <span className={LABEL}>parcial — sem preço de referência</span>}</div><div className={METRIC}><span className={LABEL}>Quantidade</span><strong className={METRIC_VALUE}>{summary.quantity.toLocaleString("pt-BR",{maximumFractionDigits:8})}</strong></div></div>
          <div className="grid gap-2">
            <div className={TIMELINE_ROW}><span>{maturityValid ? daysLeft !== null && daysLeft < 0 ? "Prazo encerrado" : "Prazo até o vencimento" : maturity ? "Data de vencimento inválida" : "Prazo de vencimento não cadastrado"}</span><strong className="font-semibold tabular-nums text-foreground">{maturityValid ? Math.round(progressValue) + "%" : "—"}</strong></div>
            <ProgressBar value={progressValue} label={"Prazo decorrido de " + asset.name} />
            <div className={TIMELINE_ROW}><span className="tabular-nums">Início: {startValid ? formatDateBR(start) : "Não informado"}</span><strong className="font-semibold tabular-nums text-foreground">{maturityValid ? daysLeft !== null && daysLeft < 0 ? "Venceu em " + formatDateBR(maturity) : daysLeft + " dias restantes" : maturity ? "Revise a data cadastrada" : "Sem data definida"}</strong></div>
          </div>
          <div className="flex flex-wrap gap-2"><span className={TAG}><ShieldCheck size={14} strokeWidth={1.75} aria-hidden="true" />{fgcEligible ? "Pode ter cobertura FGC*" : "Sem cobertura FGC"}</span><span className={TAG}><Droplets size={14} strokeWidth={1.75} aria-hidden="true" />{String(metadata.liquidity ?? "unknown") === "daily" ? "Liquidez diária" : String(metadata.liquidity ?? "unknown") === "at_maturity" ? "Resgate no vencimento" : String(metadata.liquidity ?? "unknown") === "grace_period" ? "Após carência" + (metadata.grace_period_days ? " de " + metadata.grace_period_days + " dias" : "") : "Liquidez não informada"}</span></div>
          <Disclosure summary="Detalhes, impostos e atualização" className="bg-surface"><div className="grid grid-cols-2 gap-3"><div className={METRIC}><span className={LABEL}>Indexador</span><strong className={DETAIL_VALUE}>{indexer || "Não informado"}</strong></div><div className={METRIC}><span className={LABEL}>Periodicidade</span><strong className={DETAIL_VALUE}>{frequency}</strong></div><div className={cn(METRIC, "col-span-full")}><span className={LABEL}>Tributação</span><strong className={DETAIL_VALUE}>{taxLabel}</strong></div><div className={cn(METRIC, "col-span-full")}><span className={LABEL}>Garantia</span><strong className={DETAIL_VALUE}>{fgcEligible ? "Verifique elegibilidade do emissor e limites do FGC (até R$ 250 mil por CPF e conglomerado)" : "Não é coberto pelo FGC"}</strong></div></div>
            {hasPosition && <p className="text-[13px] text-muted-foreground">O rendimento acumulado soma valorização, rendimentos recebidos e resultado realizado.{position.estimated ? " Sem preço de referência, considera só os valores recebidos e realizados." : ""} Amortização (devolução de principal) não conta como rendimento.</p>}
            <form className="grid gap-2" onSubmit={(event) => onUpdateReference(event, asset)}><label>Valor unitário de referência informado manualmente<input className="tabular-nums" inputMode="decimal" value={manualPriceInputs[asset.id] ?? ""} onChange={(event) => onManualPriceChange(asset.id, event.target.value)} placeholder="Ex.: 15.000,00" disabled={busy}/></label><Button variant="secondary" type="submit" className="min-h-11 lg:min-h-10" disabled={busy || !(manualPriceInputs[asset.id] ?? "").trim()}>Atualizar referência</Button></form>
            <p className="text-caption text-muted-foreground">*A cobertura do FGC depende do produto e da instituição, respeita o limite de R$ 250 mil por CPF por instituição ou conglomerado e o teto global de R$ 1 milhão em quatro anos. A barra mostra o tempo decorrido, não o rendimento.</p>
          </Disclosure>
          {renderActions?.(asset)}
        </article>;
      })}
    </div>}
  </Card>;
}
