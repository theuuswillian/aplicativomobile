import type { Dispatch, FormEvent, SetStateAction } from "react";
import { CategoryCombobox, type ComboCategory } from "../../components/categories/CategoryCombobox";
import type { DashboardTab, GastosView } from "../../components/layout/navigation";
import { DatePicker, FileField, FormSubmit } from "../../components/ui";
import type { CategoryKind } from "../../data/default-categories";
import { formatBrlInput } from "../../lib/money";
import type { AccountRow, Profile, ReceiptDraft, Theme } from "../../types/app";
import { SettingsPanel } from "./SettingsPanel";

export type AccountPanelProps = {
  hidden: boolean;
  profile: Profile | null;
  email: string | undefined;
  busy: boolean;
  onSaveName: (name: string | null) => Promise<void>;
  theme: Theme;
  effectiveTheme: "dark" | "light";
  onThemeChange: (theme: Theme) => void;
  balancesHidden: boolean;
  onToggleBalancesHidden: () => void;
  onExport: () => void;
  onDeleteAccount: (password: string) => Promise<void>;
  onReset: () => Promise<void>;
  onSignOut: () => void;
  onNavigate: (tab: DashboardTab, options?: { view?: GastosView }) => void;
  recoveryMode: boolean;
  newPassword: string;
  onNewPasswordChange: (value: string) => void;
  onUpdatePassword: (event: FormEvent<HTMLFormElement>) => void;
  assistantQuestion: string;
  setAssistantQuestion: Dispatch<SetStateAction<string>>;
  assistantConsent: boolean;
  setAssistantConsent: Dispatch<SetStateAction<boolean>>;
  assistantAnswer: string;
  onAskAssistant: (event: FormEvent<HTMLFormElement>) => void;
  receiptFile: File | null;
  setReceiptFile: Dispatch<SetStateAction<File | null>>;
  receiptConsent: boolean;
  setReceiptConsent: Dispatch<SetStateAction<boolean>>;
  receiptDraft: ReceiptDraft | null;
  setReceiptDraft: Dispatch<SetStateAction<ReceiptDraft | null>>;
  onPatchReceiptDraft: <K extends keyof ReceiptDraft>(key: K, value: ReceiptDraft[K]) => void;
  receiptAccountId: string;
  setReceiptAccountId: Dispatch<SetStateAction<string>>;
  onReadReceipt: (event: FormEvent<HTMLFormElement>) => void;
  onConfirmReceiptDraft: () => void;
  accounts: readonly AccountRow[];
  categoryPickerProps: {
    categories: ComboCategory[];
    onCreate: (name: string, kind: CategoryKind) => Promise<ComboCategory | null>;
    onRename: (id: string, name: string) => Promise<boolean>;
    onDelete: (id: string) => Promise<string | null>;
  };
};

/**
 * Secao "Conta": ajustes, assistente financeiro, leitura de comprovante e proximos passos.
 * Extraida do App.tsx sem mudanca de comportamento; tudo chega por props.
 */
