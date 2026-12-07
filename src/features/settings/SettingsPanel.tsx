import type { FormEvent } from "react";
import { BarChart3, ChevronRight, Info, LayoutGrid, LogOut, Plug, Target } from "lucide-react";
import { Button, Card } from "../../components/ui";
import type { DashboardTab, GastosView } from "../../components/layout/navigation";
import type { Profile, Theme } from "../../types/app";
import { ProfileCard } from "./ProfileCard";
import { AppearanceCard } from "./AppearanceCard";
import { DataPrivacyCard } from "./DataPrivacyCard";
import { ResetDataSection } from "./ResetDataSection";

type Props = {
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
};

const SHORTCUTS = [
  { icon: Plug, tone: "bg-primary-soft text-primary", title: "Conexões", caption: "WhatsApp e notificações, quando configurados", tab: "gastos" as const, view: "conexoes" as const },
  { icon: Target, tone: "bg-secondary-soft text-secondary-text", title: "Metas e planejamento", caption: "Objetivos e valores a receber", tab: "planejamento" as const, view: undefined },
  { icon: BarChart3, tone: "bg-primary-soft text-primary", title: "Relatórios", caption: "Acompanhamento financeiro", tab: "relatorios" as const, view: undefined },
] as const;

/** Tela de Ajustes em grade por cartões: perfil, aparência, atalhos, dados e privacidade, zona de perigo e sobre. */
export function SettingsPanel({
  hidden, profile, email, busy, onSaveName,
  theme, effectiveTheme, onThemeChange, balancesHidden, onToggleBalancesHidden,
  onExport, onDeleteAccount, onReset, onSignOut, onNavigate,
  recoveryMode, newPassword, onNewPasswordChange, onUpdatePassword,
}: Props) {
  return <section className="panel privacy-panel grid min-w-0 content-start gap-4 rounded-card border border-border-soft bg-card shadow-surface p-4 lg:p-6" hidden={hidden} id="conta" aria-labelledby="privacy-title">
    <header className="grid gap-1"><span className="text-caption font-semibold tracking-wide text-primary uppercase">Privacidade e controle</span><h2 id="privacy-title" className="m-0 text-section font-semibold tracking-tight text-foreground">Seus dados e sua conta</h2><p className="m-0 text-[13px] text-muted-foreground">Perfil, aparência, exportação dos dados e exclusão da conta, organizados por assunto.</p></header>
    {recoveryMode && <form className="recovery-form grid gap-3 rounded-card border border-primary/40 bg-primary-soft/40 p-4" onSubmit={onUpdatePassword}><strong className="text-body font-semibold text-foreground">Defina sua nova senha</strong><label>Nova senha<input type="password" value={newPassword} onChange={(event) => onNewPasswordChange(event.target.value)} minLength={8} autoComplete="new-password" required /></label><Button variant="primary" type="submit" className="min-h-11 justify-self-start lg:min-h-10" disabled={busy}>Salvar nova senha</Button></form>}
    <div className="settings-grid grid min-w-0 gap-4 md:grid-cols-2">
      <ProfileCard profile={profile} email={email} busy={busy} onSaveName={onSaveName} />
      <AppearanceCard theme={theme} effectiveTheme={effectiveTheme} onThemeChange={onThemeChange} balancesHidden={balancesHidden} onToggleBalancesHidden={onToggleBalancesHidden} />
      <Card className="settings-shortcuts-card bg-background" title="Atalhos" titleId="settings-shortcuts-title" icon={LayoutGrid} caption="Outras áreas do app">
        <div className="grid overflow-hidden rounded-card border border-border-soft bg-background">
          {SHORTCUTS.map((shortcut) => {
            const Icon = shortcut.icon;
            return <button key={shortcut.title} type="button" className="flex min-h-16 w-full min-w-0 cursor-pointer items-center gap-3 border-0 border-t border-border bg-transparent px-4 py-3 text-left text-inherit transition-colors duration-150 first:border-t-0 hover:bg-accent" onClick={() => onNavigate(shortcut.tab, shortcut.view ? { view: shortcut.view } : undefined)}><span className={`account-menu-icon grid size-9 shrink-0 place-items-center rounded-control ${shortcut.tone}`} aria-hidden="true"><Icon size={18} strokeWidth={1.75} /></span><span className="grid min-w-0 flex-1 gap-0.5"><strong className="truncate text-body font-medium text-foreground">{shortcut.title}</strong><small className="truncate text-caption text-muted-foreground">{shortcut.caption}</small></span><ChevronRight size={18} strokeWidth={1.75} className="shrink-0 text-subtle" aria-hidden="true" /></button>;
          })}
        </div>
      </Card>
      <DataPrivacyCard busy={busy} onExport={onExport} onDeleteAccount={onDeleteAccount} />
      <ResetDataSection busy={busy} onExport={onExport} onReset={onReset} />
      <Card className="settings-about-card bg-background" title="Sobre o GranaViva" titleId="settings-about-title" icon={Info} caption="Sua vida financeira, em equilíbrio">
        <p className="m-0 text-[13px] text-muted-foreground">Aplicativo gratuito de gestão financeira pessoal, investimentos e automações.</p>
        <p className="m-0 text-[13px] text-muted-foreground">Seus dados ficam guardados de forma privada e só você tem acesso a eles. Você pode exportar uma cópia ou excluir sua conta quando quiser, na seção Dados e privacidade.</p>
      </Card>
    </div>
    <Button variant="danger" icon={LogOut} className="account-signout-button min-h-11 w-full lg:min-h-10" onClick={() => void onSignOut()} disabled={busy}>Sair da conta</Button>
    <nav className="section-jump -mx-4 flex gap-2 overflow-x-auto px-4 py-0.5 [scrollbar-width:none] lg:mx-0 lg:px-0 [&>a]:inline-flex [&>a]:min-h-9 [&>a]:shrink-0 [&>a]:items-center [&>a]:rounded-pill [&>a]:border [&>a]:border-border [&>a]:bg-card [&>a]:px-3.5 [&>a]:text-[13px] [&>a]:font-medium [&>a]:whitespace-nowrap [&>a]:text-muted-foreground [&>a]:no-underline [&>a]:transition-colors [&>a:hover]:border-ring [&>a:hover]:text-foreground" aria-label="Atalhos da área da conta"><a href="#conta-assistente">Assistente</a><a href="#conta-comprovante">Ler comprovante</a><a href="#conta-proximos-passos">Próximos recursos</a></nav>
  </section>;
}
