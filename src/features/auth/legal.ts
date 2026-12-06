/** Textos dos documentos legais exibidos dentro do próprio app (sem site externo). */

export type LegalSection = {
  heading: string;
  paragraphs: string[];
};

export type LegalDocumentId = "termos" | "privacidade";

export type LegalDocument = {
  id: LegalDocumentId;
  title: string;
  updatedAt: string;
  intro: string;
  sections: LegalSection[];
};

export const LEGAL_DOCUMENTS: Record<LegalDocumentId, LegalDocument> = {
  termos: {
    id: "termos",
    title: "Termos de uso",
    updatedAt: "Última atualização: dezembro de 2026.",
    intro:
      "O GranaViva é um aplicativo gratuito de gestão financeira pessoal. Ao criar uma conta e usar o aplicativo, você concorda com estes termos.",
    sections: [
      {
        heading: "O serviço",
        paragraphs: [
          "O GranaViva ajuda você a acompanhar contas, cartões, orçamentos, metas, recebíveis e investimentos em um só lugar. O aplicativo é gratuito e pode ganhar recursos novos ao longo do tempo.",
          "Os valores e exemplos exibidos antes do login são apenas ilustrativos e não representam dados reais de nenhuma pessoa.",
        ],
      },
      {
        heading: "Sua conta",
        paragraphs: [
          "Você é responsável por manter o acesso à sua conta, incluindo a senha e o e-mail cadastrado. Use uma senha forte e não a compartilhe com ninguém.",
          "Cadastre-se apenas com seus próprios dados e mantenha-os atualizados para que a recuperação de acesso funcione quando você precisar.",
        ],
      },
      {
        heading: "Seus dados",
        paragraphs: [
          "Os lançamentos, saldos e demais informações financeiras que você registra pertencem a você. Eles ficam isolados por conta e só são visíveis para quem entra com as suas credenciais.",
          "Você pode exportar seus dados e pedir a exclusão da conta a qualquer momento nas configurações do aplicativo.",
        ],
      },
      {
        heading: "Uso aceitável",
        paragraphs: [
          "Use o GranaViva somente para organizar as suas próprias finanças. Não tente acessar contas de outras pessoas, burlar limites do serviço ou usar o aplicativo para qualquer atividade ilícita.",
        ],
      },
      {
        heading: "Disponibilidade e mudanças",
        paragraphs: [
          "O serviço pode passar por manutenções e atualizações. Quando estes termos mudarem de forma relevante, avisaremos dentro do próprio aplicativo antes da mudança valer.",
        ],
      },
    ],
  },
  privacidade: {
    id: "privacidade",
    title: "Política de privacidade",
    updatedAt: "Última atualização: dezembro de 2026.",
    intro:
      "Esta política explica quais dados o GranaViva coleta, para que eles servem e quais são os seus direitos, conforme a Lei Geral de Proteção de Dados (LGPD — Lei nº 13.709/2018).",
    sections: [
      {
        heading: "Dados que coletamos",
        paragraphs: [
          "Dados da conta: nome de exibição, e-mail e senha (armazenada de forma protegida pelo provedor de autenticação).",
          "Dados financeiros que você registra: contas, cartões, lançamentos, orçamentos, metas, recebíveis e investimentos.",
          "Dados de uso do aplicativo: preferências como tema claro ou escuro e, se você ativar, inscrições para notificações.",
        ],
      },
      {
        heading: "Como usamos seus dados",
        paragraphs: [
          "Usamos seus dados somente para prestar o serviço: autenticar o seu acesso, mostrar as suas informações financeiras e executar as funções que você pedir, como exportar dados ou enviar lembretes que você ativou.",
          "Não vendemos seus dados e não os usamos para mostrar anúncios de terceiros.",
        ],
      },
      {
        heading: "Compartilhamento",
        paragraphs: [
          "Seus dados ficam no provedor de infraestrutura do aplicativo e só são acessados por você, com as suas credenciais. Não compartilhamos seus dados financeiros com terceiros, exceto quando a lei exigir.",
        ],
      },
      {
        heading: "Segurança",
        paragraphs: [
          "O acesso é protegido por autenticação e os dados de cada conta são isolados dos demais. Mesmo assim, nenhum sistema é imune a falhas: proteja sua senha e avise-nos se notar qualquer acesso estranho à sua conta.",
        ],
      },
      {
        heading: "Seus direitos (LGPD)",
        paragraphs: [
          "Você pode confirmar se tratamos seus dados, acessá-los, corrigi-los, pedir a portabilidade e pedir a eliminação deles. A exportação e a exclusão da conta estão disponíveis nas configurações do aplicativo.",
          "Para exercer qualquer outro direito ou tirar dúvidas sobre privacidade, use os canais de contato informados no aplicativo.",
        ],
      },
      {
        heading: "Retenção e exclusão",
        paragraphs: [
          "Mantemos seus dados enquanto a sua conta estiver ativa. Ao excluir a conta, seus dados pessoais e financeiros são apagados, conforme descrito na confirmação de exclusão dentro do aplicativo.",
        ],
      },
    ],
  },
};

export function getLegalDocument(id: LegalDocumentId): LegalDocument {
  return LEGAL_DOCUMENTS[id];
}
