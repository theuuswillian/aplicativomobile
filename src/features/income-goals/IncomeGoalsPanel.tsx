import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { BookOpen, Car, Check, Droplets, HeartPulse, Home, Info, Lightbulb, PartyPopper, Pencil, Plane, Plus, ShoppingCart, Smartphone, Sparkles, Target, Trash2, TrendingUp, type LucideIcon } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  allocateMonthlyIncome,
  calculatePassiveIncomeSnapshot,
  forecastIncomeGoalCompletion,
  sortIncomeGoals,
  type IncomeAsset,
  type IncomeEvent,
  type IncomeGoalInput,
  type IncomeGoalSortMode,
  type IncomeOperation,
} from "../../domain/income-goals";
import { decimalToBrlInput, formatBrlInput, parseBrlAmount } from "../../lib/money";
import { Badge, Button, Card, Disclosure, EmptyState, GoalProgress, IconButton, Money } from "../../components/ui";
import { cn } from "@/lib/utils";

const LABEL = "text-caption text-muted-foreground";
const NOTE = "flex items-start gap-2 rounded-control bg-warning-soft p-3 text-[13px] text-foreground [&>svg]:mt-0.5 [&>svg]:shrink-0 [&>svg]:text-warning";
const SORT_OPTIONS: { value: IncomeGoalSortMode; label: string }[] = [
  { value: "closest", label: "Mais próxima de concluir" },
  { value: "forecast", label: "Previsão mais próxima" },
  { value: "smallest", label: "Menor valor mensal" },
  { value: "largest", label: "Maior valor mensal" },
  { value: "registered", label: "Ordem cadastrada" },
];

