// Mensagens de erro exibidas ao usuário.
// Mensagens de infra (Supabase/PostgREST/banco/rede) nunca chegam cruas à tela:
// elas podem expor tabela, coluna, regra de RLS ou detalhe interno. Só mensagens
// da própria aplicação (já escritas para o usuário) passam adiante.

const GENERIC_MESSAGE = "Não foi possível concluir a operação. Tente novamente.";
const NETWORK_MESSAGE = "Sem conexão com o servidor. Verifique sua internet e tente novamente.";

/** Trechos que identificam erro de infra em vez de mensagem da aplicação. */
const INFRASTRUCTURE_PATTERNS = [
  /pgrst/i,
  /postgrest/i,
  /supabase/i,
  /row-level security/i,
  /permission denied/i,
  /violates .*constraint/i,
  /duplicate key/i,
  /foreign key/i,
  /relation .* does not exist/i,
  /column .* does not exist/i,
  /jwt/i,
  /token .*expired/i,
  /failed to fetch/i,
  /networkerror/i,
  /network request failed/i,
  /\b50[0-9]\b/,
  /\b42[0-9]{3}\b/,
  /\b235\d\d\b/,
  /<[^>]+>/,
];

function rawMessage(error: unknown): string | null {
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object" && "message" in error &&
      typeof (error as { message?: unknown }).message === "string") {
    return (error as { message: string }).message;
  }
  return null;
}

export function errorMessage(error: unknown): string {
  const raw = rawMessage(error);
  if (!raw) return GENERIC_MESSAGE;
  const message = raw.trim();
  if (!message) return GENERIC_MESSAGE;
  if (/failed to fetch|networkerror|network request failed/i.test(message)) return NETWORK_MESSAGE;
  if (message.length > 200 || INFRASTRUCTURE_PATTERNS.some((pattern) => pattern.test(message))) {
    return GENERIC_MESSAGE;
  }
  return message;
}

/** Traduz as mensagens mais comuns do Supabase Auth para português. */
export function authErrorMessage(error: unknown): string {
  const raw = rawMessage(error) ?? "";
  const normalized = raw.toLowerCase();
  if (normalized.includes("invalid login credentials")) return "E-mail ou senha incorretos. Confira os dados ou use “Esqueci minha senha”.”;
  if (normalized.includes("email not confirmed")) return "Seu e-mail ainda não foi confirmado. Abra o link enviado para sua caixa de entrada.";
  if (normalized.includes("user already registered")) return "Já existe uma conta com este e-mail. Entre ou recupere sua senha.";
  if (normalized.includes("password should be at least")) return "A senha precisa ter pelo menos 8 caracteres.";
  if (normalized.includes("rate limit") || normalized.includes("too many")) return "Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente novamente.";
  if (normalized.includes("failed to fetch") || normalized.includes("network")) return NETWORK_MESSAGE;
  return errorMessage(error);
}
