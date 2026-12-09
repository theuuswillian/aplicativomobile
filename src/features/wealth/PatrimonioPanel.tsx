import type { Dispatch, FormEvent, ReactNode, SetStateAction } from "react";
import { BellRing, CalendarClock, Coins, History, Pause, Play, Plus, Radar, Trash2, TrendingUp } from "lucide-react";
import { formatDateBR, todayInBrazil } from "../../lib/date";
import { decimalToBrlInput, decimalToCents, formatBrlInput, parseBrlAmount } from "../../lib/money";
import { normalizeInvestmentQuantity } from "../../lib/investment-input";
import { KIND_BY_ID, effectiveKind } from "../../domain/investment-types";
import type { calculateInvestmentSummary } from "../../domain/investments";
import type { OptionalModule } from "../../lib/load-status";
import type { AccountRow, IncomeEventRow, InvestmentAssetRow, RadarAlert, RadarFireRow } from "../../types/app";
import { ActionsMenu, Badge, Button, DatePicker, EmptyState, FormGrid, FormSheet, FormSubmit, InfoTip, Money, RowItem, RowList, SectionHeader } from "../../components/ui";
import { FixedIncomeHub } from "../investments/FixedIncomeHub";
import { PortfolioAllocation } from "../investments/PortfolioAllocation";
import { InvestmentClassCards } from "../investments/InvestmentClassCards";
import { PassiveIncomePanel } from "../investments/PassiveIncomePanel";
import type { IncomeCommitment, IncomeCoverage, PassiveIncomeSnapshot } from "../../domain/income-goals";
import { alertPriceStatus } from "../investments/portfolio-cards";

