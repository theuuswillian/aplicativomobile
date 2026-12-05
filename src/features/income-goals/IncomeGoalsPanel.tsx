import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { Check, Coffee, Info, Plus, Sparkles, Target, Trash2, TrendingUp } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { calculatePassiveIncomeSnapshot, type IncomeAsset, type IncomeEvent, type IncomeOperation } from "../../domain/income-goals";
import { formatBrlInput, parseBrlAmount } from "../../lib/money";
import { Badge, Button, Card, Disclosure, EmptyState, GoalProgress, IconButton, Money } from "../../components/ui";
import { cn } from "@/lib/utils";

const LABEL = "text-caption text-muted-foreground";
const NOTE = "flex items-start gap-2 rounded-control bg-warning-soft p-3 text-[13px] text-foreground [&>svg]:mt-0.5 [&>svg]:shrink-0 [&>svg]:text-warning";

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
  today: string;
}
function parseAmount(value: string): string | null {
  // Aceita "1.234,56", "150" e "150.00"; rejeita zero e negativos.
  return parseBrlAmount(value);
}
function goalIconForName(value:string):string{const n=value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();if(/aluguel|casa|moradia/.test(n))return "🏠";if(/luz|energia|eletric/.test(n))return "💡";if(/agua/.test(n))return "💧";if(/internet|telefone/.test(n))return "📱";if(/mercado|aliment/.test(n))return "🛒";if(/saude|farmac/.test(n))return "🩺";if(/viagem/.test(n))return "✈️";if(/carro|combust|transporte/.test(n))return "🚗";if(/educa|curso/.test(n))return "📚";if(/invest|renda|dividend/.test(n))return "📈";return "🎯";}
function money(cents: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
}
/** Centavos (número) → bigint para o componente Money. */
const asCents = (cents: number) => BigInt(Math.round(Number.isFinite(cents) ? cents : 0));
export function IncomeGoalsPanel({ client, userId, assets, operations, events, today }: Props) {
  const [goals, setGoals] = useState<IncomeGoalRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [schemaUnavailable, setSchemaUnavailable] = useState(false);
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [notice, setNotice] = useState("");
  const snapshot = useMemo(() => calculatePassiveIncomeSnapshot({ assets, operations, events, today }), [assets, operations, events, today]);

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

  async function deleteGoal(goal: IncomeGoalRow) {
    setBusy(true);
    setNotice("");
    const { error } = await client.from("income_goals").delete().eq("id", goal.id).eq("user_id", userId);
    if (error) setNotice("Não foi possível excluir esta meta.");
    else {
      setGoals((current) => current.filter((item) => item.id !== goal.id));
      setNotice("Meta removida.");
    }
    setBusy(false);
  }

  return <Card id="metas-rendimentos" className="income-goals-panel scroll-mt-[72px] gap-4" aria-labelledby="income-goals-title">
    <header className="grid gap-2">
      <div className="grid gap-1">
        <span className="inline-flex items-center gap-2 text-caption font-medium uppercase tracking-[.04em] text-muted-foreground">RENDA QUE TRABALHA POR VOCÊ</span>
        <h3 id="income-goals-title" className="text-xl font-bold tracking-tight">Metas de rendimentos</h3>
        <p className="text-[13px] text-muted-foreground">Veja quanto sua carteira pode gerar por mês e quais despesas ela já consegue cobrir.</p>
      </div>
      <Badge tone="accent" className="justify-self-start"><Sparkles size={14} aria-hidden="true" /> Visão inteligente</Badge>
    </header>

    <div className="@container grid gap-2 rounded-card border border-border-soft bg-background p-4">
      <div className="flex flex-wrap justify-between gap-2 text-caption text-muted-foreground"><span>Renda mensal estimada</span><span className="inline-flex items-center gap-1"><TrendingUp size={15} aria-hidden="true" /> Atualizada com sua carteira</span></div>
      <Money value={asCents(snapshot.projectedMonthlyCents)} variant="figure" className="text-[clamp(26px,10cqi,32px)] leading-tight text-foreground" />
      <small className={LABEL}>Proventos médios recebidos + estimativa de renda fixa prefixada</small>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <div className="grid gap-0.5 rounded-control bg-elevated p-3"><span className={LABEL}>FIIs e ações</span><b className="text-body font-semibold tabular-nums text-foreground"><Money value={asCents(snapshot.proventsMonthlyAverageCents)} /><small className="font-normal text-muted-foreground">/mês</small></b><small className={LABEL}>Média dos últimos 12 meses</small></div>
        <div className="grid gap-0.5 rounded-control bg-elevated p-3"><span className={LABEL}>Renda fixa</span><b className="text-body font-semibold tabular-nums text-foreground"><Money value={asCents(snapshot.fixedIncomeEstimatedMonthlyCents)} /><small className="font-normal text-muted-foreground">/mês</small></b><small className={LABEL}>Acúmulo estimado bruto</small></div>
      </div>
    </div>

    <div className="grid grid-cols-2 gap-2">
      <article className="grid gap-0.5 rounded-control border border-border bg-background p-3"><span className={LABEL}>Recebido em 12 meses</span><Money value={asCents(snapshot.allIncomeReceived12mCents)} className="text-section text-foreground" /><small className={LABEL}>Somente proventos marcados como recebidos</small></article>
      <article className="grid gap-0.5 rounded-control border border-border bg-background p-3"><span className={LABEL}>Metas já alcançadas</span><strong className="text-section font-semibold tabular-nums text-foreground">{goals.filter((goal) => snapshot.projectedMonthlyCents >= Math.round(Number(goal.target_monthly_amount) * 100)).length} <small className="text-caption font-normal text-muted-foreground">de {goals.length}</small></strong><small className={LABEL}>Com base na renda mensal estimada</small></article>
    </div>

    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1"><div className="flex items-center gap-2 text-primary"><Target size={18} aria-hidden="true" /><strong className="text-section font-semibold text-foreground">O que sua renda já paga?</strong></div><span className={cn(LABEL, "tabular-nums")}>{goals.length} metas</span></div>
    {loading ? <p className="rounded-card border border-dashed border-border px-4 py-6 text-center text-[13px] text-muted-foreground" role="status">Carregando suas metas...</p> : schemaUnavailable
      ? <p className={NOTE}><Info size={17} aria-hidden="true" />{notice}</p>
      : goals.length === 0 ? <EmptyState icon={Coffee} title="Comece por uma conquista pequena">Cadastre o valor de um café, da conta de luz ou de outra despesa mensal. O GranaViva acompanha quando sua renda alcançar cada uma.</EmptyState>
      : <div className="grid grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-4">{goals.map((goal) => {
        const targetCents = Math.round(Number(goal.target_monthly_amount) * 100);
        const progress = targetCents > 0 ? Math.min(100, snapshot.projectedMonthlyCents / targetCents * 100) : 0;
        const reached = progress >= 100;
        return <article className={cn("grid min-w-0 gap-2 rounded-card border border-border-soft bg-background p-3", reached && "border-primary")} key={goal.id}>
          <div className="flex items-center justify-between"><span className="grid size-9 place-items-center rounded-lg bg-elevated text-[17px]" aria-hidden="true">{goal.icon}</span><IconButton icon={Trash2} iconSize={15} variant="ghost" className="-mr-1.5 size-11 hover:text-negative" label={`Excluir meta ${goal.name}`} onClick={() => void deleteGoal(goal)} disabled={busy} /></div>
          <strong className="text-[13px] font-semibold text-foreground">{goal.name}</strong><b className="text-[13px] font-semibold tabular-nums text-foreground"><Money value={asCents(snapshot.projectedMonthlyCents)} variant="inline" /> <small className="font-normal text-muted-foreground">de <Money value={asCents(targetCents)} variant="inline" /></small></b>
          <GoalProgress mode="goal" compact current={snapshot.projectedMonthlyCents} target={targetCents} label={`Progresso da meta ${goal.name}`} format={money} remainingSuffix="/mês" />
          <div className="grid gap-0.5 text-caption text-muted-foreground"><span className="inline-flex items-center gap-1 font-semibold text-primary tabular-nums">{reached ? <><Check size={14} aria-hidden="true" /> Já conquistou</> : `${Math.floor(progress)}% do objetivo`}</span><small className="tabular-nums">{reached ? "Meta atingida" : `Faltam ${money(Math.max(0, targetCents - snapshot.projectedMonthlyCents))}/mês`}</small></div>
        </article>;
      })}</div>}

    <Disclosure summary={<><Plus size={17} aria-hidden="true" /> Criar meta de rendimento</>}>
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
    <p className="text-caption leading-relaxed text-muted-foreground">Estimativa informativa, não garantia de renda futura. Ações e FIIs usam a média de proventos efetivamente recebidos nos últimos 12 meses. A renda fixa prefixada mostra acúmulo bruto estimado, que pode não ser pago mensalmente e não desconta impostos ou taxas.</p>
  </Card>;
}