export function AccountPanel({
  hidden,
  profile, email, busy, onSaveName,
  theme, effectiveTheme, onThemeChange, balancesHidden, onToggleBalancesHidden,
  onExport, onDeleteAccount, onReset, onSignOut, onNavigate,
  recoveryMode, newPassword, onNewPasswordChange, onUpdatePassword,
  assistantQuestion, setAssistantQuestion, assistantConsent, setAssistantConsent, assistantAnswer, onAskAssistant,
  receiptFile, setReceiptFile, receiptConsent, setReceiptConsent, receiptDraft, setReceiptDraft,
  onPatchReceiptDraft, receiptAccountId, setReceiptAccountId, onReadReceipt, onConfirmReceiptDraft,
  accounts, categoryPickerProps,
}: AccountPanelProps) {
  return (
    <>
      <SettingsPanel
        hidden={hidden}
        profile={profile}
        email={email}
        busy={busy}
        onSaveName={onSaveName}
        theme={theme}
        effectiveTheme={effectiveTheme}
        onThemeChange={onThemeChange}
        balancesHidden={balancesHidden}
        onToggleBalancesHidden={onToggleBalancesHidden}
        onExport={onExport}
        onDeleteAccount={onDeleteAccount}
        onReset={onReset}
        onSignOut={onSignOut}
        onNavigate={onNavigate}
        recoveryMode={recoveryMode}
        newPassword={newPassword}
        onNewPasswordChange={onNewPasswordChange}
        onUpdatePassword={onUpdatePassword}
      />
      <section className="panel grid min-w-0 content-start gap-4 rounded-card border border-border-soft bg-card shadow-surface p-4 lg:p-6" id="conta-assistente" hidden={hidden} aria-labelledby="assistant-title">
        <header className="grid gap-1"><span className="text-caption font-semibold tracking-wide text-primary uppercase">Inteligência artificial com controle</span>
        <h2 id="assistant-title" className="m-0 text-section font-semibold tracking-tight text-foreground">Assistente financeiro</h2></header>
        <p className="m-0 text-[13px] text-muted-foreground">Faça uma pergunta sobre seus lançamentos recentes. Nenhum dado é enviado sem sua confirmação explícita nesta solicitação.</p>
        <form className="assistant-form" onSubmit={(event) => void onAskAssistant(event)}>
          <label>Pergunta<textarea value={assistantQuestion} onChange={(event) => setAssistantQuestion(event.target.value)} maxLength={1000} rows={3} placeholder="Ex.: Quais despesas recentes devo revisar?" required /></label>
          <label className="consent-row"><input type="checkbox" checked={assistantConsent} disabled={busy} onChange={(event) => setAssistantConsent(event.target.checked)} /> Li e autorizo o envio da pergunta e dos até 20 lançamentos recentes à IA para gerar esta resposta. O envio ocorre somente ao tocar em Perguntar.</label>
          <FormSubmit disabled={busy || !assistantConsent || assistantQuestion.trim().length < 2}>Perguntar</FormSubmit>
        </form>
        {assistantAnswer && <p className="assistant-answer" role="status">{assistantAnswer}</p>}
      </section>

      <section className="panel grid min-w-0 content-start gap-4 rounded-card border border-border-soft bg-card shadow-surface p-4 lg:p-6" id="conta-comprovante" hidden={hidden} aria-labelledby="receipt-title">
        <header className="grid gap-1"><span className="text-caption font-semibold tracking-wide text-primary uppercase">Leitura assistida</span>
        <h2 id="receipt-title" className="m-0 text-section font-semibold tracking-tight text-foreground">Ler comprovante</h2></header>
        <p className="m-0 text-[13px] text-muted-foreground">Envie um PDF ou imagem para extrair uma prévia. O arquivo é processado em memória; esta etapa não armazena o anexo.</p>
        <form className="assistant-form" onSubmit={(event) => void onReadReceipt(event)}>
          <FileField label="Arquivo" accept="application/pdf,image/jpeg,image/png,image/webp" disabled={busy} fileName={receiptFile?.name} onFile={(file) => { setReceiptFile(file ?? null); setReceiptDraft(null); setReceiptConsent(false); }} />
          <label className="consent-row"><input type="checkbox" checked={receiptConsent} disabled={busy} onChange={(event) => setReceiptConsent(event.target.checked)} /> Autorizo o envio deste arquivo à IA para leitura e extração de uma prévia.</label>
          <FormSubmit disabled={busy || !receiptFile || !receiptConsent}>Analisar comprovante</FormSubmit>
        </form>
        {receiptDraft && <div className="receipt-preview">
          <strong>{receiptDraft.sufficient ? "Revise os dados extraídos" : "Não foi possível extrair um lançamento único"}</strong>
          {receiptDraft.sufficient && <div className="receipt-edit-grid">
            <label>Descrição<input value={receiptDraft.description ?? ""} onChange={(event) => onPatchReceiptDraft("description", event.target.value)} maxLength={80} required /></label>
            <label>Tipo<select value={receiptDraft.kind ?? "expense"} onChange={(event) => onPatchReceiptDraft("kind", event.target.value as "income" | "expense")}><option value="expense">Despesa</option><option value="income">Receita</option></select></label>
            <label>Valor (R$)<input inputMode="decimal" value={receiptDraft.amount ?? ""} onChange={(event) => onPatchReceiptDraft("amount", formatBrlInput(event.target.value))} placeholder="0,00" required /></label>
            <DatePicker label="Data" value={receiptDraft.date ?? ""} onChange={(value) => onPatchReceiptDraft("date", value)} required />
            <CategoryCombobox {...categoryPickerProps} label="Categoria" kind={receiptDraft.kind ?? "expense"} value={categoryPickerProps.categories.find((category) => category.kind === (receiptDraft.kind ?? "expense") && category.name.toLowerCase() === (receiptDraft.category ?? "").trim().toLowerCase())?.id ?? ""} onChange={(id) => onPatchReceiptDraft("category", categoryPickerProps.categories.find((category) => category.id === id)?.name ?? null)} />
            <label>Forma de pagamento<input value={receiptDraft.payment_method ?? ""} onChange={(event) => onPatchReceiptDraft("payment_method", event.target.value || null)} maxLength={40} placeholder="Opcional" /></label>
          </div>}
          {receiptDraft.warnings.length > 0 && <ul>{receiptDraft.warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul>}
          {receiptDraft.sufficient && <><label>Conta para registrar<select value={receiptAccountId} onChange={(event) => setReceiptAccountId(event.target.value)}><option value="">Selecione</option>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></label>{receiptDraft.installment_count && receiptDraft.installment_count > 1 && <p>Parcelamento identificado ({receiptDraft.installment_count} vezes). O registro parcelado ainda não está habilitado neste fluxo.</p>}<button className="primary-button" type="button" disabled={busy || !receiptAccountId || Boolean(receiptDraft.installment_count && receiptDraft.installment_count > 1)} onClick={() => void onConfirmReceiptDraft()}>Confirmar e criar lançamento</button></>}
        </div>}
        <p className="muted-copy">A confirmação cria somente o lançamento. O comprovante original fica armazenado em área privada, vinculado ao lançamento e acessível somente à sua conta.</p>
      </section>

      <section className="panel coming-panel grid min-w-0 content-start gap-4 rounded-card border border-border-soft bg-card shadow-surface p-4 lg:p-6 border-dashed bg-transparent" id="conta-proximos-passos" hidden={hidden} aria-labelledby="coming-title"><span className="text-caption font-semibold tracking-wide text-primary uppercase">Próximas conexões</span><h2 id="coming-title" className="m-0 text-section font-semibold tracking-tight text-foreground">Seu financeiro em expansão</h2><p className="m-0 text-[13px] text-muted-foreground">As integrações externas dependem da configuração de cada serviço. Nenhuma automação ou notificação é ativada sem a autorização necessária.</p></section>
    </>
  );
}
