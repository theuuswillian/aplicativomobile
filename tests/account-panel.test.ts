import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AccountPanel, type AccountPanelProps } from "../src/features/settings/AccountPanel";

const baseProps: AccountPanelProps = {
  hidden: false,
  profile: null,
  email: "teste@exemplo.com",
  busy: false,
  onSaveName: async () => {},
  theme: "dark",
  effectiveTheme: "dark",
  onThemeChange: () => {},
  balancesHidden: false,
  onToggleBalancesHidden: () => {},
  onExport: () => {},
  onDeleteAccount: async () => {},
  onReset: async () => {},
  onSignOut: () => {},
  onNavigate: () => {},
  recoveryMode: false,
  newPassword: "",
  onNewPasswordChange: () => {},
  onUpdatePassword: () => {},
  assistantQuestion: "",
  setAssistantQuestion: () => {},
  assistantConsent: false,
  setAssistantConsent: () => {},
  assistantAnswer: "",
  onAskAssistant: () => {},
  receiptFile: null,
  setReceiptFile: () => {},
  receiptConsent: false,
  setReceiptConsent: () => {},
  receiptDraft: null,
  setReceiptDraft: () => {},
  onPatchReceiptDraft: () => {},
  receiptAccountId: "",
  setReceiptAccountId: () => {},
  onReadReceipt: () => {},
  onConfirmReceiptDraft: () => {},
  accounts: [],
  categoryPickerProps: {
    categories: [],
    onCreate: async () => null,
    onRename: async () => true,
    onDelete: async () => null,
  },
};

const render = (props: Partial<AccountPanelProps> = {}) =>
  renderToStaticMarkup(createElement(AccountPanel, { ...baseProps, ...props }));

describe("AccountPanel", () => {
  it("renderiza ajustes, assistente, comprovante e próximos passos na mesma ordem", () => {
    const html = render();
    const ids = ["conta", "conta-assistente", "conta-comprovante", "conta-proximos-passos"];
    const positions = ids.map((id) => html.indexOf(`id="${id}"`));
    expect(positions.every((position) => position >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    expect(html).toContain("Seus dados e sua conta");
    expect(html).toContain("Assistente financeiro");
    expect(html).toContain("Ler comprovante");
    expect(html).toContain("Seu financeiro em expansão");
  });

  it("esconde as quatro seções quando hidden", () => {
    const html = render({ hidden: true });
    expect(html).toMatch(/hidden="" id="conta"/);
    expect(html).toMatch(/id="conta-assistente" hidden=""/);
    expect(html).toMatch(/id="conta-comprovante" hidden=""/);
    expect(html).toMatch(/id="conta-proximos-passos" hidden=""/);
  });

  it("renderiza a resposta do assistente e a prévia do comprovante quando há dados", () => {
    const html = render({
      assistantAnswer: "Revise os gastos com delivery.",
      receiptDraft: {
        sufficient: true,
        kind: "expense",
        amount: "25,90",
        date: "2026-12-07",
        description: "Mercado",
        category: null,
        payment_method: null,
        installment_count: null,
        card_last_four: null,
        confidence: 0.9,
        warnings: [],
      },
      receiptAccountId: "c1",
      accounts: [{ id: "c1", name: "Conta principal", account_type: "cash", opening_balance: "0", opening_balance_date: "2026-12-01", is_primary: true }],
    });
    expect(html).toContain("Revise os gastos com delivery.");
    expect(html).toContain("Revise os dados extraídos");
    expect(html).toContain("Confirmar e criar lançamento");
    expect(html).toContain("Conta principal");
  });
});
