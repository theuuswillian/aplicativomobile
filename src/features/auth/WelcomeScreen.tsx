import { useState } from "react";
import type { FormEvent } from "react";
import { ChartNoAxesColumn, Eye, EyeOff, LineChart, LockKeyhole, ShieldCheck, Target } from "lucide-react";
import { getLegalDocument, type LegalDocumentId } from "./legal";
import { LegalPage } from "./LegalPages";
import { PasswordStrengthMeter } from "./PasswordStrengthMeter";

export type AuthMode = "entrar" | "criar" | "recuperar";

type WelcomeScreenProps = {
  supabaseConfigured: boolean;
  authReady: boolean;
  authMode: AuthMode;
  onAuthModeChange: (mode: AuthMode) => void;
  email: string;
  onEmailChange: (value: string) => void;
  password: string;
  onPasswordChange: (value: string) => void;
  displayName: string;
  onDisplayNameChange: (value: string) => void;
  showPassword: boolean;
  onToggleShowPassword: () => void;
  busy: boolean;
  notice: string;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onGoogleSignIn: () => void;
};

/** Marca do Google (traço único, herda a cor do botão). */
function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" width={18} height={18} aria-hidden="true" fill="currentColor">
      <path d="M12.48 10.92v3.28h7.84c-.24 1.84-.853 3.187-1.787 4.133-1.147 1.147-2.933 2.4-6.053 2.4-4.827 0-8.6-3.893-8.6-8.72s3.773-8.72 8.6-8.72c2.6 0 4.507 1.027 5.907 2.347l2.307-2.307C18.747 1.44 16.133 0 12.48 0 5.867 0 .307 5.387.307 12s5.56 12 12.173 12c3.573 0 6.267-1.173 8.373-3.36 2.16-2.16 2.84-5.213 2.84-7.667 0-.76-.053-1.467-.173-2.053H12.48z" />
    </svg>
  );
}

