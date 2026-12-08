import { useId, useState } from "react";
import { Download, ShieldCheck, Trash2 } from "lucide-react";
import { Button, Card, Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "../../components/ui";
import { DELETE_ACCOUNT_CONFIRMATION, isDeleteAccountConfirmed } from "./settings";

type Props = {
  /** Outra operação da conta em andamento (exportar, sair, apagar dados). */
  busy: boolean;
  /** Baixa a exportação em JSON. */
  onExport: () => void;
  /** Exclui a conta com a senha atual; lança Error com a mensagem para o usuário. */
  onDeleteAccount: (password: string) => Promise<void>;
};

/** Cartão de dados e privacidade de Ajustes: exportar dados e excluir a conta, com o mesmo padrão de confirmação explícita do "Apagar todos os dados". */
export function DataPrivacyCard({ busy, onExport, onDeleteAccount }: Props) {
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const confirmId = useId();
  const passwordId = useId();
  const errorId = useId();
  const confirmed = isDeleteAccountConfirmed(confirmation);

  function changeOpen(next: boolean) {
    if (submitting) return;
    setOpen(next);
    if (!next) { setConfirmation(""); setPassword(""); setError(""); }
  }

  async function submit() {
    if (!confirmed || !password || submitting) return;
    setSubmitting(true); setError("");
    try {
      await onDeleteAccount(password);
      setSubmitting(false);
      setOpen(false); setConfirmation(""); setPassword("");
    } catch (reason) {
      setSubmitting(false);
      setError(reason instanceof Error ? reason.message : "Não foi possível excluir sua conta agora. Tente novamente em instantes.");
    }
  }

  return <Card className="settings-data-card bg-background" title="Dados e privacidade" titleId="settings-data-title" icon={ShieldCheck} caption="Exportação e exclusão da conta">
    <div className="grid gap-1.5">
      <strong className="text-body font-semibold text-foreground">Exportar meus dados</strong>
      <p className="m-0 text-[13px] text-muted-foreground">Baixe uma cópia em JSON com seus lançamentos, contas, metas e investimentos. A exportação inclui metadados dos comprovantes; os arquivos podem ser abertos individualmente no histórico.</p>
      <Button variant="secondary" icon={Download} className="min-h-11 justify-self-start lg:min-h-10" onClick={() => void onExport()} disabled={busy}>Exportar meus dados (JSON)</Button>
    </div>
    <div className="grid gap-1.5 border-t border-border pt-3">
      <strong className="text-body font-semibold text-negative">Excluir minha conta</strong>
      <p className="m-0 text-[13px] text-muted-foreground">Exclui permanentemente sua conta, seus dados e os comprovantes privados. Essa ação não pode ser desfeita.</p>
      <Dialog open={open} onOpenChange={changeOpen}>
        <DialogTrigger asChild><Button variant="destructive" icon={Trash2} className="min-h-11 justify-self-start lg:min-h-10" disabled={busy}>Excluir minha conta</Button></DialogTrigger>
        <DialogContent showClose={!submitting} aria-busy={submitting}
          onEscapeKeyDown={(event) => { if (submitting) event.preventDefault(); }}
          onPointerDownOutside={(event) => { if (submitting) event.preventDefault(); }}
          onInteractOutside={(event) => { if (submitting) event.preventDefault(); }}
          className="max-h-[min(92dvh,760px)] overflow-y-auto overscroll-contain">
          <DialogHeader>
            <DialogTitle>Excluir minha conta permanentemente?</DialogTitle>
            <DialogDescription>Essa ação não pode ser desfeita. A exclusão exige autenticação recente (últimos 15 minutos), remove comprovantes do Storage e apaga os dados vinculados à conta.</DialogDescription>
          </DialogHeader>
          <label htmlFor={confirmId} className="grid gap-1.5 text-[13px] font-medium text-foreground">Para excluir, digite {DELETE_ACCOUNT_CONFIRMATION}
            <input id={confirmId} value={confirmation} onChange={(event) => setConfirmation(event.target.value)}
              onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void submit(); } }}
              autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="done"
              placeholder={DELETE_ACCOUNT_CONFIRMATION} disabled={submitting}
              aria-invalid={error ? true : undefined} aria-describedby={error ? errorId : undefined}
              className="min-h-11 text-base" />
          </label>
          <label htmlFor={passwordId} className="grid gap-1.5 text-[13px] font-medium text-foreground">Confirme sua senha atual
            <input id={passwordId} type="password" value={password} onChange={(event) => setPassword(event.target.value)}
              onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void submit(); } }}
              autoComplete="current-password" placeholder="Senha da conta" disabled={submitting}
              aria-invalid={error ? true : undefined} aria-describedby={error ? errorId : undefined}
              className="min-h-11 text-base" />
          </label>
          {error && <p id={errorId} role="alert" className="m-0 rounded-control bg-negative-soft p-3 text-[13px] text-negative-on-soft">{error}</p>}
          <DialogFooter className="sticky -bottom-5 z-[1] -mx-5 -mb-5 border-t border-border bg-card px-5 pt-3 pb-5">
            <DialogClose asChild><Button variant="secondary" className="min-h-11 lg:min-h-10" disabled={submitting}>Cancelar</Button></DialogClose>
            <Button variant="destructive" icon={Trash2} className="min-h-11 lg:min-h-10" disabled={!confirmed || !password || submitting} onClick={() => void submit()}>{submitting ? "Excluindo…" : "Excluir minha conta permanentemente"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  </Card>;
}
