import { useState } from "react";
import type { Dispatch, FormEvent, SetStateAction } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ArrowRight, ChevronDown, ChevronUp, HandCoins, PartyPopper, Pencil, Target, Trash2 } from "lucide-react";
import { formatDateBR } from "../../lib/date";
import { formatCents } from "../../lib/format";
import { decimalToBrlInput, decimalToCents, formatBrlInput } from "../../lib/money";
import { cn } from "../../lib/utils";
import type { AccountRow, GoalContributionRow, GoalRow, IncomeEventRow, InvestmentAssetRow, InvestmentOperationRow } from "../../types/app";
import { Badge, Button, EmptyState, FormGrid, FormSheet, FormSubmit, GoalProgress, IconButton, ListSkeleton, Money, MonthPicker, SectionHeader } from "../../components/ui";
import { IncomeGoalsPanel } from "../income-goals/IncomeGoalsPanel";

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
  onUpdateGoal: (goal: GoalRow, values: { name: string; targetAmount: string; monthlyContribution: string; targetMonth: string }) => Promise<boolean>;
  onDeleteGoal: (goal: GoalRow) => void;
  onMoveGoal: (goal: GoalRow, direction: -1 | 1) => void;
  goalsSortAvailable: boolean;
  onContributeToGoal: (goal: GoalRow) => void;
  investmentAssets: readonly InvestmentAssetRow[];
  investmentOperations: readonly InvestmentOperationRow[];
  incomeEvents: readonly IncomeEventRow[];
  onOpenInvestments: () => void;
  signedIn: boolean;
  supabaseClient: SupabaseClient | null;
  sessionUserId: string | null;
  dataResetVersion: number;
  accounts: readonly AccountRow[];
  onNotice: (message: string) => void;
  onLedgerChange: () => void;
  /** Abre a aba própria de Recebíveis. Os valores a receber saíram desta tela e ganharam aba própria; o App liga esta ação ao navegar para ela. */
  onOpenReceivables?: () => void;
};