/** Tela pública: apresentação com prova do produto e formulário de entrar, criar conta ou recuperar senha. */
export function WelcomeScreen(props: WelcomeScreenProps) {
  const { authMode } = props;
  const [legalDoc, setLegalDoc] = useState<LegalDocumentId | null>(null);

  if (legalDoc) {
    return (
      <div className="public-layout">
        <header className="public-topbar">
          <a className="brand" href="/">
            <span className="brand-mark" aria-hidden="true"><ChartNoAxesColumn size={18} strokeWidth={2} /></span>
            <span>Grana<span className="brand-accent">Viva</span></span>
          </a>
        </header>
        <LegalPage document={getLegalDocument(legalDoc)} onBack={() => setLegalDoc(null)} />
      </div>
    );
  }

  return (
    <div className="public-layout">
      <header className="public-topbar">
        <a className="brand" href="/">
          <span className="brand-mark" aria-hidden="true"><ChartNoAxesColumn size={18} strokeWidth={2} /></span>
          <span>Grana<span className="brand-accent">Viva</span></span>
        </a>
      </header>
      <section className="welcome" aria-labelledby="welcome-title">
        <div className="welcome-copy">
          <span className="eyebrow"><span className="live-dot" aria-hidden="true" /> Controle financeiro pessoal</span>
          <h1 id="welcome-title">Sua vida financeira, <span>em equilíbrio.</span></h1>
          <p>Um espaço claro e seguro para acompanhar seu dinheiro, organizar decisões e construir seu futuro — gratuito para todos.</p>
          <figure className="app-preview">
            <figcaption>
              <span><strong>Visão geral</strong><small>Exemplo ilustrativo</small></span>
              <span className="badge">Dezembro</span>
            </figcaption>
            <p className="app-preview-balance"><small>Saldo total</small><strong className="numeric">R$ 12.480,00</strong></p>
            <div className="app-preview-flows">
              <p><small>Receitas</small><strong className="numeric is-positive">R$ 8.200,00</strong></p>
              <p><small>Despesas</small><strong className="numeric is-negative">R$ 5.930,00</strong></p>
            </div>
            <div className="app-preview-goal">
              <p><small>Meta · Viagem</small><strong className="numeric">68% de R$ 5.000,00</strong></p>
              <div className="progress-bar"><span style={{ width: "68%" }} /></div>
            </div>
          </figure>
          <p className="muted-copy">Valores de exemplo, só para mostrar o que o GranaViva faz. Depois de entrar, é o seu dinheiro que aparece aqui.</p>
          <ul className="welcome-points">
            <li><span className="welcome-point-icon" aria-hidden="true"><ShieldCheck size={18} strokeWidth={1.75} /></span><span><strong>Privacidade em primeiro lugar</strong><small>Seus dados são isolados por conta e protegidos no servidor.</small></span></li>
            <li><span className="welcome-point-icon" aria-hidden="true"><LineChart size={18} strokeWidth={1.75} /></span><span><strong>Tudo em um só lugar</strong><small>Contas, cartões, metas e investimentos com valores realizados.</small></span></li>
            <li><span className="welcome-point-icon" aria-hidden="true"><Target size={18} strokeWidth={1.75} /></span><span><strong>Metas e orçamentos no seu ritmo</strong><small>Acompanhe o quanto já foi usado no mês e o que falta para chegar lá.</small></span></li>
          </ul>
        </div>
        <section className="auth-card" aria-labelledby="auth-title">
          <span className="auth-card-icon" aria-hidden="true"><LockKeyhole size={20} strokeWidth={1.75} /></span>
          <h2 id="auth-title">{authMode === "entrar" ? "Bem-vindo de volta" : authMode === "criar" ? "Criar sua conta" : "Recuperar senha"}</h2>
          {authMode === "recuperar" && <p className="muted-copy">Informe o e-mail da sua conta. Enviaremos um link para você criar uma nova senha.</p>}
          {!props.supabaseConfigured ? (
            <p className="muted-copy">O ambiente ainda não está conectado ao Supabase. Configure VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY para habilitar o acesso.</p>
          ) : !props.authReady ? <p className="muted-copy">Verificando sua sessão…</p> : (
            <>
              {authMode !== "recuperar" && (
                <>
                  <button type="button" className="google-button" onClick={props.onGoogleSignIn} disabled={props.busy}>
                    <GoogleMark /> Continuar com o Google
                  </button>
                  <p className="auth-divider" aria-hidden="true"><span>ou continue com e-mail</span></p>
                </>
              )}
              <form className="stack-form" onSubmit={props.onSubmit}>
                {authMode === "criar" && <label>Nome de exibição<input value={props.displayName} onChange={(event) => props.onDisplayNameChange(event.target.value)} maxLength={80} autoComplete="name" placeholder="Como quer ser chamada(o)?" required /></label>}
                <label>E-mail<input type="email" value={props.email} onChange={(event) => props.onEmailChange(event.target.value)} autoComplete="email" inputMode="email" placeholder="voce@email.com" required /></label>
                {authMode !== "recuperar" && <label>Senha<span className="password-field"><input type={props.showPassword ? "text" : "password"} value={props.password} onChange={(event) => props.onPasswordChange(event.target.value)} minLength={8} autoComplete={authMode === "entrar" ? "current-password" : "new-password"} placeholder={authMode === "criar" ? "Mínimo de 8 caracteres" : "Sua senha"} required /><button type="button" className="password-toggle" aria-label={props.showPassword ? "Ocultar senha" : "Mostrar senha"} aria-pressed={props.showPassword} onClick={props.onToggleShowPassword}>{props.showPassword ? <EyeOff size={18} strokeWidth={1.75} /> : <Eye size={18} strokeWidth={1.75} />}</button></span></label>}
                {authMode === "criar" && <PasswordStrengthMeter password={props.password} />}
                {authMode === "entrar" && <button className="text-button forgot-link" type="button" onClick={() => props.onAuthModeChange("recuperar")}>Esqueci minha senha</button>}
                <button className="primary-button" type="submit" disabled={props.busy}>{props.busy ? "Aguarde…" : authMode === "entrar" ? "Entrar" : authMode === "criar" ? "Criar conta" : "Enviar link de recuperação"}</button>
              </form>
            </>
          )}
          {props.notice && <p className="notice" role="status">{props.notice}</p>}
          <button className="text-button auth-switch" type="button" onClick={() => props.onAuthModeChange(authMode === "entrar" ? "criar" : "entrar")}>
            {authMode === "entrar" ? <>Ainda não tem conta? <strong>Criar agora</strong></> : <>Já tem uma conta? <strong>Entrar</strong></>}
          </button>
          <p className="auth-legal">
            Ao continuar, você concorda com os{" "}
            <button type="button" onClick={() => setLegalDoc("termos")}>Termos de uso</button>
            {" "}e a{" "}
            <button type="button" onClick={() => setLegalDoc("privacidade")}>Política de privacidade</button>
            {" "}do GranaViva.
          </p>
        </section>
      </section>
    </div>
  );
}
