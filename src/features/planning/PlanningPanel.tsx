import type { Dispatch, FormEvent, SetStateAction } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Target } from "lucide-react";
import { formatDateBR } from "../../lib/date";
import { formatCents } from "../../lib/format";
import { decimalToCents, formatBrlInput } from "../../lib/money";
import type { AccountRow, GoalContributionRow, GoalRow } from "../../types/app";
import { EmptyState, FormGrid, FormSheet, FormSubmit, GoalProgress, ListSkeleton, Money, MonthPicker, SectionHeader } from "../../components/ui";
import { ReceivablesPanel } from "../receivables/ReceivablesPanel";

/** "1 meta cadastrada" / "3 metas cadastradas". */
function plural(count: number, singular: string, pluralForm: string): string {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

export type PlanningPanelProps = {
  hidden: boolean;
  busy: boolean;
  dataLoaded: boolean;
  currentDate: string;
  goals: readonly GoalRow[];
  goalContributions: readonly GoalContributionRow[];
  goalName: string;
  setGoalName: Dispatch<SetStateAction<string>>;
  goalTarget: string;
  setGoalTarget: Dispatch<SetStateAction<string>>;
  goalMonthly: string;
  setGoalMonthly: Dispatch<SetStateAction<string>>;
  goalTargetMonth: string;
  setGoalTargetMonth: Dispatch<SetStateAction<string>>;
  goalContributionAmounts: Record<string, string>;
  setGoalContributionAmounts: Dispatch<SetStateAction<Record<string, string>>>;
  sheet: (id: string) => { open: boolean; onOpenChange: (open: boolean) => void };
  onCreateGoal: (event: FormEvent<HTMLFormElement>) => void;
  onContributeToGoal: (goal: GoalRow) => void;
  signedIn: boolean;
  supabaseClient: SupabaseClient | null;
  sessionUserId: string | null;
  dataResetVersion: number;
  accounts: readonly AccountRow[];
  onNotice: (message: string) => void;
  onLedgerChange: () => void;
};

/**
 * Secao "Metas e planejamento": metas financeiras e valores a receber.
 * Extraida do App.tsx sem mudanca de comportamento; tudo chega por props.
 */
export function PlanningPanel({
  hidden,
  busy,
  dataLoaded,
  currentDate,
  goals,
  goalContributions,
  goalName,
  setGoalName,
  goalTarget,
  setGoalTarget,
  goalMonthly,
  setGoalMonthly,
  goalTargetMonth,
  setGoalTargetMonth,
  goalContributionAmounts,
  setGoalContributionAmounts,
  sheet,
  onCreateGoal,
  onContributeToGoal,
  signedIn,
  supabaseClient,
  sessionUserId,
  dataResetVersion,
  accounts,
  onNotice,
  onLedgerChange,
}: PlanningPanelProps) {
  return (
    <section className="panel planning-panel" id="planejamento" hidden={hidden} aria-labelledby="planning-title">
      <h2 id="planning-title" className="sr-only">Metas e planejamento</h2>
      {/* Metas primeiro: o menu "Metas" abre direto nelas; valores a receber e horas extras vêm depois. */}
      <section className="planning-content grid min-w-0 content-start gap-4 rounded-card border border-border-soft bg-card shadow-surface p-4 lg:p-6" id="planejamento-metas" aria-labelledby="goals-title" aria-busy={!dataLoaded || undefined}>
        <SectionHeader title="Metas financeiras" titleId="goals-title" icon={Target} caption={plural(goals.length, "cadastrada", "cadastradas")} />
        <FormSheet {...sheet("goal")} label="Criar nova meta" title="Criar nova meta"><FormGrid onSubmit={(event) => void onCreateGoal(event)}>
          <label>Nome da meta<input value={goalName} onChange={(event) => setGoalName(event.target.value)} maxLength={100} placeholder="Ex.: Reserva de emergência" required /></label>
          <label>Valor desejado (R$)<input inputMode="decimal" value={goalTarget} onChange={(event) => setGoalTarget(formatBrlInput(event.target.value))} placeholder="0,00" required /></label>
          <label>Contribuição mensal planejada (R$)<input inputMode="decimal" value={goalMonthly} onChange={(event) => setGoalMonthly(formatBrlInput(event.target.value))} placeholder="0,00" required /></label>
          <MonthPicker label="Mês desejado (opcional)" value={goalTargetMonth} onChange={(value) => setGoalTargetMonth(value)} />
          <FormSubmit disabled={busy}>Criar meta</FormSubmit>
        </FormGrid></FormSheet>
        {!dataLoaded ? <ListSkeleton rows={2} /> : goals.length === 0 ? <EmptyState icon={Target} compact title="Nenhuma meta ainda">Crie uma meta e registre contribuições para acompanhar sua evolução.</EmptyState> : <ul className="goal-list m-0 grid list-none gap-3 p-0 md:grid-cols-2">{goals.map((goal) => {
          const current = decimalToCents(goal.current_amount);
          const target = decimalToCents(goal.target_amount);
          const reached = current >= target;
          return <li key={goal.id} className="goal-card grid min-w-0 content-start gap-3 rounded-card border border-border-soft bg-background p-4" data-reached={reached ? "true" : "false"}>
            <div className="grid min-w-0 gap-0.5">
              <strong className="truncate text-body font-semibold text-foreground">{goal.name}</strong>
              <span className="text-caption text-muted-foreground tabular-nums"><Money value={current} variant="figure" className="text-[clamp(18px,5vw,22px)] text-foreground" /> de <Money value={target} variant="inline" /></span>
            </div>
            <GoalProgress mode="goal" current={Number(current)} target={Number(target)} monthly={Number(decimalToCents(goal.monthly_contribution))} today={currentDate} label={`Progresso da meta ${goal.name}`} format={(cents) => formatCents(BigInt(Math.round(cents)))} />
            <small className="text-caption text-muted-foreground tabular-nums">{[reached ? "" : goal.target_month ? `Prazo: ${new Date(`${goal.target_month}T12:00:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}` : "", `Planejado por mês: ${formatCents(decimalToCents(goal.monthly_contribution))}`].filter(Boolean).join(" · ")}</small>
            {goalContributions.some((item) => item.goal_id === goal.id) && <div className="goal-contribution-history grid gap-1 rounded-control bg-elevated/60 px-3 py-2"><small className="text-caption font-medium text-muted-foreground">Últimas contribuições</small>{goalContributions.filter((item) => item.goal_id === goal.id).slice(0, 5).map((item) => <small key={item.id} className="flex justify-between gap-2 text-caption text-muted-foreground tabular-nums"><span>{formatDateBR(item.contribution_date)}</span><Money value={decimalToCents(item.amount)} variant="inline" className="text-foreground" /></small>)}</div>}
            <FormSheet {...sheet(`contribution:${goal.id}`)} className="goal-contribution-drawer" label="Registrar contribuição" title={`Registrar contribuição · ${goal.name}`}><FormGrid onSubmit={(event) => { event.preventDefault(); void onContributeToGoal(goal); }}>
              <label>Adicionar contribuição (R$)<input inputMode="decimal" value={goalContributionAmounts[goal.id] ?? ""} onChange={(event) => setGoalContributionAmounts((currentAmounts) => ({ ...currentAmounts, [goal.id]: formatBrlInput(event.target.value) }))} placeholder="0,00" required /></label>
              <FormSubmit disabled={busy}>Registrar contribuição</FormSubmit>
            </FormGrid></FormSheet>
          </li>;
        })}</ul>}
        <p className="helper-text m-0">O valor planejado por mês não conta como dinheiro guardado. Já as metas de rendimento — despesas mensais pagas pela renda dos investimentos, como a conta de luz — ficam na aba Investimentos, na seção Metas de rendimentos.</p>
      </section>
      {signedIn && supabaseClient && sessionUserId && <ReceivablesPanel key={`receivables-${dataResetVersion}`} client={supabaseClient} userId={sessionUserId} accounts={accounts} onNotice={onNotice} onLedgerChange={onLedgerChange} />}
    </section>
  );
}
