import { useMemo, useState } from "react";
import type { FormEvent } from "react";
import { Calculator, CalendarClock, Check, ChevronRight, Coins, Info, Landmark, Pencil, Sparkles, TrendingUp, Wallet } from "lucide-react";
import type { AssetMonthlyProjection, IncomeCoverage, PassiveIncomeSnapshot } from "../../domain/income-goals";
import { normalizeManualReferencePrice } from "../../domain/investments";
import { formatDateBR } from "../../lib/date";
import { decimalToCents, formatBrlInput, parseBrlAmount } from "../../lib/money";
import { Badge, Button, Card, Disclosure, EmptyState, GoalProgress, Money } from "../../components/ui";
import { cn } from "@/lib/utils";
import type { InvestmentAssetRow } from "../../types/app";

const LABEL = "text-caption text-muted-foreground";
const asCents = (cents: number) => BigInt(Math.round(Number.isFinite(cents) ? cents : 0));

function money(cents: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
}

const BASIS_LABEL: Record<AssetMonthlyProjection["basis"], string> = {
  last: "Último provento",
  expected: "Dividendo esperado",
  average12m: "Média de 12 meses",
  fixed_income: "Taxa contratada",
  none: "Sem projeção",
};

const CLASS_LABEL: Record<string, string> = {
  fii: "FIIs",
  stock: "Ações",
  etf: "ETFs",
  bdr: "BDRs",
  fixed_income: "Renda fixa",
};

function formatQuantity(quantity: number): string {
  return quantity.toLocaleString("pt-BR", { maximumFractionDigits: 8 });
}

function formatPerShare(cents: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2, maximumFractionDigits: 4 }).format(cents / 100);
}

interface Props {
  assets: readonly InvestmentAssetRow[];
  projection: PassiveIncomeSnapshot;
  coverage: IncomeCoverage;
  /** Base da comparação de cobertura, em centavos (média mensal ou mês atual). */
  expenseBaseCents: number;
  expenseBaseLabel: string;
  onUpdateExpectedDividend: (assetId: string, value: string | null) => Promise<boolean>;
  onUpdateGoalYield: (goalId: string, annualPercent: number | null) => Promise<boolean>;
  onOpenIncomeGoals: () => void;
  busy: boolean;
}

type SimulatorOption =
  | { id: string; label: string; kind: "shares"; perShareCents: number }
  | { id: string; label: string; kind: "value"; monthlyRate: number };

