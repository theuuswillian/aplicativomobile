import { PieChart, Plus } from "lucide-react";
import type { InvestmentAssetRow } from "../../types/app";
import type { calculateInvestmentSummary } from "../../domain/investments";
import { DonutChart } from "../../components/charts/DonutChart";
import { CHART_PALETTE } from "../../components/charts/palette";
import { Button, EmptyState, Money, SectionHeader } from "../../components/ui";
import { KIND_BY_ID, effectiveKind } from "../../domain/investment-types";

type PortfolioAllocationProps = {
  assets: readonly InvestmentAssetRow[];
  investmentSummary: (assetId: string) => ReturnType<typeof calculateInvestmentSummary>;
  /** Abre o formulário de novo investimento (ação do estado vazio); sem ele, o vazio fica sem ação. */
  onAddInvestment?: () => void;
};

type AllocationRow = { key: string; label: string; amount: number; hint?: string };


function AllocationGroup({ title, rows, currency }: { title: string; rows: AllocationRow[]; currency: "BRL" | "USD" }) {
  const total = rows.reduce((sum, item) => sum + item.amount, 0);
  if (!total) return null;
  const colorByKey = new Map(rows.map((item, index) => [item.key, CHART_PALETTE[index % CHART_PALETTE.length]]));
  return <div className="grid gap-3">
    <strong className="text-caption font-medium text-muted-foreground">{title} · {currency}</strong>
    <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-5">
      <DonutChart size={112} thickness={12}
        label={`Gráfico ${title}, total ${new Intl.NumberFormat("pt-BR", { style: "currency", currency }).format(total)}`}
        centerValue={new Intl.NumberFormat("pt-BR", { style: "currency", currency, notation: "compact", maximumFractionDigits: 1 }).format(total)}
        segments={rows.map((item) => ({ key: item.key, value: item.amount, color: colorByKey.get(item.key) ?? CHART_PALETTE[0] }))} />
      <ul className="m-0 grid min-w-0 list-none p-0">{[...rows].sort((a, b) => b.amount - a.amount).map((item) => <li key={item.key} className="grid grid-cols-[8px_minmax(0,1fr)_auto] items-center gap-2 border-t border-border py-1.5 text-[13px] first:border-t-0">
        <span className="size-2 rounded-[3px]" style={{ background: colorByKey.get(item.key) }} aria-hidden="true" />
        <span className="grid min-w-0"><strong className="truncate text-[13px] font-semibold text-foreground">{item.label}</strong>{item.hint && <small className="text-caption text-muted-foreground">{item.hint}</small>}</span>
        <b className="text-[13px] font-semibold tabular-nums text-foreground">{(item.amount / total * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%</b>
      </li>)}</ul>
    </div>
  </div>;
}

/** Distribuição da carteira por ativo e por classe, separada por moeda (sem conversão cambial). */
export function PortfolioAllocation({ assets, investmentSummary, onAddInvestment }: PortfolioAllocationProps) {
  const baseRows = assets.map((asset) => {
    const summary = investmentSummary(asset.id);
    const manualValue = asset.current_price != null ? Math.max(0, Number(asset.current_price) * summary.quantity) : 0;
    return { asset, amount: summary.quantity > 0 ? (manualValue > 0 ? manualValue : summary.costBasisCents / 100) : 0, estimated: asset.current_price == null };
  }).filter((item) => Number.isFinite(item.amount) && item.amount > 0);

  return <div className="grid gap-4 rounded-card border border-border-soft bg-elevated p-4" aria-label="Distribuição da carteira">
    <SectionHeader as="h3" title="Alocação da carteira" caption="Por ativo e classe" icon={PieChart} />
    {baseRows.length > 0 ? (["BRL", "USD"] as const).map((currency) => {
      const rows = baseRows.filter((item) => item.asset.currency === currency);
      if (!rows.length) return null;
      const byAsset = rows.map((item) => ({ key: item.asset.id, label: KIND_BY_ID[effectiveKind(item.asset)].mode === "market" ? item.asset.symbol : item.asset.name, amount: item.amount, hint: item.estimated ? "Custo investido · sem cotação" : "Preço de referência manual" }));
      const byClassMap = new Map<string, number>();
      rows.forEach((item) => { const kind = effectiveKind(item.asset); byClassMap.set(kind, (byClassMap.get(kind) ?? 0) + item.amount); });
      const byClass = [...byClassMap.entries()].map(([key, amount]) => ({ key, label: KIND_BY_ID[key as keyof typeof KIND_BY_ID]?.label ?? key, amount }));
      const total = rows.reduce((sum, item) => sum + item.amount, 0);
      return <div className="grid gap-5" key={currency}>
        <div className="portfolio-total @container grid gap-0.5 rounded-card border border-border bg-card p-4">
          <span className="text-[13px] text-muted-foreground">Total na carteira · {currency}</span>
          <strong className="text-[clamp(24px,8cqi,28px)] leading-tight tabular-nums text-foreground"><Money value={total} currency={currency} variant="figure" /></strong>
          <small className="text-[13px] text-muted-foreground">{rows.length} {rows.length === 1 ? "investimento com posição" : "investimentos com posição"}</small>
        </div>
        <ul className="portfolio-class-bars m-0 grid list-none gap-3 p-0" aria-label={`Distribuição por classe em ${currency}`}>
          {[...byClass].sort((a, b) => b.amount - a.amount).map((item) => <li key={item.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-[13px]">
            <span className="text-foreground">{item.label}</span>
            <Money value={item.amount} currency={currency} className="text-foreground" />
            <span className="h-1.5 overflow-hidden rounded-pill bg-elevated" aria-hidden="true"><span className="block h-full rounded-[inherit]" style={{ width: `${Math.max(2, item.amount / total * 100)}%`, background: CHART_PALETTE[byClass.findIndex((entry) => entry.key === item.key) % CHART_PALETTE.length] }} /></span>
            <small className="text-right text-caption tabular-nums text-muted-foreground">{(item.amount / total * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%</small>
          </li>)}
        </ul>
        <AllocationGroup title="Por classe" rows={byClass} currency={currency} />
        <AllocationGroup title="Por ativo" rows={byAsset} currency={currency} />
      </div>;
    }) : <EmptyState icon={PieChart} compact title="Sem distribuição ainda" action={onAddInvestment ? <Button variant="primary" icon={Plus} onClick={onAddInvestment}>Adicionar investimento</Button> : undefined}>Registre operações para visualizar a distribuição da carteira.</EmptyState>}
    <p className="text-caption leading-relaxed text-muted-foreground">A distribuição usa preço de referência manual quando disponível; nos demais ativos, usa o custo investido. Valores em BRL e USD são separados para não misturar moedas. Não representa cotação de mercado nem rentabilidade atual.</p>
  </div>;
}
