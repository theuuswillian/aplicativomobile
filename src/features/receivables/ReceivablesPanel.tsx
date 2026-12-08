import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Clock, HandCoins, Undo2 } from "lucide-react";
import { todayInBrazil } from "../../lib/date";
import { decimalToCents, formatBrlInput, parseBrlAmount } from "../../lib/money";
import { Badge, Button, Card, DatePicker, EmptyState, FormGrid, FormSheet, FormSubmit, Money, ProgressBar, RowItem, RowList, SectionHeader } from "../../components/ui";
import { groupOvertimeByMonth, overtimePreviewCents } from "../../domain/overtime";

type AccountOption = { id: string; name: string; account_type: string };
type LoanRow = {
  id: string;
  person_name: string;
  principal_amount: string | number;
  loan_date: string;
  expected_date: string | null;
  source_account_id: string;
  notes: string | null;
};
type RepaymentRow = { id: string; loan_id: string; amount: string | number; received_date: string };
type OvertimeRow = {
  id: string;
  work_date: string;
  hours: string | number;
  hourly_rate: string | number;
  premium_percent: string | number;
  expected_amount: string | number;
  description: string | null;
  status: "pending" | "converted" | "archived";
  conversion_batch_id: string | null;
};
type OvertimeBatchRow = {
  id: string;
  destination_account_id: string;
  received_date: string;
  total_amount: string | number;
  entry_ids: string[];
};
type Props = {
  client: SupabaseClient;
  userId: string;
  accounts: readonly AccountOption[];
  onNotice: (message: string) => void;
  onLedgerChange: () => void;
};

function normalizeAmount(value: string): string | null {
  // Aceita "1.234,56", "1234,56" e "1234.56"; rejeita zero e negativos.
  return parseBrlAmount(value);
}

/** O PostgREST devolve `numeric` como número JSON: aceita string ou number. */
function centsOf(value: string | number): bigint {
  return decimalToCents(value);
}

function money(value: bigint): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" })
    .format(Number(value) / 100);
}

function key(): string {
  return globalThis.crypto.randomUUID();
}

/** Última conta de destino usada para converter horas extras (só local). */
const OVERTIME_ACCOUNT_KEY = "granaviva:overtime-account:v1";

