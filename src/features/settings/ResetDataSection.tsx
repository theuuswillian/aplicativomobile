import { useId, useState } from "react";
import { AlertTriangle, Check, Download, Eraser, Trash2 } from "lucide-react";
import { Button, Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "../../components/ui";
import { RESET_CONFIRMATION, RESET_DELETED_ITEMS, RESET_KEPT_ITEMS, isResetConfirmed } from "./reset-data";

type Props = {
  /** Outra operação da conta em andamento (exportar, sair, excluir conta). */
  busy: boolean;
  /** Baixa a exportação em JSON antes de apagar. */
  onExport: () => void;
  /** Apaga os dados no servidor e reinicia a tela; lança Error com a mensagem para o usuário. */
  onReset: () => Promise<void>;
};

/** "Zona de perigo" de Ajustes: apaga todos os dados financeiros e mantém a conta. */
export function ResetDataSection({ busy, onExport, onReset }: Props) {
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const inputId = useId();
  const errorId = useId();
  const confirmed = isResetConfirmed(confirmation);

  function changeOpen(next: boolean) {
    if (submitting) return;
    setOpen(next);
    if (!next) { setConfirmation(""); setError(""); }
  }

  async function submit() {
    if (!confirmed || submitting) return;
    setSubmitting(true); setError("");
    try {
      await onReset();
      setSubmitting(false);
      setOpen(false); setConfirmation("");
    } catch (reason) {
      setSubmitting(false);
      setError(reason instanceof Error ? reason.message : "Não foi possível apagar seus dados agora. Tente novamente em instantes.");
    }
  }

  return <section className="danger-zone grid min-w-0 gap-3 rounded-card border border-negative/40 bg-background p-4" aria-labelledby="danger-zone-title">
    <header className="grid gap-1">
      <h3 id="danger-zone-title" className="m-0 flex items-center gap-2 text-body font-semibold text-negative"><AlertTriangle size={18} strokeWidth={1.75} aria-hidden="true" /> Zona de perigo</h3>
      <p className="m-0 text-[13px] text-muted-foreground">Apague todos os dados financeiros e recomece do zero. Seu login, perfil, preferências e o vínculo do WhatsApp continuam.</p>
    </header>
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild><Button variant="destructive" icon={Eraser} className="min-h-11 justify-self-start lg:min-h-10" disabled={busy}>Apagar todos os dados</Button></DialogTrigger>
      <DialogContent showClose={!submitting} aria-busy={submitting}
        onEscapeKeyDown={(event) => { if (submitting) event.preventDefault(); }}
        onPointerDownOutside={(event) => { if (submitting) event.preventDefault(); }}
        onInteractOutside={(event) => { if (submitting) event.preventDefault(); }}
        className="max-h-[min(92dvh,760px)] overflow-y-auto overscroll-contain">
        <DialogHeader>
          <DialogTitle>Apagar todos os dados?</DialogTitle>
          <DialogDescription>Essa ação não pode ser desfeita. As categorias padrão voltam automaticamente.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-2 min-[560px]:grid-cols-[3fr_2fr]">
          <div className="grid content-start gap-1.5 rounded-control bg-negative-soft px-3 py-2.5">
            <strong className="text-[13px] font-semibold text-negative-on-soft">Será apagado</strong>
            <ul className="m-0 grid list-none gap-1 p-0" aria-label="Será apagado">{RESET_DELETED_ITEMS.map((item) => <li key={item} className="flex gap-2 text-[13px] leading-snug text-foreground"><Trash2 size={14} strokeWidth={1.75} className="mt-0.5 shrink-0 text-negative" aria-hidden="true" />{item}</li>)}</ul>
          </div>
          <div className="grid content-start gap-1.5 rounded-control bg-elevated px-3 py-2.5">
            <strong className="text-[13px] font-semibold text-foreground">Continua</strong>
            <ul className="m-0 grid list-none gap-1 p-0" aria-label="Continua">{RESET_KEPT_ITEMS.map((item) => <li key={item} className="flex gap-2 text-[13px] leading-snug text-foreground"><Check size={14} strokeWidth={1.75} className="mt-0.5 shrink-0 text-positive" aria-hidden="true" />{item}</li>)}</ul>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <p className="m-0 min-w-0 flex-1 basis-40 text-[13px] text-muted-foreground">Quer guardar uma cópia antes?</p>
          <Button variant="secondary" icon={Download} className="min-h-11 lg:min-h-10" disabled={busy || submitting} onClick={onExport}>Exportar meus dados</Button>
        </div>
        <label htmlFor={inputId} className="grid gap-1.5 text-[13px] font-medium text-foreground">Digite {RESET_CONFIRMATION} para confirmar
          <input id={inputId} value={confirmation} onChange={(event) => setConfirmation(event.target.value)}
            onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void submit(); } }}
            autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="done"
            placeholder={RESET_CONFIRMATION} disabled={submitting}
            aria-invalid={error ? true : undefined} aria-describedby={error ? errorId : undefined}
            className="min-h-11 text-base" />
        </label>
        {error && <p id={errorId} role="alert" className="m-0 rounded-control bg-negative-soft p-3 text-[13px] text-negative-on-soft">{error}</p>}
        <DialogFooter className="sticky -bottom-5 z-[1] -mx-5 -mb-5 border-t border-border bg-card px-5 pt-3 pb-5">
          <DialogClose asChild><Button variant="secondary" className="min-h-11 lg:min-h-10" disabled={submitting}>Cancelar</Button></DialogClose>
          <Button variant="destructive" icon={Eraser} className="min-h-11 lg:min-h-10" disabled={!confirmed || submitting} onClick={() => void submit()}>{submitting ? "Apagando…" : "Apagar dados"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </section>;
}
