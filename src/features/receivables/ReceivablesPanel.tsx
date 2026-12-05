import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Clock, HandCoins, Undo2 } from "lucide-react";
import { todayInBrazil } from "../../lib/date";
import { decimalToCents, formatBrlInput, parseBrlAmount } from "../../lib/money";
import { Card, DatePicker, EmptyState, FormGrid, FormSheet, FormSubmit, Money, RowItem, RowList, SectionHeader } from "../../components/ui";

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

export function ReceivablesPanel({ client, userId, accounts, onNotice, onLedgerChange }: Props) {
  const liquidAccounts = useMemo(
    () => accounts.filter((account) => account.account_type !== "investment"),
    [accounts]
  );
  const [loans, setLoans] = useState<LoanRow[]>([]);
  const [repayments, setRepayments] = useState<RepaymentRow[]>([]);
  const [overtime, setOvertime] = useState<OvertimeRow[]>([]);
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
  const [overtimeAccountId, setOvertimeAccountId] = useState("");
  const [overtimeReceiptDate, setOvertimeReceiptDate] = useState(todayInBrazil);
  const [saving, setSaving] = useState(false);
  /** Formulário aberto na folha (um por vez). */
  const [sheet, setSheet] = useState<"loan" | "repayment" | "overtime" | null>(null);
  const sheetProps = (id: "loan" | "repayment" | "overtime") => ({ open: sheet === id, onOpenChange: (open: boolean) => setSheet(open ? id : null) });

  const load = useCallback(async () => {
    setLoadError("");
    const [loanResult, repaymentResult, overtimeResult] = await Promise.all([
      client.from("receivable_loans").select("id,person_name,principal_amount,loan_date,expected_date,source_account_id,notes").eq("user_id", userId).order("loan_date", { ascending: false }),
      client.from("receivable_repayments").select("id,loan_id,amount,received_date").eq("user_id", userId).order("received_date", { ascending: false }),
      client.from("overtime_entries").select("id,work_date,hours,hourly_rate,premium_percent,expected_amount,description,status").eq("user_id", userId).order("work_date", { ascending: false })
    ]);
    const error = loanResult.error ?? repaymentResult.error ?? overtimeResult.error;
    if (error) {
      setReady(false);
      setLoadError("A estrutura financeira ainda não foi ativada no banco. Os formulários serão liberados após a validação e aplicação da migration.");
      return;
    }
    setLoans((loanResult.data ?? []) as LoanRow[]);
    setRepayments((repaymentResult.data ?? []) as RepaymentRow[]);
    setOvertime((overtimeResult.data ?? []) as OvertimeRow[]);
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

  async function convertOvertime() {
    if (!ready || selectedOvertimeIds.length === 0 || !overtimeAccountId ||
        liquidAccounts.every((account) => account.id !== overtimeAccountId)) {
      onNotice("Selecione horas extras pendentes e uma conta bancária de destino.");
      return;
    }
    setSaving(true);
    try {
      const { error } = await client.rpc("convert_overtime_to_receipt", {
        p_entry_ids: selectedOvertimeIds,
        p_destination_account_id: overtimeAccountId,
        p_received_date: overtimeReceiptDate,
        p_idempotency_key: key()
      });
      if (error) throw error;
      setSelectedOvertimeIds([]);
      onNotice("Recebimento confirmado. O saldo da conta foi atualizado e as horas selecionadas foram arquivadas no ciclo.");
      await load();
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Não foi possível converter as horas extras.");
    } finally { setSaving(false); }
  }

  const summaryTile = "@container grid gap-0.5 rounded-card border border-border-soft bg-card shadow-surface p-4";
  const summaryValue = "whitespace-nowrap text-[clamp(16px,11cqi,20px)] font-bold tracking-tight tabular-nums text-foreground";
  const dateBR = (iso: string) => new Date(iso + "T12:00:00").toLocaleDateString("pt-BR");
  return (
    <section className="receivables-panel grid gap-4" aria-labelledby="receivables-title">
      <div className="receivables-summary grid grid-cols-2 gap-3">
        <article className={summaryTile}><span className="text-caption font-medium text-muted-foreground">Empréstimos a receber</span><strong className={summaryValue}><Money value={totalReceivable} variant="figure" /></strong></article>
        <article className={summaryTile}><span className="text-caption font-medium text-muted-foreground">Previsão de horas extras</span><strong className={summaryValue}><Money value={overtimeForecast} variant="figure" /></strong></article>
      </div>
      {loadError && <p className="rounded-control border border-border bg-elevated px-4 py-3 text-[13px] text-foreground" role="status">{loadError}</p>}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Card>
          <SectionHeader as="h3" titleId="receivables-title" title="Emprestar dinheiro" caption="Não entra nos gastos pessoais" />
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
          {loans.length===0 ? <EmptyState icon={HandCoins} compact>Nenhum valor emprestado em aberto.</EmptyState> : <RowList>{loans.map((loan) => {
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
          {repayments.length===0 ? <EmptyState icon={Undo2} compact>As devoluções registradas aparecerão aqui.</EmptyState> : <RowList>{repayments.slice(0,8).map((repayment) => <RowItem key={repayment.id} title={loans.find((loan) => loan.id===repayment.loan_id)?.person_name ?? "Empréstimo"} value={money(centsOf(repayment.amount))} meta={dateBR(repayment.received_date)} />)}</RowList>}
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
              <FormSubmit disabled={!ready || saving}>Registrar horas extras</FormSubmit>
            </FormGrid>
          </FormSheet>
          {pendingOvertime.length===0 ? <EmptyState icon={Clock} compact>Nenhuma hora extra pendente.</EmptyState> : <RowList className="gap-2">{pendingOvertime.map((entry) => <li key={entry.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
            <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-control border border-border bg-input-background p-3 text-[13px] font-normal text-muted-foreground"><input type="checkbox" checked={selectedOvertimeIds.includes(entry.id)} onChange={(event) => setSelectedOvertimeIds((current) => event.target.checked ? [...current,entry.id] : current.filter((id) => id!==entry.id))} /><span className="grid min-w-0"><strong className="text-foreground">{entry.description || "Horas extras"}</strong><small className="text-caption tabular-nums">{Number(entry.hours).toLocaleString("pt-BR")} h · +{Number(entry.premium_percent).toLocaleString("pt-BR")}% · {dateBR(entry.work_date)}</small></span></label>
            <Money value={centsOf(entry.expected_amount)} className="text-[13px] text-foreground" />
          </li>)}</RowList>}
          {pendingOvertime.length > 0 && <form className="grid gap-3 border-t border-border pt-3" onSubmit={(event) => { event.preventDefault(); void convertOvertime(); }}>
            <label>Receber na conta<select value={overtimeAccountId} onChange={(event) => setOvertimeAccountId(event.target.value)} required><option value="">Selecione</option>{liquidAccounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></label>
            <DatePicker label="Data do recebimento" value={overtimeReceiptDate} onChange={(value) => setOvertimeReceiptDate(value)} required />
            <FormSubmit className="min-[560px]:justify-self-stretch" disabled={!ready || saving || selectedOvertimeIds.length===0}>Converter em recebimento</FormSubmit>
          </form>}
          {overtime.filter((entry) => entry.status==="converted").length>0 && <p className="text-caption leading-relaxed text-muted-foreground tabular-nums">{overtime.filter((entry) => entry.status==="converted").length} registro(s) já convertido(s) em recebimento.</p>}
        </Card>
      </div>
    </section>
  );
}
