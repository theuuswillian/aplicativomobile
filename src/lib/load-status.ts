// Classifica as falhas de carregamento da sessão entre dados essenciais e módulos opcionais.
// Módulos opcionais (perfil, preferências, Radar, notificações, WhatsApp, comprovantes) dependem de
// Edge Functions ou integrações; quando falham, a tela mostra um aviso discreto no próprio módulo
// em vez de um alerta global. Só dados essenciais geram o aviso com "Tentar novamente".

export type OptionalModule = "perfil" | "preferencias" | "radar" | "radar_historico" | "notificacoes" | "whatsapp" | "comprovantes";

export type CoreModule =
  | "contas" | "lancamentos" | "cartoes" | "pagamentos_fatura" | "parcelas_cartao" | "categorias"
  | "recorrencias" | "orcamentos" | "metas" | "investimentos" | "proventos";

export const CORE_MODULE_LABELS: Record<CoreModule, string> = {
  contas: "contas",
  lancamentos: "lançamentos",
  cartoes: "cartões",
  pagamentos_fatura: "pagamentos de fatura",
  parcelas_cartao: "parcelas de cartão",
  categorias: "categorias",
  recorrencias: "recorrências",
  orcamentos: "orçamentos",
  metas: "metas",
  investimentos: "investimentos",
  proventos: "proventos",
};

export const OPTIONAL_MODULE_LABELS: Record<OptionalModule, string> = {
  perfil: "perfil",
  preferencias: "preferências",
  radar: "Radar",
  radar_historico: "histórico do Radar",
  notificacoes: "notificações",
  whatsapp: "WhatsApp",
  comprovantes: "comprovantes",
};

function joinPt(items: readonly string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} e ${items[items.length - 1]}`;
}

/** Mensagem do aviso global; null quando nenhum dado essencial falhou. */
export function coreLoadMessage(failed: readonly CoreModule[]): string | null {
  const unique = [...new Set(failed)];
  if (!unique.length) return null;
  return `Não conseguimos carregar ${joinPt(unique.map((key) => CORE_MODULE_LABELS[key]))}. O restante continua disponível.`;
}

/** Texto discreto exibido dentro do módulo opcional que não respondeu. */
export function optionalModuleHint(module: OptionalModule): string {
  switch (module) {
    case "radar":
    case "radar_historico":
      return "O Radar está temporariamente indisponível. Seus alertas continuam salvos.";
    case "notificacoes":
      return "As notificações não responderam agora. Suas preferências continuam salvas.";
    case "whatsapp":
      return "O WhatsApp não respondeu agora. O vínculo existente continua salvo.";
    case "comprovantes":
      return "Os comprovantes não carregaram agora. Os arquivos continuam guardados.";
    case "perfil":
      return "Não foi possível carregar o perfil agora.";
    case "preferencias":
      return "Usando as preferências deste aparelho por enquanto.";
  }
}