/** "1 alerta cadastrado" / "3 alertas cadastrados". */
function plural(count: number, singular: string, pluralForm: string): string {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

export type PatrimonioPanelProps = {
  hidden: boolean;
  investmentAssets: readonly InvestmentAssetRow[];
  incomeEvents: readonly IncomeEventRow[];
  investmentSummary: (assetId: string) => ReturnType<typeof calculateInvestmentSummary>;
  manualPriceInputs: Record<string, string>;
  setManualPriceInputs: Dispatch<SetStateAction<Record<string, string>>>;
  busy: boolean;
  alerts: readonly RadarAlert[];
  radarFires: readonly RadarFireRow[];
  assetClass: RadarAlert["asset_class"];
  setAssetClass: Dispatch<SetStateAction<RadarAlert["asset_class"]>>;
  symbol: string;
  setSymbol: Dispatch<SetStateAction<string>>;
  condition: RadarAlert["condition_type"];
  setCondition: Dispatch<SetStateAction<RadarAlert["condition_type"]>>;
  threshold: string;
  setThreshold: Dispatch<SetStateAction<string>>;
  investmentAssetId: string;
  setInvestmentAssetId: Dispatch<SetStateAction<string>>;
  investmentOperationType: "opening" | "buy" | "sell";
  setInvestmentOperationType: Dispatch<SetStateAction<"opening" | "buy" | "sell">>;
  investmentQuantity: string;
  setInvestmentQuantity: Dispatch<SetStateAction<string>>;
  investmentUnitPrice: string;
  setInvestmentUnitPrice: Dispatch<SetStateAction<string>>;
  investmentFees: string;
  setInvestmentFees: Dispatch<SetStateAction<string>>;
  investmentDate: string;
  setInvestmentDate: Dispatch<SetStateAction<string>>;
  incomeAssetId: string;
  setIncomeAssetId: Dispatch<SetStateAction<string>>;
  incomeEventType: IncomeEventRow["event_type"];
  setIncomeEventType: Dispatch<SetStateAction<IncomeEventRow["event_type"]>>;
  incomeAmount: string;
  setIncomeAmount: Dispatch<SetStateAction<string>>;
  incomeReferenceDate: string;
  setIncomeReferenceDate: Dispatch<SetStateAction<string>>;
  incomePaymentDate: string;
  setIncomePaymentDate: Dispatch<SetStateAction<string>>;
  incomeStatus: IncomeEventRow["status"];
  setIncomeStatus: Dispatch<SetStateAction<IncomeEventRow["status"]>>;
  incomeSettlementReady: boolean;
  incomeDestinationAccountId: string;
  setIncomeDestinationAccountId: Dispatch<SetStateAction<string>>;
  accounts: readonly AccountRow[];
  sheet: (id: string) => { open: boolean; onOpenChange: (open: boolean) => void };
  onUpdateReference: (event: FormEvent<HTMLFormElement>, asset: InvestmentAssetRow) => void;
  onAddTitle: () => void;
  onAddInvestment: () => void;
  renderActions: (asset: InvestmentAssetRow) => ReactNode;
  onCreateInvestmentOperation: (event: FormEvent<HTMLFormElement>) => void;
  onCreateAlert: (event: FormEvent<HTMLFormElement>) => void;
  onChangeAlert: (alert: RadarAlert, action: "ativar" | "desativar" | "excluir") => void;
  onCreateIncomeEvent: (event: FormEvent<HTMLFormElement>) => void;
  moduleNotice: (...modules: OptionalModule[]) => ReactNode;
  radarPriceStatus: (alert: RadarAlert) => ReactNode;
  passiveIncome: PassiveIncomeSnapshot;
  passiveIncomeCoverage: IncomeCoverage;
  passiveIncomeExpenses: { averageMonthlyExpenseCents: number; currentMonthExpenseCents: number; commitments: readonly IncomeCommitment[]; expenseBaseCents: number; expenseBaseLabel: string };
  onUpdateExpectedDividend: (assetId: string, value: string | null) => Promise<boolean>;
  onUpdateGoalYield: (goalId: string, annualPercent: number | null) => Promise<boolean>;
  onOpenIncomeGoals: () => void;
};

/**
 * Secao "Patrimônio e investimentos": renda fixa, carteira, radar de preços e proventos.
 * Extraida do App.tsx sem mudanca de comportamento; tudo chega por props.
 */
export function PatrimonioPanel({
  hidden,
  investmentAssets,
  incomeEvents,
  investmentSummary,
  manualPriceInputs,
  setManualPriceInputs,
  busy,
  alerts,
  radarFires,
  assetClass,
  setAssetClass,
  symbol,
  setSymbol,
  condition,
  setCondition,
  threshold,
  setThreshold,
  investmentAssetId,
  setInvestmentAssetId,
  investmentOperationType,
  setInvestmentOperationType,
  investmentQuantity,
  setInvestmentQuantity,
  investmentUnitPrice,
  setInvestmentUnitPrice,
  investmentFees,
  setInvestmentFees,
  investmentDate,
  setInvestmentDate,
  incomeAssetId,
  setIncomeAssetId,
  incomeEventType,
  setIncomeEventType,
  incomeAmount,
  setIncomeAmount,
  incomeReferenceDate,
  setIncomeReferenceDate,
  incomePaymentDate,
  setIncomePaymentDate,
  incomeStatus,
  setIncomeStatus,
  incomeSettlementReady,
  incomeDestinationAccountId,
  setIncomeDestinationAccountId,
  accounts,
  sheet,
  onUpdateReference,
  onAddTitle,
  onAddInvestment,
  renderActions,
  onCreateInvestmentOperation,
  onCreateAlert,
  onChangeAlert,
  onCreateIncomeEvent,
  moduleNotice,
  radarPriceStatus,
  passiveIncome,
  passiveIncomeCoverage,
  passiveIncomeExpenses,
  onUpdateExpectedDividend,
  onUpdateGoalYield,
  onOpenIncomeGoals,
}: PatrimonioPanelProps) {
  return (
    <section className="panel" id="patrimonio" hidden={hidden} aria-labelledby="patrimonio-title">
      <SectionHeader title="Patrimônio e investimentos" titleId="patrimonio-title" icon={TrendingUp} caption="Renda fixa, carteira, radar de preços e proventos" />
      <FixedIncomeHub
        assets={investmentAssets}
        incomeEvents={incomeEvents}
        investmentSummary={investmentSummary}
        manualPriceInputs={manualPriceInputs}
        onManualPriceChange={(assetId, value) => setManualPriceInputs((current) => ({ ...current, [assetId]: value }))}
        onUpdateReference={onUpdateReference}
        onAddTitle={onAddTitle}
        renderActions={renderActions}
        busy={busy}
      />
      <nav className="section-jump -mx-4 flex gap-2 overflow-x-auto px-4 py-0.5 [scrollbar-width:none] lg:mx-0 lg:px-0 [&>a]:inline-flex [&>a]:min-h-9 [&>a]:shrink-0 [&>a]:items-center [&>a]:rounded-pill [&>a]:border [&>a]:border-border [&>a]:bg-card [&>a]:px-3.5 [&>a]:text-[13px] [&>a]:font-medium [&>a]:whitespace-nowrap [&>a]:text-muted-foreground [&>a]:no-underline [&>a]:transition-colors [&>a:hover]:border-ring [&>a:hover]:text-foreground" aria-label="Atalhos do patrimônio">
        <a href="#patrimonio-renda-passiva">Renda passiva</a><a href="#patrimonio-radar">Radar</a><a href="#patrimonio-investimentos">Carteira</a><a href="#patrimonio-proventos">Proventos</a>
      </nav>
      <PassiveIncomePanel
        assets={investmentAssets}
        projection={passiveIncome}
        coverage={passiveIncomeCoverage}
        expenseBaseCents={passiveIncomeExpenses.expenseBaseCents}
        expenseBaseLabel={passiveIncomeExpenses.expenseBaseLabel}
        onUpdateExpectedDividend={onUpdateExpectedDividend}
        onUpdateGoalYield={onUpdateGoalYield}
        onOpenIncomeGoals={onOpenIncomeGoals}
        busy={busy}
      />
      <section className="subpanel grid min-w-0 content-start gap-4 rounded-card border border-border-soft bg-card shadow-surface p-4 lg:p-6" id="patrimonio-investimentos" aria-labelledby="investments-title">
        <SectionHeader title={<><span className="sm:hidden">Carteira</span><span className="hidden sm:inline">Carteira de investimentos</span></>} titleId="investments-title" icon={TrendingUp} caption={`${investmentAssets.length} ${investmentAssets.length === 1 ? "investimento" : "investimentos"}`}
          action={<Button variant="primary" icon={Plus} aria-label="Adicionar investimento" className="min-h-11 lg:min-h-10" onClick={onAddInvestment}><span className="sm:hidden" aria-hidden="true">Adicionar</span><span className="hidden sm:inline">Adicionar investimento</span></Button>} />
        {investmentAssets.length > 0 && <PortfolioAllocation assets={investmentAssets} investmentSummary={investmentSummary} onAddInvestment={onAddInvestment} />}
        {investmentAssets.length > 0 && <FormSheet {...sheet("operation")} label="Registrar operação" title="Registrar operação"><FormGrid onSubmit={(event) => void onCreateInvestmentOperation(event)}>
          <label>Ativo<select value={investmentAssetId} onChange={(event) => { const id = event.target.value; setInvestmentAssetId(id); const selected = investmentAssets.find((asset) => asset.id === id); if (selected?.current_price != null) setInvestmentUnitPrice(decimalToBrlInput(selected.current_price)); }} required>{investmentAssets.map((asset) => <option key={asset.id} value={asset.id}>{asset.symbol} · {asset.name}</option>)}</select></label>
          <label>Operação<select value={investmentOperationType} onChange={(event) => setInvestmentOperationType(event.target.value as "opening" | "buy" | "sell")}><option value="buy">Compra</option><option value="sell">Venda</option><option value="opening">Posição inicial</option></select></label>
          <label>{(() => { const selected = investmentAssets.find((item) => item.id === investmentAssetId); return selected && KIND_BY_ID[effectiveKind(selected)].mode === "amount" ? "Quantidade de títulos/cotas" : "Quantidade de cotas"; })()}<input inputMode="decimal" value={investmentQuantity} onChange={(event) => setInvestmentQuantity(event.target.value)} placeholder="Ex.: 10" required /></label>
          <label>{(() => { const selected = investmentAssets.find((item) => item.id === investmentAssetId); return selected && KIND_BY_ID[effectiveKind(selected)].mode === "amount" ? "Preço unitário / PU" : "Preço por cota"; })()} ({investmentAssets.find((item) => item.id === investmentAssetId)?.currency ?? "BRL"})<input inputMode="decimal" value={investmentUnitPrice} onChange={(event) => setInvestmentUnitPrice(event.target.value)} placeholder="Informe o preço de referência" required /></label>
          <label>Taxas ({investmentAssets.find((item) => item.id === investmentAssetId)?.currency ?? "BRL"})<input inputMode="decimal" value={investmentFees} onChange={(event) => setInvestmentFees(event.target.value)} required /></label>
          <DatePicker label="Data" value={investmentDate} onChange={(value) => setInvestmentDate(value)} required />
          <p className="rounded-control bg-elevated p-3 text-[13px] text-muted-foreground" aria-live="polite">Total estimado da operação: <strong className="tabular-nums text-foreground">{(() => { const q = Number(normalizeInvestmentQuantity(investmentQuantity)?.atoms ?? 0n) / 100_000_000; const p = Number(parseBrlAmount(investmentUnitPrice) ?? Number.NaN); const f = Number(parseBrlAmount(investmentFees, { allowZero: true }) ?? 0); const total = q * p + (investmentOperationType === "sell" ? -f : f); return Number.isFinite(total) && q > 0 && p > 0 ? <Money value={BigInt(Math.round(total * 100))} currency={investmentAssets.find((item) => item.id === investmentAssetId)?.currency ?? "BRL"} variant="inline" /> : "—"; })()}</strong></p>
          <FormSubmit disabled={busy}>Registrar operação</FormSubmit>
        </FormGrid></FormSheet>}
        {investmentAssets.length === 0 ? <EmptyState icon={TrendingUp} title="Sua carteira começa aqui" action={<Button variant="primary" onClick={onAddInvestment}>Adicionar primeiro investimento</Button>}>Cadastre ações, FIIs, fundos, renda fixa, cripto ou previdência e veja o total e a distribuição por classe.</EmptyState> : <InvestmentClassCards assets={investmentAssets} incomeEvents={incomeEvents} investmentSummary={investmentSummary} manualPriceInputs={manualPriceInputs} onManualPriceChange={(assetId, value) => setManualPriceInputs((current) => ({ ...current, [assetId]: value }))} onUpdateReference={onUpdateReference} renderActions={renderActions} busy={busy} />}
        <p className="helper-text m-0 inline-flex items-center gap-1">Preços informados são referências manuais, não cotações automáticas.<InfoTip label="Sobre preços de referência">Não alteram operações, saldos, custo médio nem resultado, e não alimentam o Radar. Ações, FIIs, cripto e renda fixa ainda não têm cotação automática.</InfoTip></p>
      </section>

      <section id="patrimonio-radar" className="subpanel radar-panel grid min-w-0 content-start gap-4 rounded-card border border-border-soft bg-card shadow-surface p-4 lg:p-6" aria-labelledby="radar-alerts-title">
      <SectionHeader titleId="radar-alerts-title" title="Radar de preços" icon={Radar} caption={plural(alerts.length, "alerta cadastrado", "alertas cadastrados")} />
      {moduleNotice("radar", "radar_historico")}
      <FormSheet {...sheet("alert")} label="Criar alerta de preço" title="Criar alerta de preço"><FormGrid onSubmit={(event) => void onCreateAlert(event)}>
        <label>Classe<select value={assetClass} onChange={(event) => setAssetClass(event.target.value as RadarAlert["asset_class"])}><option value="stock">Ação</option><option value="fii">FII</option><option value="etf">ETF</option><option value="bdr">BDR</option><option value="crypto">Cripto</option></select></label>
        <label>Ativo<input value={symbol} onChange={(event) => setSymbol(event.target.value.toUpperCase())} placeholder="Ex.: PETR4" maxLength={32} required /></label>
        <label>Condição<select value={condition} onChange={(event) => setCondition(event.target.value as RadarAlert["condition_type"])}><option value="above">Preço acima de</option><option value="below">Preço abaixo de</option><option value="daily_drop">Queda no dia (%)</option></select></label>
        <label>{condition === "daily_drop" ? "Queda (%)" : "Valor (R$)"}<input inputMode="decimal" value={threshold} onChange={(event) => setThreshold(condition === "daily_drop" ? event.target.value : formatBrlInput(event.target.value))} placeholder="0,00" required /></label>
        <FormSubmit disabled={busy}>Criar alerta</FormSubmit>
      </FormGrid></FormSheet>
      {alerts.length === 0 ? <EmptyState icon={BellRing} compact title="Nenhum alerta cadastrado" action={<Button variant="primary" icon={Plus} onClick={() => sheet("alert").onOpenChange(true)}>Criar alerta</Button>}>Você ainda não tem alertas cadastrados.</EmptyState> : (
        <ul className="alert-list m-0 grid list-none p-0">
          {alerts.map((alert) => <li key={alert.id} className="flex min-w-0 items-center gap-3 border-t border-border py-3 first:border-t-0 first:pt-0" data-enabled={alert.is_enabled ? "true" : "false"}>
            <div className="grid min-w-0 flex-1 gap-0.5"><strong className="text-body font-semibold text-foreground">{alert.symbol} {!alert.is_enabled && <Badge tone="neutral">Pausado</Badge>}{(() => { const distance = alertPriceStatus(alert, investmentAssets).distance; return <>{distance?.state === "triggered" && <Badge tone="accent">Gatilho atingido</Badge>}{distance?.state === "near" && <Badge tone="warning">Próximo do gatilho</Badge>}</>; })()}</strong><span className="text-caption text-foreground tabular-nums">{alert.asset_class.toUpperCase()} · {alert.condition_type === "above" ? "Acima de" : alert.condition_type === "below" ? "Abaixo de" : "Queda diária de"} {alert.condition_type === "daily_drop" ? `${Number(alert.threshold).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%` : <Money value={alert.threshold} variant="inline" />}</span>{radarPriceStatus(alert)}<small className="text-caption text-muted-foreground">Geração {alert.generation} · {alert.is_enabled ? "Ativo" : "Pausado"}</small></div>
            <ActionsMenu label={`Ações do alerta ${alert.symbol}`} disabled={busy} className="my-0 mr-[-10px]" items={[{ label: alert.is_enabled ? "Pausar" : "Reativar", icon: alert.is_enabled ? Pause : Play, onSelect: () => void onChangeAlert(alert, alert.is_enabled ? "desativar" : "ativar") }, { label: "Excluir", icon: Trash2, destructive: true, onSelect: () => void onChangeAlert(alert, "excluir") }]} />
          </li>)}
        </ul>
      )}
      <div className="radar-fire-history grid gap-3 border-t border-border pt-4">
        <SectionHeader as="h3" title="Últimos disparos" caption={plural(radarFires.length, "registrado", "registrados")} />
        {radarFires.length === 0 ? <EmptyState icon={History} compact title="Nenhum disparo ainda">Nenhum alerta disparado ainda.</EmptyState> : <RowList>{radarFires.slice(0, 20).map((fire) => {
          const alertId = fire.alert_key.split(":")[0];
          const alert = alerts.find((item) => item.id === alertId);
          return <RowItem key={fire.alert_key} title={<>{alert?.symbol ?? "Ativo"} · {alert?.condition_type === "daily_drop" ? "Queda diária" : alert?.condition_type === "above" ? "Preço acima" : "Preço abaixo"}</>} value={<>Preço observado: {Number(fire.observed_price).toLocaleString("pt-BR", { maximumFractionDigits: 8 })}</>} meta={<>Fonte: {fire.source ?? "não informada"} · Cotação de {fire.quote_observed_at ? new Date(fire.quote_observed_at).toLocaleString("pt-BR") : "horário indisponível"} · Alerta registrado {new Date(fire.fired_at).toLocaleString("pt-BR")}</>} />;
        })}</RowList>}
      </div>
      </section>

      <section className="subpanel grid min-w-0 content-start gap-4 rounded-card border border-border-soft bg-card shadow-surface p-4 lg:p-6" id="patrimonio-proventos" aria-labelledby="income-events-title">
        <SectionHeader title="Dividendos e proventos" titleId="income-events-title" icon={Coins} caption={`${incomeEvents.filter((item) => item.status === "received").length} recebidos`} />
        {investmentAssets.length === 0 ? <EmptyState icon={Coins} compact title="Nenhum ativo na carteira" action={<Button variant="primary" icon={Plus} onClick={onAddInvestment}>Adicionar investimento</Button>}>Cadastre um ativo para registrar dividendos, JCP e outros proventos.</EmptyState> : <>
          <FormSheet {...sheet("income")} label="Registrar provento" title="Registrar provento"><FormGrid onSubmit={(event) => void onCreateIncomeEvent(event)}>
            <label>Ativo<select value={incomeAssetId} onChange={(event) => setIncomeAssetId(event.target.value)} required>{investmentAssets.map((asset) => <option key={asset.id} value={asset.id}>{asset.symbol} · {asset.name}</option>)}</select></label>
            <label>Tipo<select value={incomeEventType} onChange={(event) => setIncomeEventType(event.target.value as IncomeEventRow["event_type"])}><option value="dividend">Dividendo</option><option value="jcp">Juros sobre capital próprio</option><option value="distribution">Distribuição</option><option value="coupon">Cupom</option><option value="interest">Juros</option><option value="amortization">Amortização</option><option value="other">Outro</option></select></label>
            <label>Valor (R$)<input inputMode="decimal" value={incomeAmount} onChange={(event) => setIncomeAmount(formatBrlInput(event.target.value))} placeholder="0,00" required /></label>
            <DatePicker label="Data de referência" value={incomeReferenceDate} onChange={(value) => setIncomeReferenceDate(value)} required />
            <DatePicker label="Data de pagamento" min={incomeReferenceDate} value={incomePaymentDate} onChange={(value) => setIncomePaymentDate(value)} />
            <label>Situação<select value={incomeStatus} onChange={(event) => { const next = event.target.value as IncomeEventRow["status"]; setIncomeStatus(next); if (next !== "received") setIncomeDestinationAccountId(""); }}><option value="announced">Anunciado</option><option value="planned">Previsto</option><option value="received" disabled={!incomeSettlementReady}>Recebido</option><option value="cancelled">Cancelado</option></select></label>
            {incomeStatus === "received" && incomeSettlementReady && <label>Destino do provento<select value={incomeDestinationAccountId} onChange={(event) => setIncomeDestinationAccountId(event.target.value)} required><option value="">Selecione a conta</option>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}{account.account_type === "investment" ? " · reinvestir no caixa da corretora" : " · receber na conta"}</option>)}</select></label>}
            {incomeStatus === "received" && !incomeSettlementReady && <p className="helper-text">O crédito em conta para proventos ainda não está disponível.</p>}
            {incomeStatus === "received" && investmentAssets.find((asset) => asset.id === incomeAssetId)?.currency === "USD" && <p className="helper-text">Proventos em USD não são creditados em conta (sem conversão de moeda).</p>}
            <FormSubmit disabled={busy}>Registrar provento</FormSubmit>
          </FormGrid></FormSheet>
        </>}
        {incomeEvents.length > 0 && <RowList>{incomeEvents.slice(0, 20).map((item) => {
          const asset = investmentAssets.find((entry) => entry.id === item.asset_id);
          const amount = item.status === "received" ? item.received_amount : item.announced_amount;
          return <RowItem key={item.id} title={<>{asset?.symbol ?? "Ativo"} · {item.event_type.toUpperCase()}</>} value={<><Money value={decimalToCents(amount)} currency={asset?.currency ?? "BRL"} variant="inline" className="font-semibold text-foreground" /> · {item.status === "received" ? (item.settlement_state === "settled" ? "Recebido · lançado no saldo" : "Recebido · sem conciliação") : item.status === "cancelled" ? "Cancelado" : item.status === "planned" ? "Previsto" : "Anunciado"}</>} meta={<>Referência: {formatDateBR(item.reference_date)}{item.payment_date ? ` · Pagamento: ${formatDateBR(item.payment_date)}` : ""}</>} />;
        })}</RowList>}
        <div className="income-calendar grid gap-1 rounded-card border border-border-soft bg-elevated p-4"><strong className="text-body font-semibold text-foreground">Próximos pagamentos</strong>{incomeEvents.filter((item) => item.payment_date && item.payment_date >= todayInBrazil() && ["announced","planned"].includes(item.status)).sort((a,b) => (a.payment_date ?? "").localeCompare(b.payment_date ?? "")).slice(0,6).map((item) => { const asset = investmentAssets.find((entry) => entry.id === item.asset_id); return <div key={item.id} className="grid grid-cols-[92px_minmax(0,1fr)_auto] items-center gap-2 border-t border-border py-2 text-[13px] first-of-type:border-t-0"><span className="text-muted-foreground tabular-nums">{formatDateBR(item.payment_date)}</span><b className="truncate font-semibold text-foreground">{asset?.symbol ?? "Ativo"}</b><Money value={decimalToCents(item.announced_amount)} currency={asset?.currency ?? "BRL"} className="text-foreground" /></div>; })}{!incomeEvents.some((item) => item.payment_date && item.payment_date >= todayInBrazil() && ["announced","planned"].includes(item.status)) && <EmptyState icon={CalendarClock} compact title="Nenhum pagamento futuro">Nenhum pagamento futuro cadastrado.</EmptyState>}</div>
        <p className="helper-text m-0">Valores lançados por você. Só os recebidos entram no total.</p>
      </section>
    </section>
  );
}