/**
 * Secao "Metas e planejamento": metas financeiras e metas de rendimento.
 * Os valores a receber (empréstimos e horas extras) ganharam aba própria; aqui fica só
 * um cartão-resumo com link, ligado por `onOpenReceivables` quando o App passar a ação.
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
  onUpdateGoal,
  onDeleteGoal,
  onMoveGoal,
  goalsSortAvailable,
  onContributeToGoal,
  investmentAssets,
  investmentOperations,
  incomeEvents,
  onOpenInvestments,
  signedIn,
  supabaseClient,
  sessionUserId,
  dataResetVersion,
  onOpenReceivables,
}: PlanningPanelProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editTarget, setEditTarget] = useState("");
  const [editMonthly, setEditMonthly] = useState("");
  const [editTargetMonth, setEditTargetMonth] = useState("");

  function startEdit(goal: GoalRow) {
    setEditingId(goal.id);
    setEditName(goal.name);
    setEditTarget(decimalToBrlInput(goal.target_amount));
    setEditMonthly(decimalToBrlInput(goal.monthly_contribution));
    setEditTargetMonth(goal.target_month ? goal.target_month.slice(0, 7) : "");
  }
  function cancelEdit() {
    setEditingId(null);
    setEditName("");
    setEditTarget("");
    setEditMonthly("");
    setEditTargetMonth("");
  }

  return (
    <section className="panel planning-panel" id="planejamento" hidden={hidden} aria-labelledby="planning-title">
      <SectionHeader title="Metas e planejamento" titleId="planning-title" icon={Target} caption="Metas de economia e de rendimento" />
      {/* Metas primeiro: o menu "Metas" abre direto nelas; as metas de rendimento vêm logo depois; valores a receber e horas extras ficam na aba própria de Recebíveis. */}
      <section className="planning-content grid min-w-0 content-start gap-4 rounded-card border border-border-soft bg-card shadow-surface p-4 lg:p-6" id="planejamento-metas" aria-labelledby="goals-title" aria-busy={!dataLoaded || undefined}>
        <SectionHeader title="Metas financeiras" titleId="goals-title" icon={Target} caption={plural(goals.length, "cadastrada", "cadastradas")} />
        <FormSheet {...sheet("goal")} label="Criar nova meta" title="Criar nova meta"><FormGrid onSubmit={(event) => void onCreateGoal(event)}>
          <label>Nome da meta<input value={goalName} onChange={(event) => setGoalName(event.target.value)} maxLength={100} placeholder="Ex.: Reserva de emergência" required /></label>
          <label>Valor desejado (R$)<input inputMode="decimal" value={goalTarget} onChange={(event) => setGoalTarget(formatBrlInput(event.target.value))} placeholder="0,00" required /></label>
          <label>Contribuição mensal planejada (R$)<input inputMode="decimal" value={goalMonthly} onChange={(event) => setGoalMonthly(formatBrlInput(event.target.value))} placeholder="0,00" required /></label>
          <MonthPicker label="Mês desejado (opcional)" value={goalTargetMonth} onChange={(value) => setGoalTargetMonth(value)} />
          <FormSubmit disabled={busy}>Criar meta</FormSubmit>
        </FormGrid></FormSheet>
        {!dataLoaded ? <ListSkeleton rows={2} /> : goals.length === 0 ? <EmptyState icon={Target} compact title="Nenhuma meta ainda" action={<Button variant="primary" onClick={() => sheet("goal").onOpenChange(true)}>Criar primeira meta</Button>}>Crie uma meta e registre contribuições para acompanhar sua evolução.</EmptyState> : <ul className="goal-list m-0 grid list-none gap-3 p-0 md:grid-cols-2">{goals.map((goal, index) => {
          const current = decimalToCents(goal.current_amount);
          const target = decimalToCents(goal.target_amount);
          const reached = current >= target;
          const editing = editingId === goal.id;
          return <li key={goal.id} className={cn("goal-card grid min-w-0 content-start gap-3 rounded-card border border-border-soft bg-elevated p-4", reached && "animate-celebrate")} data-reached={reached ? "true" : "false"}>
            <div className="flex items-start justify-between gap-2">
              <div className="grid min-w-0 gap-0.5">
                <strong className="truncate text-body font-semibold text-foreground">{goal.name}</strong>
                {reached && <Badge tone="positive" className="justify-self-start"><PartyPopper size={12} aria-hidden="true" /> Meta batida</Badge>}
                <span className="text-caption text-muted-foreground tabular-nums"><Money value={current} variant="figure" className="text-[clamp(18px,5vw,22px)] text-foreground" /> de <Money value={target} variant="inline" /></span>
              </div>
              {!editing && <div className="flex shrink-0 items-center">
                <IconButton icon={ChevronUp} iconSize={15} variant="ghost" className="size-11" label={`Mover meta ${goal.name} para cima`} onClick={() => void onMoveGoal(goal, -1)} disabled={busy || !goalsSortAvailable || index === 0} />
                <IconButton icon={ChevronDown} iconSize={15} variant="ghost" className="size-11" label={`Mover meta ${goal.name} para baixo`} onClick={() => void onMoveGoal(goal, 1)} disabled={busy || !goalsSortAvailable || index === goals.length - 1} />
                <IconButton icon={Pencil} iconSize={15} variant="ghost" className="size-11" label={`Editar meta ${goal.name}`} onClick={() => startEdit(goal)} disabled={busy} />
                <IconButton icon={Trash2} iconSize={15} variant="ghost" className="-mr-1.5 size-11 hover:text-negative" label={`Excluir meta ${goal.name}`} onClick={() => void onDeleteGoal(goal)} disabled={busy} />
              </div>}
            </div>
            {editing ? <form className="grid gap-3" onSubmit={(event) => { event.preventDefault(); void (async () => { const ok = await onUpdateGoal(goal, { name: editName, targetAmount: editTarget, monthlyContribution: editMonthly, targetMonth: editTargetMonth }); if (ok) cancelEdit(); })(); }}>
              <label>Nome da meta<input value={editName} onChange={(event) => setEditName(event.target.value)} maxLength={100} placeholder="Ex.: Reserva de emergência" required /></label>
              <label>Valor desejado (R$)<input inputMode="decimal" value={editTarget} onChange={(event) => setEditTarget(formatBrlInput(event.target.value))} placeholder="0,00" required /></label>
              <label>Contribuição mensal planejada (R$)<input inputMode="decimal" value={editMonthly} onChange={(event) => setEditMonthly(formatBrlInput(event.target.value))} placeholder="0,00" required /></label>
              <MonthPicker label="Mês desejado (opcional)" value={editTargetMonth} onChange={(value) => setEditTargetMonth(value)} />
              <div className="flex flex-wrap gap-2">
                <Button variant="primary" type="submit" disabled={busy}>Salvar alterações</Button>
                <Button variant="quiet" type="button" onClick={cancelEdit} disabled={busy}>Cancelar</Button>
              </div>
            </form> : <>
              <GoalProgress mode="goal" current={Number(current)} target={Number(target)} monthly={Number(decimalToCents(goal.monthly_contribution))} today={currentDate} label={`Progresso da meta ${goal.name}`} format={(cents) => formatCents(BigInt(Math.round(cents)))} />
              <small className="text-caption text-muted-foreground tabular-nums">{[reached ? "" : goal.target_month ? `Prazo: ${new Date(`${goal.target_month}T12:00:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}` : "", `Planejado por mês: ${formatCents(decimalToCents(goal.monthly_contribution))}`].filter(Boolean).join(" · ")}</small>
              {goalContributions.some((item) => item.goal_id === goal.id) && <div className="goal-contribution-history grid gap-1 rounded-control bg-elevated/60 px-3 py-2"><small className="text-caption font-medium text-muted-foreground">Últimas contribuições</small>{goalContributions.filter((item) => item.goal_id === goal.id).slice(0, 5).map((item) => <small key={item.id} className="flex justify-between gap-2 text-caption text-muted-foreground tabular-nums"><span>{formatDateBR(item.contribution_date)}</span><Money value={decimalToCents(item.amount)} variant="inline" className="text-foreground" /></small>)}</div>}
              <FormSheet {...sheet(`contribution:${goal.id}`)} className="goal-contribution-drawer" label="Registrar contribuição" title={`Registrar contribuição · ${goal.name}`}><FormGrid onSubmit={(event) => { event.preventDefault(); void onContributeToGoal(goal); }}>
                <label>Adicionar contribuição (R$)<input inputMode="decimal" value={goalContributionAmounts[goal.id] ?? ""} onChange={(event) => setGoalContributionAmounts((currentAmounts) => ({ ...currentAmounts, [goal.id]: formatBrlInput(event.target.value) }))} placeholder="0,00" required /></label>
                <FormSubmit disabled={busy}>Registrar contribuição</FormSubmit>
              </FormGrid></FormSheet>
            </>}
          </li>;
        })}</ul>}
        <p className="helper-text m-0">O valor planejado por mês não conta como dinheiro guardado. Logo abaixo, as metas de rendimento mostram quanto falta para sua renda passiva pagar cada despesa mensal.</p>
      </section>
      {signedIn && supabaseClient && sessionUserId && <IncomeGoalsPanel
        key={`income-goals-${dataResetVersion}`}
        client={supabaseClient}
        userId={sessionUserId}
        assets={investmentAssets}
        operations={investmentOperations}
        events={incomeEvents}
        savingsGoals={goals.map((goal) => ({ id: goal.id, name: goal.name, current_amount: goal.current_amount, yield_assumption: goal.yield_assumption ?? null }))}
        today={currentDate}
        onOpenInvestments={onOpenInvestments}
      />}
      {onOpenReceivables && <section className="grid min-w-0 content-start gap-3 rounded-card border border-border-soft bg-card shadow-surface p-4 lg:p-6" aria-labelledby="receivables-summary-title">
        <SectionHeader title="Recebíveis" titleId="receivables-summary-title" icon={HandCoins} caption="Horas extras e valores a receber" />
        <p className="m-0 text-[13px] text-muted-foreground">Empréstimos a receber, devoluções e o banco de horas extras agora ficam numa aba própria.</p>
        <Button variant="primary" icon={ArrowRight} className="justify-self-start" onClick={onOpenReceivables}>Ver recebíveis</Button>
      </section>}
    </section>
  );
}