export function ReceivablesPanel({ client, userId, accounts, onNotice, onLedgerChange }: Props) {
  const liquidAccounts = useMemo(
    () => accounts.filter((account) => account.account_type !== "investment"),
    [accounts]
  );
  const [loans, setLoans] = useState<LoanRow[]>([]);
  const [repayments, setRepayments] = useState<RepaymentRow[]>([]);
  const [overtime, setOvertime] = useState<OvertimeRow[]>([]);
  const [overtimeBatches, setOvertimeBatches] = useState<OvertimeBatchRow[]>([]);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState("");

  const [personName, setPersonName] = useState("");
  const [loanAmount, setLoanAmount] = useState("");
  const [loanDate, setLoanDate] = useState(todayInBrazil);
  const [expectedDate, setExpectedDate] = useState("");
  const [loanAccountId, setLoanAccountId] = useState("");
  const [loanNotes, setLoanNotes] = useState("");

  const [repaymentLoanId, setRepaymentLoanId] = useState("");
  const [repaymentAmount, setRepaymentAmount] = useState("");
  const [repaymentAccountId, setRepaymentAccountId] = useState("");
  const [repaymentDate, setRepaymentDate] = useState(todayInBrazil);

  const [workDate, setWorkDate] = useState(todayInBrazil);
  const [hours, setHours] = useState("");
  const [hourlyRate, setHourlyRate] = useState("");
  const [premiumPercent, setPremiumPercent] = useState("50");
  const [overtimeDescription, setOvertimeDescription] = useState("");
  const [selectedOvertimeIds, setSelectedOvertimeIds] = useState<string[]>([]);
  const [overtimeAccountId, setOvertimeAccountId] = useState(() => {
    try { return window.localStorage.getItem(OVERTIME_ACCOUNT_KEY) ?? ""; } catch { return ""; }
  });
  const [overtimeReceiptDate, setOvertimeReceiptDate] = useState(todayInBrazil);
  const [saving, setSaving] = useState(false);
  /** Formulário aberto na folha (um por vez). */
  const [sheet, setSheet] = useState<"loan" | "repayment" | "overtime" | null>(null);
  const sheetProps = (id: "loan" | "repayment" | "overtime") => ({ open: sheet === id, onOpenChange: (open: boolean) => setSheet(open ? id : null) });

  const load = useCallback(async () => {
    setLoadError("");
    const [loanResult, repaymentResult, overtimeResult, overtimeBatchResult] = await Promise.all([
      client.from("receivable_loans").select("id,person_name,principal_amount,loan_date,expected_date,source_account_id,notes").eq("user_id", userId).order("loan_date", { ascending: false }),
      client.from("receivable_repayments").select("id,loan_id,amount,received_date").eq("user_id", userId).order("received_date", { ascending: false }),
      client.from("overtime_entries").select("id,work_date,hours,hourly_rate,premium_percent,expected_amount,description,status,conversion_batch_id").eq("user_id", userId).order("work_date", { ascending: false }),
      client.from("overtime_conversion_batches").select("id,destination_account_id,received_date,total_amount,entry_ids").eq("user_id", userId).order("received_date", { ascending: false })
    ]);
    const error = loanResult.error ?? repaymentResult.error ?? overtimeResult.error ?? overtimeBatchResult.error;
    if (error) {
      setReady(false);
      setLoadError("A estrutura financeira ainda não foi ativada no banco. Os formulários serão liberados após a validação e aplicação da migration.");
      return;
    }
    setLoans((loanResult.data ?? []) as LoanRow[]);
    setRepayments((repaymentResult.data ?? []) as RepaymentRow[]);
    setOvertime((overtimeResult.data ?? []) as OvertimeRow[]);
    setOvertimeBatches((overtimeBatchResult.data ?? []) as OvertimeBatchRow[]);
    setReady(true);
    onLedgerChange();
  }, [client, userId, onLedgerChange]);

  useEffect(() => { void load(); }, [load]);

  const outstandingByLoan = useMemo(() => {
    const totals = new Map<string, bigint>();
    for (const repayment of repayments) {
      totals.set(repayment.loan_id, (totals.get(repayment.loan_id) ?? 0n) + centsOf(repayment.amount));
    }
    return new Map(loans.map((loan) => [
      loan.id,
      centsOf(loan.principal_amount) - (totals.get(loan.id) ?? 0n)
    ]));
  }, [loans, repayments]);

  const totalReceivable = [...outstandingByLoan.values()].reduce((sum, amount) => sum + amount, 0n);
  const pendingOvertime = overtime.filter((entry) => entry.status === "pending");
  const overtimeForecast = pendingOvertime.reduce((sum, entry) => sum + centsOf(entry.expected_amount), 0n);
  const overtimeGroups = useMemo(() => groupOvertimeByMonth(overtime), [overtime]);
  const overtimePreview = useMemo(
    () => overtimePreviewCents(hours, hourlyRate, premiumPercent),
    [hours, hourlyRate, premiumPercent]
  );
  const overtimeBatchById = useMemo(
    () => new Map(overtimeBatches.map((batch) => [batch.id, batch])),
    [overtimeBatches]
  );

  async function createLoan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = normalizeAmount(loanAmount);
    if (!ready || !amount || !personName.trim() || !loanAccountId || !loanDate ||
        liquidAccounts.every((account) => account.id !== loanAccountId) ||
        (expectedDate && expectedDate < loanDate)) {
      onNotice("Confira a pessoa, o valor, a conta de origem e as datas do empréstimo.");
      return;
    }
    setSaving(true);
    try {
      const { error } = await client.rpc("create_receivable_loan", {
        p_person_name: personName.trim(),
        p_amount: amount,
        p_loan_date: loanDate,
        p_expected_date: expectedDate || null,
        p_source_account_id: loanAccountId,
        p_notes: loanNotes.trim() || null,
        p_idempotency_key: key()
      });
      if (error) throw error;
      setPersonName(""); setLoanAmount(""); setExpectedDate(""); setLoanNotes("");
      setSheet(null);
      onNotice("Empréstimo registrado. O saldo bancário foi debitado e o valor entrou em A Receber, sem virar despesa.");
      await load();
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Não foi possível registrar o empréstimo.");
    } finally { setSaving(false); }
  }

  async function registerRepayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = normalizeAmount(repaymentAmount);
    if (!ready || !repaymentLoanId || !amount || !repaymentAccountId ||
        liquidAccounts.every((account) => account.id !== repaymentAccountId)) {
      onNotice("Selecione o empréstimo, o valor recebido e a conta de destino.");
      return;
    }
    setSaving(true);
    try {
      const { error } = await client.rpc("register_receivable_repayment", {
        p_loan_id: repaymentLoanId,
        p_destination_account_id: repaymentAccountId,
        p_amount: amount,
        p_received_date: repaymentDate,
        p_idempotency_key: key()
      });
      if (error) throw error;
      setRepaymentAmount("");
      setSheet(null);
      onNotice("Devolução registrada. O dinheiro voltou à conta e o saldo a receber foi reduzido, sem ser tratado como salário.");
      await load();
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Não foi possível registrar o recebimento.");
    } finally { setSaving(false); }
  }

  async function recordOvertime(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const rate = normalizeAmount(hourlyRate);
    const hoursValue = hours.trim().replace(",", ".");
    const premium = premiumPercent.trim().replace(",", ".");
    if (!ready || !/^\d{1,2}(?:\.\d{1,2})?$/.test(hoursValue) || Number(hoursValue) <= 0 ||
        !rate || !/^(?:\d{1,3})(?:\.\d{1,2})?$/.test(premium) || Number(premium) > 500) {
      onNotice("Informe horas, valor da hora e adicional válidos.");
      return;
    }
    setSaving(true);
    try {
      const { error } = await client.rpc("record_overtime_entry", {
        p_work_date: workDate,
        p_hours: hoursValue,
        p_hourly_rate: rate,
        p_premium_percent: premium,
        p_description: overtimeDescription.trim() || null,
        p_idempotency_key: key()
      });
      if (error) throw error;
      setHours(""); setHourlyRate(""); setOvertimeDescription("");
      setSheet(null);
      onNotice("Horas extras registradas como previsão. O saldo bancário não foi alterado.");
      await load();
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Não foi possível registrar as horas extras.");
    } finally { setSaving(false); }
  }

  async function convertOvertime(entryIds: string[]) {
    if (!ready || entryIds.length === 0 || !overtimeAccountId ||
        liquidAccounts.every((account) => account.id !== overtimeAccountId)) {
      onNotice("Selecione horas extras pendentes e uma conta bancária de destino.");
      return;
    }
    setSaving(true);
    try {
      const { error } = await client.rpc("convert_overtime_to_receipt", {
        p_entry_ids: entryIds,
        p_destination_account_id: overtimeAccountId,
        p_received_date: overtimeReceiptDate,
        p_idempotency_key: key()
      });
      if (error) throw error;
      setSelectedOvertimeIds((current) => current.filter((id) => !entryIds.includes(id)));
      try { window.localStorage.setItem(OVERTIME_ACCOUNT_KEY, overtimeAccountId); } catch { /* sessão continua funcional */ }
      onNotice("Recebimento confirmado. O saldo da conta foi atualizado e as horas selecionadas foram arquivadas no ciclo.");
      await load();
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Não foi possível converter as horas extras.");
    } finally { setSaving(false); }
  }

  const summaryTile = "@container grid gap-0.5 rounded-card border border-border-soft bg-card shadow-surface p-4";
  const summaryValue = "whitespace-nowrap font-display text-[clamp(24px,10cqi,30px)] font-bold leading-[1.15] tracking-tight tabular-nums text-foreground";
  const dateBR = (iso: string) => new Date(iso + "T12:00:00").toLocaleDateString("pt-BR");
  return (
    <section className="receivables-panel grid gap-4" id="recebiveis" aria-labelledby="receivables-title">
      <SectionHeader title="Recebíveis" titleId="receivables-title" icon={HandCoins} caption="Horas extras e valores a receber" />
      <div className="receivables-summary grid grid-cols-2 gap-3">
        <article className={summaryTile}><span className="text-caption font-medium text-muted-foreground">Empréstimos a receber</span><strong className={summaryValue}><Money value={totalReceivable} variant="figure" /></strong></article>
        <article className={summaryTile}><span className="text-caption font-medium text-muted-foreground">Previsão de horas extras</span><strong className={summaryValue}><Money value={overtimeForecast} variant="figure" /></strong></article>
      </div>
      {loadError && <p className="rounded-control border border-border bg-elevated px-4 py-3 text-[13px] text-foreground" role="status">{loadError}</p>}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Card>
          <SectionHeader as="h3" title="Emprestar dinheiro" caption="Não entra nos gastos pessoais" />
          <FormSheet {...sheetProps("loan")} label="Registrar empréstimo" title="Registrar empréstimo" description="O valor sai da conta e entra em A Receber, sem virar despesa.">
            <FormGrid onSubmit={(event) => void createLoan(event)}>
              <label>Nome da pessoa<input value={personName} onChange={(event) => setPersonName(event.target.value)} maxLength={120} required /></label>
              <label>Valor emprestado (R$)<input className="tabular-nums" inputMode="decimal" value={loanAmount} onChange={(event) => setLoanAmount(formatBrlInput(event.target.value))} placeholder="0,00" required /></label>
              <label>Conta de origem<select value={loanAccountId} onChange={(event) => setLoanAccountId(event.target.value)} required><option value="">Selecione</option>{liquidAccounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></label>
              <DatePicker label="Data do empréstimo" value={loanDate} onChange={(value) => setLoanDate(value)} required />
              <DatePicker label="Previsão de devolução" min={loanDate} value={expectedDate} onChange={(value) => setExpectedDate(value)} />
              <label className="wide-field">Observações<input value={loanNotes} onChange={(event) => setLoanNotes(event.target.value)} maxLength={500} /></label>
              <FormSubmit disabled={!ready || saving || liquidAccounts.length===0}>Registrar empréstimo</FormSubmit>
            </FormGrid>
          </FormSheet>
          {loans.length===0 ? <EmptyState icon={HandCoins} compact title="Nenhum valor emprestado" action={<Button variant="primary" onClick={() => setSheet("loan")}>Registrar empréstimo</Button>}>Empreste a alguém e acompanhe a devolução por aqui, sem virar despesa.</EmptyState> : <RowList>{loans.map((loan) => {
            const outstanding = outstandingByLoan.get(loan.id) ?? 0n;
            const account = accounts.find((item) => item.id===loan.source_account_id);
            return <RowItem key={loan.id} title={loan.person_name} value={<><Money value={outstanding} variant="inline" className="font-semibold text-foreground" /> a receber</>} meta={<>Emprestado em {dateBR(loan.loan_date)} · Origem: {account?.name ?? "Conta"}</>} />;
          })}</RowList>}
        </Card>

        <Card>
          <SectionHeader as="h3" title="Devoluções" caption="Recebimento parcial ou total" />
          <FormSheet {...sheetProps("repayment")} label="Registrar devolução" title="Registrar devolução" description="O dinheiro volta à conta e reduz o saldo a receber.">
            <FormGrid onSubmit={(event) => void registerRepayment(event)}>
              <label>Empréstimo<select value={repaymentLoanId} onChange={(event) => setRepaymentLoanId(event.target.value)} required><option value="">Selecione</option>{loans.filter((loan) => (outstandingByLoan.get(loan.id) ?? 0n)>0n).map((loan) => <option key={loan.id} value={loan.id}>{loan.person_name} · {money(outstandingByLoan.get(loan.id) ?? 0n)}</option>)}</select></label>
              <label>Valor recebido (R$)<input className="tabular-nums" inputMode="decimal" value={repaymentAmount} onChange={(event) => setRepaymentAmount(formatBrlInput(event.target.value))} placeholder="0,00" required /></label>
              <label>Conta de destino<select value={repaymentAccountId} onChange={(event) => setRepaymentAccountId(event.target.value)} required><option value="">Selecione</option>{liquidAccounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></label>
              <DatePicker label="Data do recebimento" value={repaymentDate} onChange={(value) => setRepaymentDate(value)} required />
              <FormSubmit disabled={!ready || saving}>Registrar devolução</FormSubmit>
            </FormGrid>
          </FormSheet>
          <div className="flex items-center justify-between gap-3"><strong className="text-body font-semibold text-foreground">Histórico de devoluções</strong><span className="text-caption font-medium text-muted-foreground tabular-nums">{repayments.length}</span></div>
          {repayments.length===0 ? <EmptyState icon={Undo2} compact title="Nenhuma devolução ainda" action={<Button variant="primary" onClick={() => setSheet("repayment")}>Registrar devolução</Button>}>Quando alguém devolver parte ou todo o valor, registre aqui e o dinheiro volta para a conta.</EmptyState> : <RowList>{repayments.slice(0,8).map((repayment) => <RowItem key={repayment.id} title={loans.find((loan) => loan.id===repayment.loan_id)?.person_name ?? "Empréstimo"} value={money(centsOf(repayment.amount))} meta={dateBR(repayment.received_date)} />)}</RowList>}
        </Card>

        <Card>
          <SectionHeader as="h3" title="Banco de horas extras" caption="Previsão, não saldo disponível" />
          <FormSheet {...sheetProps("overtime")} label="Registrar horas extras" title="Registrar horas extras" description="Entra como previsão; o saldo da conta não muda.">
            <FormGrid onSubmit={(event) => void recordOvertime(event)}>
              <DatePicker label="Data trabalhada" value={workDate} onChange={(value) => setWorkDate(value)} required />
              <label>Horas extras<input className="tabular-nums" inputMode="decimal" value={hours} onChange={(event) => setHours(event.target.value)} placeholder="Ex.: 2,5" required /></label>
              <label>Valor da hora (R$)<input className="tabular-nums" inputMode="decimal" value={hourlyRate} onChange={(event) => setHourlyRate(formatBrlInput(event.target.value))} placeholder="0,00" required /></label>
              <label>Adicional (%)<select value={premiumPercent} onChange={(event) => setPremiumPercent(event.target.value)}><option value="0">Sem adicional</option><option value="50">+50%</option><option value="100">+100%</option><option value="150">+150%</option><option value="200">+200%</option></select></label>
              <label className="wide-field">Descrição (opcional)<input value={overtimeDescription} onChange={(event) => setOvertimeDescription(event.target.value)} maxLength={240} /></label>
              {overtimePreview !== null && <p className="col-span-full text-caption leading-relaxed text-muted-foreground tabular-nums">Prévia: {hours.trim()} h × {money(centsOf(normalizeAmount(hourlyRate) ?? "0"))}/h{Number(premiumPercent) > 0 ? ` +${Number(premiumPercent).toLocaleString("pt-BR")}%` : ""} = <Money value={overtimePreview} variant="inline" className="font-semibold text-foreground" /></p>}
              <FormSubmit disabled={!ready || saving}>Registrar horas extras</FormSubmit>
            </FormGrid>
          </FormSheet>
          {overtimeGroups.length===0 ? <EmptyState icon={Clock} compact title="Nenhuma hora extra registrada" action={<Button variant="primary" onClick={() => setSheet("overtime")}>Registrar horas extras</Button>}>Registre as horas trabalhadas com o valor da hora e o adicional para acompanhar a previsão de recebimento.</EmptyState> : <>
            {pendingOvertime.length > 0 && <div className="grid gap-3 border-t border-border pt-3">
              <label>Receber na conta<select value={overtimeAccountId} onChange={(event) => setOvertimeAccountId(event.target.value)} required><option value="">Selecione</option>{liquidAccounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></label>
              <DatePicker label="Data do recebimento" value={overtimeReceiptDate} onChange={(value) => setOvertimeReceiptDate(value)} required />
            </div>}
            <div className="grid gap-3">
              {overtimeGroups.map((group) => {
                if (group.closed) {
                  const convertedBatches = group.converted
                    .map((entry) => (entry.conversion_batch_id ? overtimeBatchById.get(entry.conversion_batch_id) : undefined))
                    .filter((batch): batch is OvertimeBatchRow => batch !== undefined)
                    .sort((a, b) => (a.received_date < b.received_date ? 1 : -1));
                  const latestBatch = convertedBatches[0];
                  const latestAccount = latestBatch ? liquidAccounts.find((account) => account.id === latestBatch.destination_account_id) : undefined;
                  return <article key={group.key} className="grid gap-1 rounded-card border border-border-soft bg-elevated p-4">
                    <div className="flex items-center justify-between gap-3">
                      <strong className="text-body font-semibold text-foreground">{group.label}</strong>
                      <Badge tone="positive">Convertido ✓</Badge>
                    </div>
                    <Money value={group.convertedAmountCents} variant="figure" className="font-display text-[clamp(20px,6vw,24px)] text-foreground" />
                    <span className="text-caption text-muted-foreground tabular-nums">{group.convertedHours.toLocaleString("pt-BR")} h · {group.converted.length} registro(s)</span>
                    {latestBatch && <span className="text-caption text-muted-foreground">Recebido em {dateBR(latestBatch.received_date)}{latestAccount ? ` · ${latestAccount.name}` : ""}</span>}
                  </article>;
                }
                const selectedInMonth = group.pending.filter((entry) => selectedOvertimeIds.includes(entry.id));
                const selectedTotal = selectedInMonth.reduce((sum, entry) => sum + centsOf(entry.expected_amount), 0n);
                const destinationAccount = liquidAccounts.find((account) => account.id === overtimeAccountId);
                const hint = selectedInMonth.length === 0
                  ? "Toque nas horas para escolher o que converter."
                  : !destinationAccount
                    ? "Escolha a conta de destino para converter."
                    : `Vai para ${destinationAccount.name} em ${dateBR(overtimeReceiptDate)}.`;
                const toggleMonth = (selectAll: boolean) => {
                  const monthIds = group.pending.map((entry) => entry.id);
                  setSelectedOvertimeIds((current) => selectAll
                    ? [...new Set([...current, ...monthIds])]
                    : current.filter((id) => !monthIds.includes(id)));
                };
                return <article key={group.key} className="grid gap-3 rounded-card border border-border-soft bg-elevated p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="grid gap-0.5">
                      <strong className="text-body font-semibold text-foreground">{group.label}</strong>
                      <span className="text-caption text-muted-foreground tabular-nums">{group.pending.length} registro(s) · {group.pendingHours.toLocaleString("pt-BR")} h pendentes</span>
                    </div>
                    <Money value={group.pendingAmountCents} variant="figure" className="font-display text-[clamp(20px,6vw,24px)] text-foreground" />
                  </div>
                  {group.convertedAmountCents > 0n && <div className="grid gap-1.5">
                    <ProgressBar value={group.convertedPercent} label={`${money(group.convertedAmountCents)} já convertido em ${group.label}`} />
                    <span className="text-caption text-muted-foreground tabular-nums"><Money value={group.convertedAmountCents} variant="inline" /> já convertido neste mês</span>
                  </div>}
                  <RowList className="gap-2">{group.pending.map((entry) => {
                    const selected = selectedOvertimeIds.includes(entry.id);
                    const premium = Number(entry.premium_percent);
                    return <li key={entry.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
                      <label className={selected ? "flex min-h-11 cursor-pointer items-start gap-3 rounded-control border border-primary bg-primary-soft p-3 text-[13px] font-normal text-muted-foreground" : "flex min-h-11 cursor-pointer items-start gap-3 rounded-control border border-border bg-input-background p-3 text-[13px] font-normal text-muted-foreground"}><input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-primary" checked={selected} onChange={(event) => setSelectedOvertimeIds((current) => event.target.checked ? [...current, entry.id] : current.filter((id) => id !== entry.id))} aria-label={`Selecionar horas extras de ${dateBR(entry.work_date)}`} /><span className="grid min-w-0 gap-0.5"><strong className="text-foreground">{entry.description || `Hora extra · ${dateBR(entry.work_date)}`}</strong><small className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-caption tabular-nums">{Number(entry.hours).toLocaleString("pt-BR")} h × {money(centsOf(entry.hourly_rate))}/h{premium > 0 && <Badge tone="accent">+{premium.toLocaleString("pt-BR")}%</Badge>}<span>· {dateBR(entry.work_date)}</span></small></span></label>
                      <Money value={centsOf(entry.expected_amount)} className="text-[13px] text-foreground" />
                    </li>;
                  })}</RowList>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-caption font-medium text-muted-foreground tabular-nums">{selectedInMonth.length} selecionada(s)</span>
                    <div className="flex gap-3">
                      <button type="button" className="text-caption font-medium text-primary" onClick={() => toggleMonth(true)}>Todas</button>
                      <button type="button" className="text-caption font-medium text-muted-foreground" onClick={() => toggleMonth(false)}>Limpar</button>
                    </div>
                  </div>
                  <form className="grid gap-2 border-t border-border pt-3" onSubmit={(event) => { event.preventDefault(); void convertOvertime(selectedInMonth.map((entry) => entry.id)); }}>
                    <FormSubmit className="min-[560px]:justify-self-stretch" disabled={!ready || saving || selectedInMonth.length === 0}>{selectedTotal > 0n ? <>Converter <Money value={selectedTotal} variant="inline" /> deste mês</> : "Converter deste mês"}</FormSubmit>
                    <p className="text-caption leading-relaxed text-muted-foreground">{hint}</p>
                  </form>
                </article>;
              })}
            </div>
          </>}
        </Card>
      </div>
    </section>
  );
}