interface IncomeGoalRow {
  id: string;
  name: string;
  icon: string;
  target_monthly_amount: string | number;
  sort_order: number;
}
interface Props {
  client: SupabaseClient;
  userId: string;
  assets: readonly IncomeAsset[];
  operations: readonly IncomeOperation[];
  events: readonly IncomeEvent[];
  /** Caixinhas (metas de economia) para a projeção de rendimento. */
  savingsGoals?: readonly IncomeGoalInput[];
  today: string;
  /** Abre a aba Investimentos, onde ficam a carteira, o radar e os proventos. */
  onOpenInvestments?: () => void;
}
function parseAmount(value: string): string | null {
  // Aceita "1.234,56", "150" e "150.00"; rejeita zero e negativos.
  return parseBrlAmount(value);
}
function goalIconForName(value:string):string{const n=value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();if(/aluguel|casa|moradia/.test(n))return "🏠";if(/luz|energia|eletric/.test(n))return "💡";if(/agua/.test(n))return "💧";if(/internet|telefone/.test(n))return "📱";if(/mercado|aliment/.test(n))return "🛒";if(/saude|farmac/.test(n))return "🩺";if(/viagem/.test(n))return "✈️";if(/carro|combust|transporte/.test(n))return "🚗";if(/educa|curso/.test(n))return "📚";if(/invest|renda|dividend/.test(n))return "📈";return "🎯";}
/** O ícone da meta é guardado como emoji no banco, mas na tela vira ícone lucide (sem emoji como ícone). */
const GOAL_ICON_BY_EMOJI: Record<string, LucideIcon> = {
  "🏠": Home, "💡": Lightbulb, "💧": Droplets, "📱": Smartphone, "🛒": ShoppingCart,
  "🩺": HeartPulse, "✈️": Plane, "🚗": Car, "📚": BookOpen, "📈": TrendingUp, "🎯": Target,
};
function goalIcon(goal: IncomeGoalRow): LucideIcon {
  return GOAL_ICON_BY_EMOJI[goal.icon] ?? GOAL_ICON_BY_EMOJI[goalIconForName(goal.name)] ?? Target;
}
function money(cents: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
}
/** "2027-04" → "abr/2027". */
function monthLabel(yyyyMm: string): string {
  return new Date(`${yyyyMm}-01T12:00:00`).toLocaleDateString("pt-BR", { month: "short", year: "numeric" }).replace(".", "");
}
/** Centavos (número) → bigint para o componente Money. */
const asCents = (cents: number) => BigInt(Math.round(Number.isFinite(cents) ? cents : 0));
export function IncomeGoalsPanel({ client, userId, assets, operations, events, savingsGoals, today, onOpenInvestments }: Props) {
  const [goals, setGoals] = useState<IncomeGoalRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [schemaUnavailable, setSchemaUnavailable] = useState(false);
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [notice, setNotice] = useState("");
  const [sortMode, setSortMode] = useState<IncomeGoalSortMode>("closest");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editTarget, setEditTarget] = useState("");
  const snapshot = useMemo(() => calculatePassiveIncomeSnapshot({ assets, operations, events, today, goals: savingsGoals }), [assets, operations, events, savingsGoals, today]);

  // Painel de chegada: as metas são ordenadas, a renda mensal estimada é
  // distribuída entre elas na ordem exibida (cascata) e cada uma ganha uma
  // previsão de conclusão no ritmo recente dos proventos.
  type SortedIncomeGoalRow = IncomeGoalRow & { targetMonthlyCents: number; sortOrder: number };
  const sortedGoals = useMemo(() => sortIncomeGoals<SortedIncomeGoalRow>(
    goals.map((goal) => ({ ...goal, targetMonthlyCents: Math.round(Number(goal.target_monthly_amount) * 100), sortOrder: goal.sort_order })),
    sortMode, snapshot.projectedMonthlyCents, snapshot.proventsMonthlyTrendCents, today,
  ), [goals, sortMode, snapshot, today]);
  const allocations = useMemo(() => allocateMonthlyIncome(sortedGoals, snapshot.projectedMonthlyCents), [sortedGoals, snapshot]);
  const allocationById = useMemo(() => new Map(allocations.map((item) => [item.goalId, item])), [allocations]);
  const forecasts = useMemo(() => forecastIncomeGoalCompletion(allocations, snapshot.proventsMonthlyTrendCents, today), [allocations, snapshot, today]);
  const totalTargetCents = allocations.reduce((total, item) => total + item.targetMonthlyCents, 0);
  const totalAllocatedCents = allocations.reduce((total, item) => total + item.allocatedCents, 0);
  const reachedCount = allocations.filter((item) => item.reached).length;

  useEffect(() => {
    let active = true;
    void client.from("income_goals").select("id,name,icon,target_monthly_amount,sort_order")
      .eq("user_id", userId).order("sort_order", { ascending: true }).order("created_at", { ascending: true })
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setSchemaUnavailable(error.code === "42P01" || error.code === "PGRST205");
          setNotice(error.code === "42P01" || error.code === "PGRST205"
            ? "A estrutura das metas de rendimento ainda precisa ser aplicada ao banco."
            : "Não foi possível carregar suas metas de rendimento.");
        } else setGoals((data ?? []) as IncomeGoalRow[]);
        setLoading(false);
      });
    return () => { active = false; };
  }, [client, userId]);

  async function createGoal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = parseAmount(target);
    const cleanName = name.trim();
    const cleanIcon = goalIconForName(cleanName);
    if (!amount || !cleanName || cleanName.length > 80) {
      setNotice("Informe um nome e um valor mensal válido.");
      return;
    }
    setBusy(true);
    setNotice("");
    const { data, error } = await client.from("income_goals").insert({
      user_id: userId, name: cleanName, icon: cleanIcon, target_monthly_amount: amount,
      sort_order: goals.length,
    }).select("id,name,icon,target_monthly_amount,sort_order").single();
    if (error) setNotice("Não foi possível salvar a meta. Confira a conexão e tente novamente.");
    else {
      setGoals((current) => [...current, data as IncomeGoalRow]);
      setName(""); setTarget("");
      setNotice("Meta de rendimento criada.");
    }
    setBusy(false);
  }

  function startEdit(goal: IncomeGoalRow) {
    setEditingId(goal.id);
    setEditName(goal.name);
    setEditTarget(decimalToBrlInput(goal.target_monthly_amount));
    setNotice("");
  }
  function cancelEdit() {
    setEditingId(null);
    setEditName("");
    setEditTarget("");
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>, goal: IncomeGoalRow) {
    event.preventDefault();
    const amount = parseAmount(editTarget);
    const cleanName = editName.trim();
    if (!amount || !cleanName || cleanName.length > 80) {
      setNotice("Informe um nome e um valor mensal válido.");
      return;
    }
    setBusy(true);
    setNotice("");
    const { data, error } = await client.from("income_goals").update({
      name: cleanName, icon: goalIconForName(cleanName), target_monthly_amount: amount,
    }).eq("id", goal.id).eq("user_id", userId)
      .select("id,name,icon,target_monthly_amount,sort_order").single();
    if (error) setNotice("Não foi possível salvar as alterações. Confira a conexão e tente novamente.");
    else {
      setGoals((current) => current.map((item) => item.id === goal.id ? (data as IncomeGoalRow) : item));
      cancelEdit();
      setNotice("Meta atualizada.");
    }
    setBusy(false);
  }

  async function deleteGoal(goal: IncomeGoalRow) {
    setBusy(true);
    setNotice("");
    const { error } = await client.from("income_goals").delete().eq("id", goal.id).eq("user_id", userId);
    if (error) setNotice("Não foi possível excluir esta meta.");
    else {
      if (editingId === goal.id) cancelEdit();
      setGoals((current) => current.filter((item) => item.id !== goal.id));
      setNotice("Meta removida.");
    }
    setBusy(false);
  }

  return <Card id="metas-rendimentos" className="income-goals-panel scroll-mt-[72px] gap-4" title="Metas de rendimentos" titleId="income-goals-title" icon={TrendingUp} caption="Quanto falta para sua renda passiva pagar cada despesa mensal — e quando cada uma deve ser conquistada." action={<Badge tone="accent"><Sparkles size={14} aria-hidden="true" /> Visão inteligente</Badge>}>

    <Disclosure variant="inline" summary="Qual a diferença entre os tipos de meta?">
      <p className="text-[13px] leading-relaxed text-muted-foreground"><strong className="font-semibold text-foreground">Metas de economia</strong> juntam um montante: você define um valor, como a viagem dos sonhos, e registra contribuições até chegar lá. Elas ficam nesta tela, na seção Metas financeiras.</p>
      <p className="text-[13px] leading-relaxed text-muted-foreground"><strong className="font-semibold text-foreground">Metas de rendimento</strong>, nesta seção, são despesas mensais que sua renda passiva passa a pagar. Quando os proventos e a renda fixa do mês cobrem o valor da conta de luz, por exemplo, essa despesa está conquistada.</p>
      {onOpenInvestments && <Button variant="quiet" className="justify-self-start" onClick={onOpenInvestments}>Ver investimentos</Button>}
    </Disclosure>

    <div className="@container grid gap-2 rounded-card border border-border-soft bg-elevated p-4">
      <div className="flex flex-wrap justify-between gap-2 text-caption text-muted-foreground"><span>Renda mensal estimada</span><span className="inline-flex items-center gap-1"><TrendingUp size={15} aria-hidden="true" /> Atualizada com sua carteira</span></div>
      <Money value={asCents(snapshot.projectedMonthlyCents)} variant="figure" className="text-[clamp(26px,10cqi,32px)] leading-tight text-foreground" />
      <small className={LABEL}>Projeção por ativo + renda fixa prefixada + caixinhas com rendimento</small>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <div className="grid gap-0.5 rounded-control bg-elevated p-3"><span className={LABEL}>FIIs e ações</span><b className="text-body font-semibold tabular-nums text-foreground"><Money value={asCents(snapshot.proventsMonthlyAverageCents)} /><small className="font-normal text-muted-foreground">/mês</small></b><small className={LABEL}>Média dos últimos 12 meses</small></div>
        <div className="grid gap-0.5 rounded-control bg-elevated p-3"><span className={LABEL}>Renda fixa</span><b className="text-body font-semibold tabular-nums text-foreground"><Money value={asCents(snapshot.fixedIncomeEstimatedMonthlyCents)} /><small className="font-normal text-muted-foreground">/mês</small></b><small className={LABEL}>Acúmulo estimado bruto</small></div>
      </div>
      {snapshot.proventsMonthlyTrendCents > 0 && <small className={LABEL}>Ritmo recente: +{money(snapshot.proventsMonthlyTrendCents)}/mês nos proventos dos últimos 12 meses</small>}
    </div>

    <div className="grid grid-cols-2 gap-2">
      <article className="grid gap-0.5 rounded-control border border-border bg-elevated p-3"><span className={LABEL}>Recebido em 12 meses</span><Money value={asCents(snapshot.allIncomeReceived12mCents)} className="text-section text-foreground" /><small className={LABEL}>Somente proventos marcados como recebidos</small></article>
      <article className="grid gap-0.5 rounded-control border border-border bg-elevated p-3"><span className={LABEL}>Metas já alcançadas</span><strong className="text-section font-semibold tabular-nums text-foreground">{reachedCount} <small className="text-caption font-normal text-muted-foreground">de {goals.length}</small></strong><small className={LABEL}>Com a renda mensal estimada</small></article>
    </div>

    {!loading && !schemaUnavailable && goals.length > 0 && <div className="grid gap-2 rounded-card border border-border-soft bg-elevated p-4">
      <div className="flex flex-wrap justify-between gap-2 text-caption text-muted-foreground"><span>Quanto falta para pagar todas as metas</span><span className="tabular-nums"><Money value={asCents(totalAllocatedCents)} variant="inline" /> de <Money value={asCents(totalTargetCents)} variant="inline" />/mês</span></div>
      <GoalProgress mode="goal" current={totalAllocatedCents} target={totalTargetCents} monthly={snapshot.proventsMonthlyTrendCents} today={today} label="Progresso para pagar todas as metas de rendimento" format={money} remainingSuffix="/mês" />
      <small className={LABEL}>A renda é distribuída na ordem exibida: as primeiras metas usam a renda primeiro e só o que sobra vai para as próximas. O mesmo valor não paga duas metas ao mesmo tempo.</small>
    </div>}

    <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
      <div className="flex items-center gap-2 text-primary"><Target size={18} aria-hidden="true" /><strong className="text-section font-semibold text-foreground">O que sua renda já paga?</strong><span className={cn(LABEL, "tabular-nums")}>{goals.length} {goals.length === 1 ? "meta" : "metas"}</span></div>
      <label className="sm:w-64">Ordenar por<select value={sortMode} onChange={(event) => setSortMode(event.target.value as IncomeGoalSortMode)} aria-label="Ordenar metas de rendimento">{SORT_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
    </div>
    {loading ? <p className="rounded-card border border-dashed border-border px-4 py-6 text-center text-[13px] text-muted-foreground" role="status">Carregando suas metas...</p> : schemaUnavailable
      ? <p className={NOTE}><Info size={17} aria-hidden="true" />{notice}</p>
      : goals.length === 0 ? <EmptyState icon={Target} title="Comece por uma conquista pequena" action={<Button variant="primary" onClick={() => { const details = document.querySelector<HTMLDetailsElement>("#income-goals-create"); if (details) { details.open = true; details.scrollIntoView({ behavior: "smooth", block: "start" }); } }}>Criar primeira meta de rendimento</Button>}>Cadastre o valor de um café, da conta de luz ou de outra despesa mensal. O GranaViva acompanha quando sua renda alcançar cada uma.</EmptyState>
      : <ul className="m-0 grid list-none gap-3 p-0 md:grid-cols-2">{sortedGoals.map((goal, index) => {
        const allocation = allocationById.get(goal.id);
        if (!allocation) return null;
        const forecast = forecasts[index] ?? null;
        const editing = editingId === goal.id;
        const GoalIcon = goalIcon(goal);
        return <li key={goal.id}>
          <article className={cn("grid min-w-0 content-start gap-3 rounded-card border border-border-soft bg-elevated p-4", allocation.reached && "animate-celebrate border-primary")}>
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-elevated text-primary" aria-hidden="true"><GoalIcon size={18} strokeWidth={1.75} /></span>
                <div className="grid min-w-0 gap-0.5">
                  <strong className="truncate text-body font-semibold text-foreground">{goal.name}</strong>
                  {allocation.reached && <Badge tone="positive" className="justify-self-start"><PartyPopper size={12} aria-hidden="true" /> Meta batida</Badge>}
                  <span className="text-caption text-muted-foreground tabular-nums">Despesa mensal · <Money value={asCents(allocation.targetMonthlyCents)} variant="inline" /></span>
                </div>
              </div>
              {!editing && <div className="flex shrink-0 items-center">
                <IconButton icon={Pencil} iconSize={15} variant="ghost" className="size-11" label={`Editar meta ${goal.name}`} onClick={() => startEdit(goal)} disabled={busy} />
                <IconButton icon={Trash2} iconSize={15} variant="ghost" className="-mr-1.5 size-11 hover:text-negative" label={`Excluir meta ${goal.name}`} onClick={() => void deleteGoal(goal)} disabled={busy} />
              </div>}
            </div>
            {editing ? <form className="grid gap-3" onSubmit={(event) => void saveEdit(event, goal)}>
              <label>Nome da meta<input value={editName} onChange={(event) => setEditName(event.target.value)} maxLength={80} placeholder="Ex.: Conta de luz" required /></label>
              <label>Valor mensal para atingir (R$)<input className="tabular-nums" inputMode="decimal" value={editTarget} onChange={(event) => setEditTarget(formatBrlInput(event.target.value))} placeholder="0,00" required /></label>
              <div className="flex flex-wrap gap-2">
                <Button variant="primary" type="submit" disabled={busy}>Salvar alterações</Button>
                <Button variant="quiet" type="button" onClick={cancelEdit} disabled={busy}>Cancelar</Button>
              </div>
            </form> : <>
              <span className="text-caption text-muted-foreground tabular-nums">Renda destinada: <b className="font-semibold text-foreground"><Money value={asCents(allocation.allocatedCents)} variant="inline" /></b> de <Money value={asCents(allocation.targetMonthlyCents)} variant="inline" />/mês</span>
              <GoalProgress mode="goal" current={allocation.allocatedCents} target={allocation.targetMonthlyCents} label={`Progresso da meta ${goal.name}`} format={money} remainingSuffix="/mês" />
              <div className="grid gap-0.5 text-caption text-muted-foreground">
                {allocation.reached
                  ? <span className="inline-flex items-center gap-1 font-semibold text-primary"><Check size={14} aria-hidden="true" /> Já conquistou — sua renda cobre esta despesa todos os meses.</span>
                  : forecast
                    ? <small className="tabular-nums">Previsão de conquista: {monthLabel(forecast)} · se a renda continuar crescendo no ritmo dos últimos 12 meses</small>
                    : <small>Sem previsão — a renda precisa crescer para cobrir esta meta.</small>}
              </div>
            </>}
          </article>
        </li>;
      })}</ul>}

    <Disclosure id="income-goals-create" summary={<><Plus size={17} aria-hidden="true" /> Criar meta de rendimento</>}>
      <form className="grid gap-3 min-[560px]:grid-cols-2" onSubmit={(event) => void createGoal(event)}>
        <p className={cn(LABEL, "col-span-full")}>O ícone é escolhido automaticamente pelo nome da meta.</p>
        <label>Nome da conquista<input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} placeholder="Ex.: Conta de luz" required/></label>
        <label>Valor mensal para atingir (R$)<input className="tabular-nums" inputMode="decimal" value={target} onChange={(event) => setTarget(formatBrlInput(event.target.value))} placeholder="0,00" required/></label>
        <Button variant="primary" type="submit" size="lg" className="col-span-full min-[560px]:min-w-[200px] min-[560px]:justify-self-start lg:min-h-10" disabled={busy || loading || schemaUnavailable}>Salvar meta</Button>
      </form>
    </Disclosure>
    {snapshot.unsupportedFixedIncomeCount > 0 && <p className={NOTE}><Info size={15} aria-hidden="true" /> {snapshot.unsupportedFixedIncomeCount} investimento(s) de renda fixa atrelado(s) ao CDI, IPCA ou Selic não entram na estimativa automática sem o índice de referência atualizado. Os valores recebidos continuam no histórico.</p>}
    {snapshot.foreignIncomeEventCount > 0 && <p className={NOTE}><Info size={15} aria-hidden="true" /> {snapshot.foreignIncomeEventCount} recebimento(s) em moeda estrangeira foram separados e não entram na soma em reais.</p>}
    {notice && !schemaUnavailable && <p className="rounded-control border border-border bg-elevated px-4 py-3 text-[13px] text-foreground" role="status">{notice}</p>}
    <p className="text-caption leading-relaxed text-muted-foreground">Estimativa informativa, não garantia de renda futura. FIIs usam o último provento recebido nos últimos 90 dias, o dividendo esperado por cota ou a média de 12 meses; ações usam a média de proventos efetivamente recebidos nos últimos 12 meses. A renda fixa prefixada mostra acúmulo bruto estimado, que pode não ser pago mensalmente e não desconta impostos ou taxas. As previsões de conquista consideram só o crescimento dos proventos nesse período e podem mudar.</p>
  </Card>;
}