export function PassiveIncomePanel({
  assets, projection, coverage, expenseBaseCents, expenseBaseLabel,
  onUpdateExpectedDividend, onUpdateGoalYield, onOpenIncomeGoals, busy,
}: Props) {
  const [editingDividendFor, setEditingDividendFor] = useState<string | null>(null);
  const [dividendInput, setDividendInput] = useState("");
  const [editingYieldFor, setEditingYieldFor] = useState<string | null>(null);
  const [yieldInput, setYieldInput] = useState("");
  const [notice, setNotice] = useState("");
  const [simulatorId, setSimulatorId] = useState("");
  const [simulatorExtra, setSimulatorExtra] = useState("");

  const groups = useMemo(() => {
    const ordered: { label: string; items: AssetMonthlyProjection[] }[] = [];
    for (const item of projection.perAsset) {
      const label = CLASS_LABEL[item.assetClass] ?? "Outros";
      const group = ordered.find((entry) => entry.label === label);
      if (group) group.items.push(item);
      else ordered.push({ label, items: [item] });
    }
    return ordered;
  }, [projection]);

  const simulatorOptions = useMemo<SimulatorOption[]>(() => {
    const options: SimulatorOption[] = [];
    for (const item of projection.perAsset) {
      if (item.monthlyPerShareCents === null || item.quantity <= 0) continue;
      if (item.basis === "none") continue;
      options.push({
        id: `asset:${item.assetId}`,
        label: `${item.symbol} — ${formatPerShare(item.monthlyPerShareCents)}/cota por mês`,
        kind: "shares",
        perShareCents: item.monthlyPerShareCents,
      });
    }
    for (const item of projection.perAsset) {
      if (item.assetClass !== "fixed_income") continue;
      const asset = assets.find((entry) => entry.id === item.assetId);
      const config = asset?.metadata?.fixed_income;
      const rate = config && typeof config === "object" && !Array.isArray(config)
        ? Number(String((config as Record<string, unknown>).annual_rate_percent ?? "").replace(",", "."))
        : NaN;
      if (!Number.isFinite(rate) || rate <= 0) continue;
      options.push({
        id: `fixed:${item.assetId}`,
        label: `${item.symbol} — ${rate.toLocaleString("pt-BR")}% ao ano`,
        kind: "value",
        monthlyRate: Math.pow(1 + rate / 100, 1 / 12) - 1,
      });
    }
    for (const goal of projection.savings) {
      if (goal.annualRatePercent === null) continue;
      options.push({
        id: `goal:${goal.goalId}`,
        label: `${goal.name} — ${goal.annualRatePercent.toLocaleString("pt-BR")}% ao ano`,
        kind: "value",
        monthlyRate: Math.pow(1 + goal.annualRatePercent / 100, 1 / 12) - 1,
      });
    }
    return options;
  }, [assets, projection]);

  const simulator = useMemo(() => {
    const option = simulatorOptions.find((entry) => entry.id === simulatorId);
    if (!option) return null;
    if (option.kind === "shares") {
      const quantity = Number(simulatorExtra.replace(",", "."));
      if (!Number.isFinite(quantity) || quantity <= 0) return { deltaCents: 0, valid: false };
      return { deltaCents: Math.round(quantity * option.perShareCents), valid: true };
    }
    const valueCents = parseBrlAmount(simulatorExtra);
    if (!valueCents) return { deltaCents: 0, valid: false };
    return { deltaCents: Math.round(Number(decimalToCents(valueCents)) * option.monthlyRate), valid: true };
  }, [simulatorOptions, simulatorId, simulatorExtra]);

  async function saveDividend(event: FormEvent<HTMLFormElement>, assetId: string) {
    event.preventDefault();
    const normalized = normalizeManualReferencePrice(dividendInput);
    if (!normalized || Number(normalized) <= 0) {
      setNotice("Informe um dividendo por cota maior que zero.");
      return;
    }
    const ok = await onUpdateExpectedDividend(assetId, normalized);
    if (ok) {
      setEditingDividendFor(null);
      setDividendInput("");
      setNotice("Dividendo esperado salvo. A projeção já foi atualizada.");
    }
  }

  async function saveYield(event: FormEvent<HTMLFormElement>, goalId: string) {
    event.preventDefault();
    const rate = Number(yieldInput.replace(",", "."));
    if (!Number.isFinite(rate) || rate <= 0 || rate > 1000) {
      setNotice("Informe uma taxa anual entre 0 e 1000%.");
      return;
    }
    const ok = await onUpdateGoalYield(goalId, rate);
    if (ok) {
      setEditingYieldFor(null);
      setYieldInput("");
      setNotice("Taxa anual salva. A projeção já foi atualizada.");
    }
  }

  const hasAssets = projection.perAsset.length > 0;
  const hasSavings = projection.savings.length > 0;

  return <Card id="patrimonio-renda-passiva" className="scroll-mt-[72px] gap-4" title="Sua renda passiva" titleId="passive-income-title" icon={Coins} caption="O que seus investimentos e caixinhas devem pagar por mês — atualizado quando você mexe na carteira." action={<Badge tone="accent"><Sparkles size={14} aria-hidden="true" /> Projeção automática</Badge>}>
    <div className="@container grid gap-2 rounded-card border border-border-soft bg-elevated p-4">
      <div className="flex flex-wrap justify-between gap-2 text-caption text-muted-foreground"><span>Renda mensal projetada</span><span className="inline-flex items-center gap-1"><TrendingUp size={15} aria-hidden="true" /> Atualizada com sua carteira</span></div>
      <Money value={asCents(projection.projectedMonthlyCents)} variant="figure" className="text-[clamp(26px,10cqi,32px)] leading-tight text-foreground" />
      <small className={LABEL}>
        {projection.projectedMonthlyCents > 0
          ? "FIIs pelo último provento, ações pela média de 12 meses, renda fixa pela taxa contratada e caixinhas pela taxa informada."
          : "Nenhuma renda projetada ainda — informe o dividendo esperado de um FII ou a taxa de uma caixinha abaixo."}
      </small>
    </div>

    {!hasAssets && !hasSavings ? <EmptyState icon={Coins} title="Nada para projetar ainda" action={<Button variant="primary" onClick={onOpenIncomeGoals}>Ver metas de rendimento</Button>}>Adicione um FII, uma ação, um título de renda fixa ou uma caixinha com rendimento para ver aqui quanto entra por mês.</EmptyState> : <>
      {groups.map((group) => <div key={group.label} className="grid gap-2">
        <strong className="text-section font-semibold text-foreground">{group.label}</strong>
        <ul className="m-0 grid list-none gap-2 p-0">
          {group.items.map((item) => {
            const editing = editingDividendFor === item.assetId;
            const needsDividend = item.basis === "none" && item.assetClass !== "fixed_income";
            return <li key={item.assetId} className="grid gap-2 rounded-card border border-border-soft bg-elevated p-4">
              <div className="flex min-w-0 items-start justify-between gap-2">
                <div className="grid min-w-0 gap-0.5">
                  <strong className="truncate text-body font-semibold text-foreground">{item.symbol}</strong>
                  <span className="truncate text-caption text-muted-foreground">{item.name}</span>
                  <span className="text-caption text-muted-foreground tabular-nums">
                    {item.quantity > 0 ? `${formatQuantity(item.quantity)} cotas` : "Sem posição registrada"}
                    {item.monthlyPerShareCents !== null && item.monthlyPerShareCents > 0 ? ` · ${formatPerShare(item.monthlyPerShareCents)}/cota` : ""}
                    {` · ${BASIS_LABEL[item.basis]}`}
                  </span>
                </div>
                <Money value={asCents(item.monthlyCents)} variant="inline" className="shrink-0 text-body font-semibold text-foreground" />
              </div>
              {needsDividend && !editing && <Button variant="quiet" className="justify-self-start" icon={Pencil} onClick={() => { setEditingDividendFor(item.assetId); setDividendInput(""); setNotice(""); }} disabled={busy}>Informar dividendo esperado por cota</Button>}
              {item.basis === "expected" && !editing && <Button variant="quiet" className="justify-self-start" icon={Pencil} onClick={() => { setEditingDividendFor(item.assetId); setDividendInput(""); setNotice(""); }} disabled={busy}>Alterar dividendo esperado</Button>}
              {editing && <form className="grid gap-2" onSubmit={(event) => void saveDividend(event, item.assetId)}>
                <label>Dividendo esperado por cota (R$)<input inputMode="decimal" value={dividendInput} onChange={(event) => setDividendInput(event.target.value)} placeholder="Ex.: 0,10" required /></label>
                <small className={LABEL}>Usado para projetar a renda mensal deste ativo até o primeiro provento ser registrado.</small>
                <div className="flex flex-wrap gap-2">
                  <Button variant="primary" type="submit" disabled={busy}>Salvar projeção</Button>
                  <Button variant="quiet" type="button" onClick={() => { setEditingDividendFor(null); setDividendInput(""); }} disabled={busy}>Cancelar</Button>
                </div>
              </form>}
            </li>;
          })}
        </ul>
      </div>)}

      {hasSavings && <div className="grid gap-2">
        <strong className="text-section font-semibold text-foreground">Caixinhas</strong>
        <ul className="m-0 grid list-none gap-2 p-0">
          {projection.savings.map((goal) => {
            const editing = editingYieldFor === goal.goalId;
            return <li key={goal.goalId} className="grid gap-2 rounded-card border border-border-soft bg-elevated p-4">
              <div className="flex min-w-0 items-start justify-between gap-2">
                <div className="grid min-w-0 gap-0.5">
                  <strong className="truncate text-body font-semibold text-foreground">{goal.name}</strong>
                  <span className="text-caption text-muted-foreground tabular-nums">Saldo <Money value={asCents(goal.principalCents)} variant="inline" />{goal.annualRatePercent !== null ? ` · ${goal.annualRatePercent.toLocaleString("pt-BR")}% ao ano` : " · sem taxa informada"}</span>
                </div>
                <Money value={asCents(goal.monthlyCents)} variant="inline" className="shrink-0 text-body font-semibold text-foreground" />
              </div>
              {goal.annualRatePercent === null && !editing && <Button variant="quiet" className="justify-self-start" icon={Pencil} onClick={() => { setEditingYieldFor(goal.goalId); setYieldInput(""); setNotice(""); }} disabled={busy}>Informar taxa anual estimada</Button>}
              {goal.annualRatePercent !== null && !editing && <Button variant="quiet" className="justify-self-start" icon={Pencil} onClick={() => { setEditingYieldFor(goal.goalId); setYieldInput(String(goal.annualRatePercent).replace(".", ",")); setNotice(""); }} disabled={busy}>Alterar taxa anual</Button>}
              {editing && <form className="grid gap-2" onSubmit={(event) => void saveYield(event, goal.goalId)}>
                <label>Taxa anual estimada (%)<input inputMode="decimal" value={yieldInput} onChange={(event) => setYieldInput(event.target.value)} placeholder="Ex.: 10,5" required /></label>
                <small className={LABEL}>Rendimento mensal estimado = saldo × taxa mensal equivalente. Vale para caixinhas que rendem, como as de CDB.</small>
                <div className="flex flex-wrap gap-2">
                  <Button variant="primary" type="submit" disabled={busy}>Salvar taxa</Button>
                  <Button variant="quiet" type="button" onClick={() => { setEditingYieldFor(null); setYieldInput(""); }} disabled={busy}>Cancelar</Button>
                </div>
              </form>}
            </li>;
          })}
        </ul>
      </div>}
    </>}

    <div className="grid gap-2 rounded-card border border-border-soft bg-elevated p-4">
      <div className="flex items-center gap-2 text-primary"><CalendarClock size={18} aria-hidden="true" /><strong className="text-section font-semibold text-foreground">Próximos recebimentos</strong></div>
      {projection.upcomingCount > 0 ? <>
        <p className="m-0 text-body text-foreground"><Money value={asCents(projection.upcomingCents30d)} variant="inline" className="font-semibold" /> em {projection.upcomingCount} {projection.upcomingCount === 1 ? "pagamento" : "pagamentos"} nos próximos 30 dias.</p>
        {projection.nextPayment && <p className="m-0 text-caption text-muted-foreground">O próximo é {projection.nextPayment.symbol} — <Money value={asCents(projection.nextPayment.amountCents)} variant="inline" /> em {formatDateBR(projection.nextPayment.date)}.</p>}
      </> : <p className="m-0 text-[13px] text-muted-foreground">Nenhum pagamento previsto nos próximos 30 dias. Registre um provento como anunciado ou previsto para ele aparecer aqui.</p>}
      <a href="#patrimonio-proventos" className="inline-flex items-center gap-1 text-[13px] font-medium text-primary no-underline">Ver todos os proventos <ChevronRight size={15} aria-hidden="true" /></a>
    </div>

    <div className="grid gap-3 rounded-card border border-border-soft bg-elevated p-4">
      <div className="flex items-center gap-2 text-primary"><Wallet size={18} aria-hidden="true" /><strong className="text-section font-semibold text-foreground">O que essa renda já paga</strong></div>
      {expenseBaseCents <= 0 ? <p className="m-0 text-[13px] text-muted-foreground">Sem despesas registradas para comparar. Assim que houver lançamentos, esta seção mostra o que a renda cobre.</p> : <>
        <GoalProgress mode="goal" current={projection.projectedMonthlyCents} target={expenseBaseCents} label="Cobertura da despesa mensal" format={money} remainingSuffix="/mês" />
        <small className={LABEL}>Base: {expenseBaseLabel}.</small>
        {coverage.covered.length === 0 && <p className="m-0 text-[13px] text-muted-foreground">Ainda não cobre nenhuma despesa listada abaixo.</p>}
        {coverage.covered.length > 0 && <ul className="m-0 grid list-none gap-2 p-0">
          {coverage.covered.map((item) => <li key={item.id} className="flex min-w-0 items-center gap-2 text-[13px] text-foreground">
            <Check size={16} className="shrink-0 text-primary" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">{item.label}{item.detail ? <span className="text-muted-foreground"> · {item.detail}</span> : ""}</span>
            <Money value={asCents(item.amountCents)} variant="inline" className="shrink-0 font-semibold tabular-nums" />
          </li>)}
        </ul>}
        {coverage.next && <p className="m-0 rounded-control bg-elevated p-3 text-[13px] text-foreground">Para pagar <strong>{coverage.next.label}</strong> ({money(coverage.next.amountCents)}/mês) ainda {coverage.next.remainingCents > 0 ? <>faltam <strong>{money(coverage.next.remainingCents)}/mês</strong> de renda</> : "falta só registrar a renda"}.</p>}
        {!coverage.next && coverage.remainingIncomeCents > 0 && <p className="m-0 text-[13px] text-foreground">Depois de pagar tudo listado, ainda {coverage.remainingIncomeCents > 0 ? <>sobram <strong>{money(coverage.remainingIncomeCents)}/mês</strong></> : ""}.</p>}
        {!coverage.next && coverage.remainingIncomeCents <= 0 && coverage.covered.length > 0 && <p className="m-0 text-[13px] text-foreground">Sua renda cobre tudo o que foi listado.</p>}
      </>}
      <Button variant="quiet" className="justify-self-start" icon={Landmark} onClick={onOpenIncomeGoals}>Ver metas de rendimento</Button>
    </div>

    <Disclosure variant="inline" summary={<><Calculator size={17} aria-hidden="true" /> Simular: e se eu comprar mais?</>}>
      {simulatorOptions.length === 0 ? <p className="m-0 text-[13px] text-muted-foreground">Informe o dividendo esperado de um ativo ou a taxa de uma caixinha para simular aqui.</p> : <div className="grid gap-3">
        <label>Onde vai o dinheiro novo
          <select value={simulatorId} onChange={(event) => { setSimulatorId(event.target.value); setSimulatorExtra(""); }}>
            <option value="">Escolha um ativo ou caixinha</option>
            {simulatorOptions.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
          </select>
        </label>
        {simulatorId && (() => {
          const option = simulatorOptions.find((entry) => entry.id === simulatorId);
          if (!option) return null;
          return option.kind === "shares"
            ? <label>Cotas a mais<input inputMode="decimal" value={simulatorExtra} onChange={(event) => setSimulatorExtra(event.target.value)} placeholder="Ex.: 100" /></label>
            : <label>Valor a mais (R$)<input inputMode="decimal" value={simulatorExtra} onChange={(event) => setSimulatorExtra(formatBrlInput(event.target.value))} placeholder="0,00" /></label>;
        })()}
        {simulator?.valid && <p className={cn("m-0 rounded-control bg-elevated p-3 text-[13px] text-foreground")} role="status">
          Renda mensal projetada: <strong>{money(projection.projectedMonthlyCents + simulator.deltaCents)}</strong> (hoje {money(projection.projectedMonthlyCents)} + {money(simulator.deltaCents)} com esse aporte).
        </p>}
      </div>}
    </Disclosure>

    {projection.unsupportedFixedIncomeCount > 0 && <p className="flex items-start gap-2 rounded-control bg-warning-soft p-3 text-[13px] text-foreground [&>svg]:mt-0.5 [&>svg]:shrink-0 [&>svg]:text-warning"><Info size={17} aria-hidden="true" /> {projection.unsupportedFixedIncomeCount} investimento(s) de renda fixa atrelado(s) ao CDI, IPCA ou Selic não entram na estimativa automática sem o índice de referência atualizado. Os valores recebidos continuam no histórico.</p>}
    {notice && <p className="rounded-control border border-border bg-elevated px-4 py-3 text-[13px] text-foreground" role="status">{notice}</p>}
    <p className="text-caption leading-relaxed text-muted-foreground">Estimativa informativa, não garantia de renda futura. FIIs usam o último provento recebido nos últimos 90 dias, o dividendo esperado por cota ou a média de 12 meses; ações usam a média de proventos recebidos nos últimos 12 meses; a renda fixa prefixada mostra acúmulo bruto estimado, que pode não ser pago mensalmente e não desconta impostos ou taxas.</p>
  </Card>;
}
