import { useId, useState } from "react";
import { Pencil, UserRound } from "lucide-react";
import { Button, Card, Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "../../components/ui";
import type { Profile } from "../../types/app";
import { MAX_DISPLAY_NAME_LENGTH, normalizeDisplayName } from "./settings";

type Props = {
  profile: Profile | null;
  email: string | undefined;
  /** Outra operação da conta em andamento (exportar, sair, excluir conta). */
  busy: boolean;
  /** Salva o nome no servidor; lança Error com a mensagem para o usuário. */
  onSaveName: (name: string | null) => Promise<void>;
};

/** Cartão de perfil de Ajustes: mostra nome e e-mail e permite editar o nome. */
export function ProfileCard({ profile, email, busy, onSaveName }: Props) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const inputId = useId();
  const errorId = useId();
  const currentName = profile?.display_name ?? "";
  const normalized = normalizeDisplayName(name);
  const changed = normalized.ok && normalized.value !== (currentName || null);

  function changeOpen(next: boolean) {
    if (submitting) return;
    setOpen(next);
    if (next) { setName(currentName); setError(""); }
    else { setName(""); setError(""); }
  }

  async function submit() {
    if (!normalized.ok || !changed || submitting) return;
    setSubmitting(true); setError("");
    try {
      await onSaveName(normalized.value);
      setSubmitting(false);
      setOpen(false); setName("");
    } catch (reason) {
      setSubmitting(false);
      setError(reason instanceof Error ? reason.message : "Não foi possível atualizar seu nome agora. Tente novamente em instantes.");
    }
  }

  const initials = (profile?.display_name || email || "GV").split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase();

  return <Card className="settings-profile-card bg-background md:col-span-2" title="Perfil" titleId="settings-profile-title" icon={UserRound}
    caption="Seus dados de identificação"
    action={<Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild><Button variant="secondary" icon={Pencil} className="min-h-11 lg:min-h-10" disabled={busy}>Editar nome</Button></DialogTrigger>
      <DialogContent showClose={!submitting} aria-busy={submitting}
        onEscapeKeyDown={(event) => { if (submitting) event.preventDefault(); }}
        onPointerDownOutside={(event) => { if (submitting) event.preventDefault(); }}
        onInteractOutside={(event) => { if (submitting) event.preventDefault(); }}
        className="max-h-[min(92dvh,760px)] overflow-y-auto overscroll-contain">
        <DialogHeader>
          <DialogTitle>Editar nome</DialogTitle>
          <DialogDescription>Esse é o nome que aparece na saudação da Visão Geral.</DialogDescription>
        </DialogHeader>
        <label htmlFor={inputId} className="grid gap-1.5 text-[13px] font-medium text-foreground">Nome
          <input id={inputId} value={name} onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void submit(); } }}
            autoComplete="name" maxLength={MAX_DISPLAY_NAME_LENGTH} placeholder="Seu nome" disabled={submitting}
            aria-invalid={error ? true : undefined} aria-describedby={error ? errorId : undefined}
            className="min-h-11 text-base" />
        </label>
        <p className="m-0 text-[13px] text-muted-foreground">Deixe em branco para limpar o nome. Máximo de 80 caracteres.</p>
        {error && <p id={errorId} role="alert" className="m-0 rounded-control bg-negative-soft p-3 text-[13px] text-negative-on-soft">{error}</p>}
        <DialogFooter>
          <DialogClose asChild><Button variant="secondary" className="min-h-11 lg:min-h-10" disabled={submitting}>Cancelar</Button></DialogClose>
          <Button variant="primary" className="min-h-11 lg:min-h-10" disabled={!normalized.ok || !changed || submitting} onClick={() => void submit()}>{submitting ? "Salvando…" : "Salvar nome"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>}>
    <div className="account-profile-card flex min-w-0 items-center gap-3 rounded-card border border-border-soft bg-background p-4">
      <span className="account-avatar grid size-12 shrink-0 place-items-center rounded-full bg-primary-soft text-base font-bold text-primary-on-soft" aria-hidden="true">{initials}</span>
      <span className="grid min-w-0 gap-0.5"><strong className="truncate text-body font-semibold text-foreground">{profile?.display_name || "Minha conta"}</strong><small className="truncate text-caption text-muted-foreground">{email}</small></span>
    </div>
    <p className="m-0 text-[13px] text-muted-foreground">O nome aparece na saudação da Visão Geral. O e-mail é o login da conta e não pode ser alterado por aqui.</p>
  </Card>;
}
