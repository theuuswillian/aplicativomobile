import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PlanningPanel, type PlanningPanelProps } from "../src/features/planning/PlanningPanel";

const baseProps: PlanningPanelProps = {
  hidden: false,
  busy: false,
  dataLoaded: true,
  currentDate: "2026-12-08",
  goals: [
    {
      id: "g1",
      name: "Reserva de emergência",
      target_amount: "10000.00",
      current_amount: "10000.00",
      monthly_contribution: "500.00",
      target_month: null,
      sort_order: 0,
    },
  ],
  goalContributions: [],
  goalName: "",
  setGoalName: () => {},
  goalTarget: "",
  setGoalTarget: () => {},
  goalMonthly: "",
  setGoalMonthly: () => {},
  goalTargetMonth: "",
  setGoalTargetMonth: () => {},
  goalContributionAmounts: {},
  setGoalContributionAmounts: () => {},
  sheet: () => ({ open: false, onOpenChange: () => {} }),
  onCreateGoal: () => {},
  onUpdateGoal: async () => true,
  onDeleteGoal: () => {},
  onMoveGoal: () => {},
  goalsSortAvailable: true,
  onContributeToGoal: () => {},
  investmentAssets: [],
  investmentOperations: [],
  incomeEvents: [],
  onOpenInvestments: () => {},
  signedIn: false,
  supabaseClient: null,
  sessionUserId: null,
  dataResetVersion: 0,
  accounts: [],
  onNotice: () => {},
  onLedgerChange: () => {},
};

const render = (props: Partial<PlanningPanelProps> = {}) =>
  renderToStaticMarkup(createElement(PlanningPanel, { ...baseProps, ...props }));

describe("PlanningPanel (repaginação All Black + Verde)", () => {
  it("mostra o título da tela visível e não embute mais o painel de Recebíveis", () => {
    const html = render();
    expect(html).toContain("Metas e planejamento");
    expect(html).not.toContain("sr-only");
    expect(html).not.toContain("receivables-panel");
  });

  it("celebra a meta batida com selo e animação no cartão", () => {
    const html = render();
    expect(html).toContain("Meta batida");
    expect(html).toContain("animate-celebrate");
    expect(html).toContain('data-reached="true"');
  });

  it("mostra o cartão-resumo de Recebíveis só quando a ação de abrir a aba é ligada", () => {
    expect(render()).not.toContain("Ver recebíveis");
    const html = render({ onOpenReceivables: () => {} });
    expect(html).toContain("Recebíveis");
    expect(html).toContain("Ver recebíveis");
  });

  it("ensina o próximo passo quando não há metas, com ação para criar a primeira", () => {
    const html = render({ goals: [] });
    expect(html).toContain("Nenhuma meta ainda");
    expect(html).toContain("Criar primeira meta");
  });
});
