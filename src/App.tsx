import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { BarChart3, Bell, BellRing, CalendarClock, ChevronRight, Coins, History, CreditCard, Download, Landmark, LogOut, MessageCircle, Palette, Pause, Pencil, PiggyBank, Play, Plug, Plus, Radar, Repeat, ShieldCheck, Target, Trash2, TrendingUp, Upload, X } from "lucide-react";
import { supabase } from "./lib/supabase";
import { formatDateBR, isIsoDate, isIsoMonth, todayInBrazil } from "./lib/date";
import { decimalToBrlInput, decimalToCents, formatBrlInput, parseBrlAmount, receiptAmountToBrlInput, toCents } from "./lib/money";
import { normalizeInvestmentQuantity } from "./lib/investment-input";
import { errorMessage, authErrorMessage } from "./lib/errors";
import { coreLoadMessage, optionalModuleHint, type CoreModule, type OptionalModule } from "./lib/load-status";
import { formatCents } from "./lib/format";
import { absCents, flowCents } from "./lib/money-parts";
import { BANK_CATALOG, findBank, findBankByCode, findBankByName } from "./data/bank-catalog";
import { planDefaultCategorySync, suggestCategoryIcon, type CategoryKind } from "./data/default-categories";
import { isKnownCategoryIcon } from "./components/categories/category-icons";
import { CategoryCombobox, type ComboCategory } from "./components/categories/CategoryCombobox";
import { TransactionGlyph } from "./components/transactions/TransactionGlyph";
import { detectMerchant } from "./data/merchant-catalog";
import { clearFinancialRecordsForUser } from "./lib/secure-storage";
import { readFinancialSnapshot, saveFinancialSnapshot, type FinancialSnapshotData } from "./lib/financial-cache";
import { generateOccurrences } from "./domain/recurrence";
import { calculateInvestmentSummary, normalizeManualReferencePrice, type InvestmentOperation } from "./domain/investments";
import { parseCsvStatement, parseOfxStatement, planImportBatch } from "./domain/imports";
import { calculateAccountBalance, calculateCardCommittedLimitCents, calculateInvoice, invoiceDueDate, type InvoicePayment, type LedgerEntry } from "./domain/finance";
import type { AccountBalanceRpcRow, AccountRow, BudgetRow, BudgetSpendRow, CardInvoiceInstallmentRow, CardInvoicePaymentRow, CardRow, CategoryRow, FinancialSummary, GoalContributionRow, GoalRow, ImportPreviewRow, IncomeEventRow, InvestmentAssetRow, InvestmentOperationRow, Profile, PushSubscriptionRow, RadarAlert, RadarFireRow, ReceiptDraft, ReceiptFileRow, RecurrenceRow, Theme, TransactionRow, WhatsappLinkState } from "./types/app";
import { PlanningPanel } from "./features/planning/PlanningPanel";
import { budgetDaysLeft, sortBudgetCards, summarizeBudgets } from "./features/budgets/budget-cards";
import { WhatsappCodeCountdown } from "./features/connections/WhatsappCodeCountdown";
import { ResetDataSection } from "./features/settings/ResetDataSection";
import { requestDataReset, resetNotice } from "./features/settings/reset-data";
import { IncomeGoalsPanel } from "./features/income-goals/IncomeGoalsPanel";
import { DashboardOverview } from "./features/dashboard/DashboardOverview";
import { WelcomeScreen } from "./features/auth/WelcomeScreen";
import { ReportsPanel } from "./features/reports/ReportsPanel";
import { FixedIncomeHub } from "./features/investments/FixedIncomeHub";
import { PortfolioAllocation } from "./features/investments/PortfolioAllocation";
import { InvestmentForm, type InvestmentSubmit } from "./features/investments/InvestmentForm";
import { InvestmentAssetActions } from "./features/investments/InvestmentAssetActions";
import { InvestmentClassCards } from "./features/investments/InvestmentClassCards";
import { alertPriceStatus } from "./features/investments/portfolio-cards";
import { KIND_BY_ID, draftFromAsset, effectiveKind, isAssetClassCheckViolation, type InvestmentKind } from "./domain/investment-types";
import { QuickEntryModal } from "./features/transactions/QuickEntryModal";
import { TransactionsList, TransactionsSummary } from "./features/transactions/TransactionsScreen";
import { AccountCard, CreditCardTile } from "./features/accounts/FinanceCards";
import { Sidebar } from "./components/layout/Sidebar";
import { MobileHeader } from "./components/layout/MobileHeader";
import { screenDescription, screenTitle, type DashboardTab, type GastosView, type NavDestination } from "./components/layout/navigation";
import { ActionsMenu, Badge, Button, DatePicker, Disclosure, FormActions, FormGrid, FormSheet, FormSubmit, RowItem, RowList, EmptyState, FileField, GoalProgress, InfoTip, ListSkeleton, Modal, Money, SectionHeader, Skeleton, Toaster, TooltipProvider, toast, toastWithUndo } from "./components/ui";
import { CategoryIcon } from "./components/categories/CategoryIcon";

const TRANSACTION_PAGE_SIZE = 30;
const THEME_STORAGE_KEY = "granaviva:theme:v1";

function getInitialTheme(): Theme {
  try { return window.localStorage.getItem(THEME_STORAGE_KEY) === "light" ? "light" : "dark"; }
  catch { return "dark"; }
}

/** "1 conta ativa" / "3 contas ativas". */
function plural(count: number, singular: string, pluralForm: string): string {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

function normalizeBrlAmount(value: string, allowZero = false, allowNegative = false): string | null {
  return parseBrlAmount(value, { allowZero, allowNegative });
}

/**
 * Normaliza o agregado de gasto por categoria devolvido pelo RPC
 * get_budget_spend. O PostgREST devolve `numeric` como número ou string, e
 * uma resposta inesperada (ex.: objeto de erro) vira lista vazia em vez de
 * quebrar a soma por categoria.
 */
function normalizeBudgetSpend(data: unknown): BudgetSpendRow[] {
  if (!Array.isArray(data)) return [];
  return data.map((row) => ({
    category_id: typeof row?.category_id === "string" ? row.category_id : null,
    settled_amount: String(row?.settled_amount ?? 0),
  }));
}

export default function App() {
  const [theme, setTheme] = useState<Theme>(getInitialTheme);
  const [drawerOpen,setDrawerOpen]=useState(false);
  const [editingAccountId,setEditingAccountId]=useState<string|null>(null);
  const [editingCardId,setEditingCardId]=useState<string|null>(null);
  const [activeTab, setActiveTab] = useState<DashboardTab>("inicio");
  const [gastosView, setGastosView] = useState<GastosView>("lancamentos");
  const [transactionLimit, setTransactionLimit] = useState(TRANSACTION_PAGE_SIZE);
  const [expandedTransactionId, setExpandedTransactionId] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [newPassword, setNewPassword] = useState("");
const [quickEntryOpen, setQuickEntryOpen] = useState(false);
  const [quickEntryStep, setQuickEntryStep] = useState<"choose" | "form">("choose");
  const [balancesHidden, setBalancesHidden] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(!supabase);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [authMode, setAuthMode] = useState<"entrar" | "criar" | "recuperar">("entrar");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [alerts, setAlerts] = useState<RadarAlert[]>([]);
  const [radarFires, setRadarFires] = useState<RadarFireRow[]>([]);
  const [symbol, setSymbol] = useState("");
  const [assetClass, setAssetClass] = useState<RadarAlert["asset_class"]>("stock");
  const [condition, setCondition] = useState<RadarAlert["condition_type"]>("above");
  const [threshold, setThreshold] = useState("");
  const [accounts, setAccounts] = useState<AccountRow[]>([]);
  const [cards, setCards] = useState<CardRow[]>([]);
  const [invoicePayments, setInvoicePayments] = useState<CardInvoicePaymentRow[]>([]);
  const [cardInstallments, setCardInstallments] = useState<CardInvoiceInstallmentRow[]>([]);
  const [financialSummary, setFinancialSummary] = useState<FinancialSummary | null>(null);
  const [ledgerAccountBalances, setLedgerAccountBalances] = useState<Record<string, number> | null>(null);
  const [ledgerRefreshVersion, setLedgerRefreshVersion] = useState(0);
  const requestLedgerRefresh = useCallback(() => setLedgerRefreshVersion((version) => version + 1), []);
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [recurrences, setRecurrences] = useState<RecurrenceRow[]>([]);
  const [budgets, setBudgets] = useState<BudgetRow[]>([]);
  const [goals, setGoals] = useState<GoalRow[]>([]);
  const [goalContributions, setGoalContributions] = useState<GoalContributionRow[]>([]);
  const [investmentAssets, setInvestmentAssets] = useState<InvestmentAssetRow[]>([]);
  const [investmentOperations, setInvestmentOperations] = useState<InvestmentOperationRow[]>([]);
  const [incomeEvents, setIncomeEvents] = useState<IncomeEventRow[]>([]);
  const [incomeSettlementReady, setIncomeSettlementReady] = useState(false);
  const [pushSubscriptions, setPushSubscriptions] = useState<PushSubscriptionRow[]>([]);
  const [whatsappLink, setWhatsappLink] = useState<WhatsappLinkState | null>(null);
  const [whatsappLinkCode, setWhatsappLinkCode] = useState("");
  const [whatsappLinkCodeExpiresAt, setWhatsappLinkCodeExpiresAt] = useState("");
  const [whatsappProviderReady, setWhatsappProviderReady] = useState(false);
  const [whatsappSummaryEnabled, setWhatsappSummaryEnabled] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deleteAccountPassword, setDeleteAccountPassword] = useState("");
  const [incomeAssetId, setIncomeAssetId] = useState("");
  const [incomeEventType, setIncomeEventType] = useState<IncomeEventRow["event_type"]>("dividend");
  const [incomeAmount, setIncomeAmount] = useState("");
  const [incomeReferenceDate, setIncomeReferenceDate] = useState(todayInBrazil);
  const [incomePaymentDate, setIncomePaymentDate] = useState("");
  const [incomeStatus, setIncomeStatus] = useState<IncomeEventRow["status"]>("announced");
  const [incomeDestinationAccountId, setIncomeDestinationAccountId] = useState("");
  const [manualPriceInputs, setManualPriceInputs] = useState<Record<string, string>>({});
  const [investmentAssetId, setInvestmentAssetId] = useState("");
  const [investmentOperationType, setInvestmentOperationType] = useState<"opening" | "buy" | "sell">("buy");
  const [investmentQuantity, setInvestmentQuantity] = useState("");
  const [investmentUnitPrice, setInvestmentUnitPrice] = useState("");
  const [investmentFees, setInvestmentFees] = useState("0,00");
  const [investmentDate, setInvestmentDate] = useState(todayInBrazil);
  const [investmentDialog, setInvestmentDialog] = useState<{ mode: "create"; kind: InvestmentKind | null } | { mode: "edit"; asset: InvestmentAssetRow } | null>(null);
  const [confirmDeleteAssetId, setConfirmDeleteAssetId] = useState<string | null>(null);
  /** null = ainda não sabemos se o banco aceita as classes fund/pension/other. */
  const [goalName, setGoalName] = useState("");
  const [goalTarget, setGoalTarget] = useState("");
  const [goalMonthly, setGoalMonthly] = useState("0,00");
  const [goalTargetMonth, setGoalTargetMonth] = useState("");
  const [goalContributionAmounts, setGoalContributionAmounts] = useState<Record<string, string>>({});
  const [importFormat, setImportFormat] = useState<"CSV" | "OFX">("CSV");
  const [importDestinationType, setImportDestinationType] = useState<"account" | "card">("account");
  const [importDestinationId, setImportDestinationId] = useState("");
  const [importFileName, setImportFileName] = useState("");
  const [importPreview, setImportPreview] = useState<ImportPreviewRow[]>([]);
  const [budgetSpend, setBudgetSpend] = useState<BudgetSpendRow[]>([]);
  const [transactions, setTransactions] = useState<TransactionRow[]>([]);
  const [cardName, setCardName] = useState("");
  const [cardInstitution, setCardInstitution] = useState("");
  const [cardLastFour, setCardLastFour] = useState("");
  const [cardLimit, setCardLimit] = useState("0,00");
  const [cardClosingDay, setCardClosingDay] = useState("10");
  const [cardDueDay, setCardDueDay] = useState("17");
  const [budgetCategoryId, setBudgetCategoryId] = useState("");
  const [budgetLimit, setBudgetLimit] = useState("");
  const [txCategoryId, setTxCategoryId] = useState("");
  const [txCardId, setTxCardId] = useState("");
  const [txInstallmentCount, setTxInstallmentCount] = useState("1");
  const [recurrenceName, setRecurrenceName] = useState("");
  const [recurrenceKind, setRecurrenceKind] = useState<"income" | "expense">("expense");
  const [recurrenceAmount, setRecurrenceAmount] = useState("");
  const [recurrenceFrequency, setRecurrenceFrequency] = useState<RecurrenceRow["frequency"]>("monthly");
  const [recurrenceInterval, setRecurrenceInterval] = useState("1");
  const [recurrenceWeekday, setRecurrenceWeekday] = useState("1");
  const [recurrenceMonthDay, setRecurrenceMonthDay] = useState("1");
  const [recurrenceMonth, setRecurrenceMonth] = useState("1");
  const [recurrenceStart, setRecurrenceStart] = useState(todayInBrazil);
  const [recurrenceEnd, setRecurrenceEnd] = useState("");
  const [recurrenceCategoryId, setRecurrenceCategoryId] = useState("");
  const [recurrenceAccountId, setRecurrenceAccountId] = useState("");
  const [recurrenceCardId, setRecurrenceCardId] = useState("");
  const currentBudgetDate = todayInBrazil();
  const [currentBudgetYear, currentBudgetMonth] = currentBudgetDate.split("-").map(Number);
  /** Mês em vista na tela de Lançamentos ("AAAA-MM") ou null para todos os meses; o resumo acompanha a lista. */
  const [transactionsMonth, setTransactionsMonth] = useState<string | null>(currentBudgetDate.slice(0, 7));
  const currentBudgetMonthStart = `${currentBudgetYear}-${String(currentBudgetMonth).padStart(2, "0")}-01`;
  const nextBudgetMonthStart = new Date(Date.UTC(currentBudgetYear, currentBudgetMonth, 1)).toISOString().slice(0, 10);
  const [accountName, setAccountName] = useState("");
  /** Formulário de cadastro aberto na folha (um por vez): "account", "card", "goal", "contribution:<id>"… */
  const [formSheet, setFormSheet] = useState<string | null>(null);
  const sheet = (id: string) => ({ open: formSheet === id, onOpenChange: (open: boolean) => setFormSheet(open ? id : null) });
  const activeUserIdRef = useRef<string | null>(null);
  const [accountInstitutionKey, setAccountInstitutionKey] = useState("");
  const [accountType, setAccountType] = useState("checking");
  const [openingBalance, setOpeningBalance] = useState("0,00");
  const [txDescription, setTxDescription] = useState("");
  const [txAmount, setTxAmount] = useState("");
  const [txKind, setTxKind] = useState<"income" | "expense" | "transfer">("expense");
  const [txPaymentMethod, setTxPaymentMethod] = useState<"pix" | "debit" | "cash" | "credit">("pix");
  const [txTransferFromId, setTxTransferFromId] = useState("");
  const [txTransferToId, setTxTransferToId] = useState("");
  const [txStatus, setTxStatus] = useState<"paid" | "planned">("paid");
  const [txDate, setTxDate] = useState(todayInBrazil);
  const [txAccountId, setTxAccountId] = useState("");
  const [invoicePaymentCardId, setInvoicePaymentCardId] = useState("");
  const [invoicePaymentOpenCardId, setInvoicePaymentOpenCardId] = useState<string | null>(null);
  const [cardBrand, setCardBrand] = useState("Visa");
  const [invoicePaymentAccountId, setInvoicePaymentAccountId] = useState("");
  const [invoiceClosingDate, setInvoiceClosingDate] = useState(todayInBrazil);
  const [invoicePaymentAmount, setInvoicePaymentAmount] = useState("");
  const [invoicePaymentDate, setInvoicePaymentDate] = useState(todayInBrazil);
  const [editingTransactionId, setEditingTransactionId] = useState<string | null>(null);
  const [editDescription, setEditDescription] = useState("");
  const [editAmount, setEditAmount] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editStatus, setEditStatus] = useState<"paid" | "planned">("paid");
  const [assistantQuestion, setAssistantQuestion] = useState("");
  const [assistantConsent, setAssistantConsent] = useState(false);
  const [assistantAnswer, setAssistantAnswer] = useState("");
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptFiles, setReceiptFiles] = useState<ReceiptFileRow[]>([]);
  const [receiptConsent, setReceiptConsent] = useState(false);
  const [receiptDraft, setReceiptDraft] = useState<ReceiptDraft | null>(null);
  const [receiptAccountId, setReceiptAccountId] = useState("");
  const [dataLoaded, setDataLoaded] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  /** Muda depois de "Apagar todos os dados" para remontar os painéis que carregam os próprios dados. */
  const [dataResetVersion, setDataResetVersion] = useState(0);
  const [coreLoadError, setCoreLoadError] = useState<string | null>(null);
  const [unavailableModules, setUnavailableModules] = useState<readonly OptionalModule[]>([]);
  const retryLoad = () => { setCoreLoadError(null); setReloadToken((value) => value + 1); };
  const moduleUnavailable = (...modules: OptionalModule[]) => modules.some((module) => unavailableModules.includes(module));

  useEffect(() => {
    if (!notice || !session) return;
    const timer = window.setTimeout(() => setNotice(""), 7000);
    return () => window.clearTimeout(timer);
  }, [notice, session]);

  useEffect(() => {
    try { window.localStorage.setItem(THEME_STORAGE_KEY, theme); } catch { /* sessão continua funcional */ }
  }, [theme]);

  /**
   * Limpa da tela todos os dados financeiros, seleções e rascunhos de formulário. Usado ao sair da conta,
   * ao trocar de usuário e depois de "Apagar todos os dados" (perfil, preferências e vínculos ficam).
   */
  const clearFinancialState = useCallback(() => {
    setAlerts([]); setRadarFires([]); setAccounts([]); setCards([]); setInvoicePayments([]); setCardInstallments([]); setFinancialSummary(null); setLedgerAccountBalances(null);
    setCategories([]); setRecurrences([]); setBudgets([]); setGoals([]); setGoalContributions([]); setInvestmentAssets([]); setInvestmentOperations([]); setManualPriceInputs({}); setIncomeEvents([]); setIncomeSettlementReady(false);
    setIncomeAssetId(""); setIncomeAmount(""); setIncomeReferenceDate(todayInBrazil()); setIncomePaymentDate(""); setIncomeDestinationAccountId("");
    setInvestmentAssetId(""); setInvestmentQuantity(""); setInvestmentUnitPrice(""); setInvestmentFees("0,00"); setInvestmentDate(todayInBrazil()); setInvestmentDialog(null); setConfirmDeleteAssetId(null);
    setAccountInstitutionKey(""); setGoalName(""); setGoalTarget(""); setGoalMonthly("0,00"); setGoalTargetMonth(""); setGoalContributionAmounts({});
    setImportFormat("CSV"); setImportDestinationType("account"); setImportDestinationId(""); setImportFileName(""); setImportPreview([]);
    setBudgetSpend([]); setTransactions([]); setTxCategoryId(""); setBudgetCategoryId(""); setBudgetLimit("");
    setRecurrenceCategoryId(""); setRecurrenceAccountId(""); setRecurrenceCardId(""); setRecurrenceName(""); setRecurrenceAmount(""); setRecurrenceEnd(""); setRecurrenceStart(todayInBrazil());
    setTxAccountId(""); setTxCardId(""); setTxInstallmentCount("1"); setReceiptAccountId(""); setEditingTransactionId(null); setExpandedTransactionId(null);
    setInvoicePaymentCardId(""); setInvoicePaymentAccountId(""); setInvoicePaymentOpenCardId(null); setEditingAccountId(null); setEditingCardId(null); setFormSheet(null);
    setReceiptDraft(null); setReceiptFile(null); setReceiptFiles([]); setReceiptConsent(false);
  }, []);

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (active) { activeUserIdRef.current = data.session?.user.id ?? null; setSession(data.session); setAuthReady(true); }
    }).catch(() => { if (active) setAuthReady(true); });
    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      const nextUserId = nextSession?.user.id ?? null;
      const previousUserId = activeUserIdRef.current;
      const userChanged = previousUserId !== nextUserId;
      activeUserIdRef.current = nextUserId;
      if (userChanged && previousUserId && previousUserId !== nextUserId) {
        void clearFinancialRecordsForUser(previousUserId).catch(() => undefined);
      }
      setSession(nextSession);
      setNotice("");
      if (event === "PASSWORD_RECOVERY") { setRecoveryMode(true); setActiveTab("conta"); }
      if (!nextSession || (event === "SIGNED_IN" && userChanged)) {
        clearFinancialState();
        setProfile(null); setPushSubscriptions([]); setWhatsappLink(null); setWhatsappLinkCode(""); setWhatsappSummaryEnabled(false);
        setAssistantAnswer(""); setAssistantQuestion(""); setAssistantConsent(false);
        setDataLoaded(false); setCoreLoadError(null); setUnavailableModules([]);
      }
    });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, [clearFinancialState]);

  useEffect(() => {
    const client = supabase;
    if (!client || !session) return;
    let active = true;
    const load = async () => {
      try {
        const [account, preferences, radar, radarFireRows, pushRows, whatsappRows, receiptFileRows, accountRows, transactionRows, cardRows, invoicePaymentRows, cardInvoiceInstallmentRows, categoryRows, recurrenceRows, budgetRows, budgetSpendRows, goalRows, goalContributionRows, investmentAssetRows, investmentOperationRows, incomeEventRows, incomeEventSettlementRows] = await Promise.all([
          client.functions.invoke("minha-conta", { body: { action: "consultar" } }),
          client.functions.invoke("minhas-preferencias", { body: { action: "consultar" } }),
          client.functions.invoke("radar-alertas", { body: { action: "consultar" } }),
          client.functions.invoke("radar-alertas", { body: { action: "consultar_disparos" } }),
          client.functions.invoke("push-inscricoes", { body: { action: "consultar" } }),
          client.functions.invoke("whatsapp-vincular", { body: { action: "consultar" } }),
          client.from("receipt_files").select("id,transaction_id,storage_path,mime_type,byte_size,created_at").eq("user_id", session.user.id).order("created_at", { ascending: false }).limit(100),
          client.from("accounts").select("id,name,account_type,opening_balance,opening_balance_date,is_primary,institution_name,institution_code,institution_logo_key").eq("user_id", session.user.id).eq("is_archived", false).order("created_at", { ascending: true }),
          client.from("transactions").select("id,kind,status,payment_method,amount,transaction_date,description,account_id,card_id,transfer_from_account_id,transfer_to_account_id,category_id").eq("user_id", session.user.id).order("transaction_date", { ascending: false }).limit(10000),
          client.from("cards").select("id,name,institution_name,last_four,brand,credit_limit,closing_day,due_day,is_archived").eq("user_id", session.user.id).eq("is_archived", false).order("created_at", { ascending: true }),
          client.from("card_invoice_payments").select("id,card_id,account_id,invoice_closing_date,amount,payment_date,description").eq("user_id", session.user.id).order("payment_date", { ascending: false }).limit(10000),
          client.from("card_invoice_installments").select("id,transaction_id,card_id,invoice_closing_date,invoice_due_date,installment_number,installment_count,amount").eq("user_id", session.user.id).order("invoice_closing_date", { ascending: true }).limit(10000),
          client.from("categories").select("id,name,kind,color,icon").eq("user_id", session.user.id).order("kind", { ascending: true }).order("name", { ascending: true }),
          client.from("recurrence_rules").select("id,name,kind,amount,frequency,interval_count,weekday,month_day,month_of_year,starts_on,ends_on,next_occurrence_on,account_id,card_id,is_active").eq("user_id", session.user.id).order("next_occurrence_on", { ascending: true }),
          client.from("budgets").select("id,category_id,year,month,limit_amount").eq("user_id", session.user.id).eq("year", currentBudgetYear).eq("month", currentBudgetMonth).order("created_at", { ascending: true }),
          client.rpc("get_budget_spend", { p_month_start: currentBudgetMonthStart, p_month_end: nextBudgetMonthStart }),
          client.from("goals").select("id,name,target_amount,current_amount,monthly_contribution,target_month").eq("user_id", session.user.id).order("created_at", { ascending: true }),
          client.from("goal_contributions").select("id,goal_id,amount,contribution_date,source,created_at").eq("user_id", session.user.id).order("created_at", { ascending: false }).limit(100),
          client.from("investment_assets").select("id,symbol,name,asset_class,currency,current_price,price_as_of,price_source,metadata").eq("user_id", session.user.id).order("symbol", { ascending: true }),
          client.from("investment_operations").select("id,asset_id,operation_type,operation_date,quantity,unit_price,gross_amount,fees").eq("user_id", session.user.id).in("operation_type", ["opening","buy","sell"]).order("operation_date", { ascending: true }),
          client.from("income_events").select("id,asset_id,event_type,reference_date,payment_date,announced_amount,received_amount,status").eq("user_id", session.user.id).order("reference_date", { ascending: false }),
          client.from("income_events").select("id,account_id,transaction_id,settlement_state").eq("user_id", session.user.id),
        ]);
        if (!active) return;
        const coreFailures: CoreModule[] = [];
        const optionalFailures: OptionalModule[] = [];
        if (account.error) optionalFailures.push("perfil");
        if (preferences.error) optionalFailures.push("preferencias");
        if (radar.error) optionalFailures.push("radar");
        if (radarFireRows.error) optionalFailures.push("radar_historico");
        if (pushRows.error) optionalFailures.push("notificacoes");
        if (whatsappRows.error) optionalFailures.push("whatsapp");
        if (receiptFileRows.error) optionalFailures.push("comprovantes");
        if (accountRows.error) coreFailures.push("contas");
        if (transactionRows.error) coreFailures.push("lancamentos");
        if (cardRows.error) coreFailures.push("cartoes");
        if (invoicePaymentRows.error) coreFailures.push("pagamentos_fatura");
        if (cardInvoiceInstallmentRows.error) coreFailures.push("parcelas_cartao");
        if (categoryRows.error) coreFailures.push("categorias");
        if (recurrenceRows.error) coreFailures.push("recorrencias");
        if (budgetRows.error || budgetSpendRows.error) coreFailures.push("orcamentos");
        if (goalRows.error || goalContributionRows.error) coreFailures.push("metas");
        if (investmentAssetRows.error || investmentOperationRows.error) coreFailures.push("investimentos");
        if (incomeEventRows.error) coreFailures.push("proventos");
        setUnavailableModules(optionalFailures);
        setCoreLoadError(coreLoadMessage(coreFailures));
        if (!account.error) setProfile(account.data?.data?.profile ?? null);
        const serverTheme = preferences.error ? null : preferences.data?.data?.theme;
        if (serverTheme === "light" || serverTheme === "dark") setTheme(serverTheme);
        if (!radar.error) setAlerts(Array.isArray(radar.data?.data) ? radar.data.data as RadarAlert[] : []);
        if (!radarFireRows.error) setRadarFires(Array.isArray(radarFireRows.data?.data) ? radarFireRows.data.data as RadarFireRow[] : []);
        if (!accountRows.error) setAccounts((accountRows.data ?? []) as AccountRow[]);
        if (!cardRows.error) setCards((cardRows.data ?? []) as CardRow[]);
        if (!invoicePaymentRows.error) setInvoicePayments((invoicePaymentRows.data ?? []) as CardInvoicePaymentRow[]);
        if (!cardInvoiceInstallmentRows.error) setCardInstallments((cardInvoiceInstallmentRows.data ?? []) as CardInvoiceInstallmentRow[]);
        if (!cardRows.error && cardRows.data?.[0]?.id) setInvoicePaymentCardId((current) => current || cardRows.data[0].id);
        if (!accountRows.error && accountRows.data?.[0]?.id) setInvoicePaymentAccountId((current) => current || accountRows.data[0].id);
        if (!categoryRows.error) {
          setCategories((categoryRows.data ?? []) as CategoryRow[]);
          // Sincroniza as categorias padrão sem duplicar: aproveita nomes antigos (aliases) e troca emojis por ícones.
          const plan=planDefaultCategorySync((categoryRows.data ?? []) as CategoryRow[],isKnownCategoryIcon);
          if(plan.inserts.length||plan.updates.length){
            void (async()=>{
              if(plan.inserts.length){
                const {error}=await client.from("categories").upsert(plan.inserts.map((item)=>({user_id:session.user.id,...item})),{onConflict:"user_id,kind,normalized_name",ignoreDuplicates:true});
                if(error)return;
              }
              await Promise.all(plan.updates.map((item)=>client.from("categories").update({icon:item.icon,color:item.color}).eq("id",item.id).eq("user_id",session.user.id)));
              if(!active)return;
              const {data,error:refreshError}=await client.from("categories").select("id,name,kind,color,icon").eq("user_id",session.user.id).order("kind",{ascending:true}).order("name",{ascending:true});
              if(!refreshError&&active&&data)setCategories(data as CategoryRow[]);
            })();
          }
        }
        if (!recurrenceRows.error) setRecurrences((recurrenceRows.data ?? []) as RecurrenceRow[]);
        if (!budgetRows.error) setBudgets((budgetRows.data ?? []) as BudgetRow[]);
        if (!budgetSpendRows.error) setBudgetSpend(normalizeBudgetSpend(budgetSpendRows.data));
        if (!goalRows.error) setGoals((goalRows.data ?? []) as GoalRow[]);
        if (!goalContributionRows.error) setGoalContributions((goalContributionRows.data ?? []) as GoalContributionRow[]);
        if (!investmentAssetRows.error) setInvestmentAssets((investmentAssetRows.data ?? []) as InvestmentAssetRow[]);
        if (!investmentOperationRows.error) setInvestmentOperations((investmentOperationRows.data ?? []) as InvestmentOperationRow[]);
        setIncomeSettlementReady(!incomeEventSettlementRows.error);
        const settlementById = new Map((incomeEventSettlementRows.data ?? []).map((row) => [row.id, row]));
        const incomeEventsWithSettlement = ((incomeEventRows.data ?? []) as Omit<IncomeEventRow, "account_id" | "transaction_id" | "settlement_state">[]).map((row) => ({
          ...row,
          ...(settlementById.get(row.id) ?? { account_id: null, transaction_id: null, settlement_state: "unsettled" as const }),
        }));
        if (!incomeEventRows.error) setIncomeEvents(incomeEventsWithSettlement);
        if (!pushRows.error) setPushSubscriptions((pushRows.data?.data ?? []) as PushSubscriptionRow[]);
        if (!whatsappRows.error) {
          setWhatsappLink(whatsappRows.data?.data?.linked ? { phone: whatsappRows.data.data.phone, weekly_summary_enabled: whatsappRows.data.data.weekly_summary_enabled } : null);
          setWhatsappSummaryEnabled(Boolean(whatsappRows.data?.data?.weekly_summary_enabled));
        }
        if (!receiptFileRows.error) setReceiptFiles((receiptFileRows.data ?? []) as ReceiptFileRow[]);
        if (!investmentAssetRows.error && investmentAssetRows.data?.[0]?.id) setIncomeAssetId((current) => current || investmentAssetRows.data[0].id);
        if (!investmentAssetRows.error && investmentAssetRows.data?.[0]?.id) setInvestmentAssetId((current) => current || investmentAssetRows.data[0].id);
        if (!transactionRows.error) setTransactions((transactionRows.data ?? []) as TransactionRow[]);
        const firstLiquidAccount = accountRows.error ? undefined : accountRows.data?.find((account) => account.account_type !== "investment");
        if (firstLiquidAccount?.id) setTxAccountId((current) => current || firstLiquidAccount.id);
        if (firstLiquidAccount?.id) setReceiptAccountId((current) => current || firstLiquidAccount.id);
        if (firstLiquidAccount?.id) setImportDestinationId((current) => current || firstLiquidAccount.id);
        const cacheQueries = [accountRows, transactionRows, cardRows, invoicePaymentRows, cardInvoiceInstallmentRows, categoryRows, recurrenceRows, budgetRows, budgetSpendRows, goalRows, goalContributionRows, investmentAssetRows, investmentOperationRows, incomeEventRows, incomeEventSettlementRows];
        if (cacheQueries.every((result) => !result.error)) {
          const snapshot: FinancialSnapshotData = {
            budgetPeriod: currentBudgetYear + "-" + String(currentBudgetMonth).padStart(2, "0"),
            accounts: (accountRows.data ?? []) as AccountRow[], transactions: (transactionRows.data ?? []) as TransactionRow[],
            cards: (cardRows.data ?? []) as CardRow[], invoicePayments: (invoicePaymentRows.data ?? []) as CardInvoicePaymentRow[],
            cardInstallments: (cardInvoiceInstallmentRows.data ?? []) as CardInvoiceInstallmentRow[], categories: (categoryRows.data ?? []) as CategoryRow[],
            recurrences: (recurrenceRows.data ?? []) as RecurrenceRow[], budgets: (budgetRows.data ?? []) as BudgetRow[],
            budgetSpend: normalizeBudgetSpend(budgetSpendRows.data), goals: (goalRows.data ?? []) as GoalRow[],
            goalContributions: (goalContributionRows.data ?? []) as GoalContributionRow[], investmentAssets: (investmentAssetRows.data ?? []) as InvestmentAssetRow[],
            investmentOperations: (investmentOperationRows.data ?? []) as InvestmentOperationRow[], incomeEvents: incomeEventsWithSettlement,
          };
          void saveFinancialSnapshot(session.user.id, snapshot).catch((error) => { console.error("Falha ao salvar o retrato financeiro local.", error); });
        }
        let restoredFromCache = false;
        if (cacheQueries.some((result) => result.error) && typeof navigator !== "undefined" && !navigator.onLine) {
          try {
            const period = currentBudgetYear + "-" + String(currentBudgetMonth).padStart(2, "0");
            const cached = await readFinancialSnapshot(session.user.id, period);
            if (cached && active) {
              setAccounts(cached.accounts); setTransactions(cached.transactions); setCards(cached.cards);
              setInvoicePayments(cached.invoicePayments); setCardInstallments(cached.cardInstallments); setCategories(cached.categories);
              setRecurrences(cached.recurrences); setBudgets(cached.budgets); setBudgetSpend(cached.budgetSpend);
              setGoals(cached.goals); setGoalContributions(cached.goalContributions); setInvestmentAssets(cached.investmentAssets);
              setInvestmentOperations(cached.investmentOperations); setIncomeEvents(cached.incomeEvents); setIncomeSettlementReady(true);
              setLedgerAccountBalances(null);
              setNotice("Sem conexão. Exibindo o último retrato financeiro sincronizado, armazenado localmente com criptografia. Atualize quando voltar à internet.");
              restoredFromCache = true;
            }
          } catch (error) {
            // Cache ausente, expirado ou corrompido: não usa dados sem criptografia.
            console.error("Falha ao ler o retrato financeiro local em cache.", error);
          }
        }
        // Com o retrato local restaurado, o aviso de "sem conexão" substitui o de dados essenciais.
        if (restoredFromCache) setCoreLoadError(null);
        // As listas grandes ainda chegam com teto de 10.000 linhas: se o teto for
        // atingido, os totais podem estar incompletos — avisa em vez de errar em silêncio.
        if (!restoredFromCache && ((transactionRows.data?.length ?? 0) >= 10000 || (invoicePaymentRows.data?.length ?? 0) >= 10000 || (cardInvoiceInstallmentRows.data?.length ?? 0) >= 10000)) {
          setNotice("Você tem mais de 10.000 lançamentos, pagamentos ou parcelas: os totais exibidos podem estar incompletos.");
        }
        setDataLoaded(true);
      } catch {
        if (active) {
          let restored = false;
          if (typeof navigator !== "undefined" && !navigator.onLine) {
            try {
              const period = currentBudgetYear + "-" + String(currentBudgetMonth).padStart(2, "0");
              const cached = await readFinancialSnapshot(session.user.id, period);
              if (cached && active) {
                setAccounts(cached.accounts); setTransactions(cached.transactions); setCards(cached.cards);
                setInvoicePayments(cached.invoicePayments); setCardInstallments(cached.cardInstallments); setCategories(cached.categories);
                setRecurrences(cached.recurrences); setBudgets(cached.budgets); setBudgetSpend(cached.budgetSpend);
                setGoals(cached.goals); setGoalContributions(cached.goalContributions); setInvestmentAssets(cached.investmentAssets);
                setInvestmentOperations(cached.investmentOperations); setIncomeEvents(cached.incomeEvents); setIncomeSettlementReady(true);
                setLedgerAccountBalances(null); setDataLoaded(true);
                setNotice("Sem conexão. Exibindo o último retrato financeiro sincronizado, armazenado localmente com criptografia. Atualize quando voltar à internet.");
                restored = true;
              }
            } catch (error) {
              // Cache ausente, expirado ou corrompido: não usa dados sem criptografia.
              console.error("Falha ao ler o retrato financeiro local em cache.", error);
            }
          }
          if (!restored) { setCoreLoadError("Não conseguimos carregar seus dados agora. Verifique a conexão."); setDataLoaded(true); }
        }
      }
    };
    void load();
    return () => { active = false; };
  }, [session, currentBudgetYear, currentBudgetMonth, currentBudgetMonthStart, nextBudgetMonthStart, reloadToken]);

  const signedIn = Boolean(session?.user);
  const ledgerEntries = useMemo<LedgerEntry[]>(() => [
    ...transactions.map((item): LedgerEntry => ({
      id: item.id,
      kind: item.card_id ? "card_expense" : item.kind,
      status: item.status,
      amountCents: Number(decimalToCents(item.amount)),
      date: item.transaction_date,
      accountId: item.account_id,
      cardId: item.card_id,
      transferFromAccountId: item.transfer_from_account_id,
      transferToAccountId: item.transfer_to_account_id,
      categoryId: item.category_id,
    })),
    ...invoicePayments.map((payment): LedgerEntry => ({
      id: payment.id, kind: "card_payment", status: "paid",
      amountCents: Number(decimalToCents(payment.amount)), date: payment.payment_date,
      accountId: payment.account_id, cardId: payment.card_id,
    })),
  ], [transactions, invoicePayments]);
  const cardInvoiceEntries = useMemo<LedgerEntry[]>(() => {
    if (cardInstallments.length === 0) return ledgerEntries;
    const nonCardEntries = ledgerEntries.filter((entry) => entry.kind !== "card_expense");
    const installmentEntries = cardInstallments.map((item): LedgerEntry => ({
      id: `${item.transaction_id}:${item.installment_number}`,
      kind: "card_expense",
      status: "paid",
      amountCents: Number(decimalToCents(item.amount)),
      date: item.invoice_closing_date,
      cardId: item.card_id,
    }));
    return [...nonCardEntries, ...installmentEntries];
  }, [ledgerEntries, cardInstallments]);
  const accountBalances = useMemo(() => {
    if (ledgerAccountBalances !== null) return ledgerAccountBalances;
    return Object.fromEntries(accounts.map((account) => [
      account.id,
      calculateAccountBalance(
        Number(decimalToCents(account.opening_balance)),
        account.id,
        ledgerEntries.filter((entry) => entry.date >= account.opening_balance_date),
        currentBudgetDate
      ) / 100,
    ]));
  }, [ledgerAccountBalances, accounts, ledgerEntries, currentBudgetDate]);
  const paymentsByCardInvoice = useMemo(() => {
    const grouped = new Map<string, InvoicePayment[]>();
    for (const payment of invoicePayments) {
      const key = `${payment.card_id}:${payment.invoice_closing_date}`;
      const rows = grouped.get(key) ?? [];
      rows.push({ amountCents: Number(decimalToCents(payment.amount)), date: payment.payment_date, accountId: payment.account_id });
      grouped.set(key, rows);
    }
    return grouped;
  }, [invoicePayments]);
  const cardCommittedAmounts = useMemo(() => Object.fromEntries(cards.map((card) => {
    const payments = new Map<string, readonly InvoicePayment[]>();
    for (const [key, rows] of paymentsByCardInvoice) {
      if (key.startsWith(`${card.id}:`)) payments.set(key.slice(card.id.length + 1), rows);
    }
    return [card.id, calculateCardCommittedLimitCents(card.id, card.closing_day, card.due_day, cardInvoiceEntries, payments, currentBudgetDate) / 100];
  })), [cards, cardInvoiceEntries, paymentsByCardInvoice, currentBudgetDate]);
  /** Total em aberto das faturas do fechamento selecionado (para o resumo "quanto eu devo"). */
  const openInvoicesTotal = useMemo(() => cards.reduce((sum, card) => {
    const payments = paymentsByCardInvoice.get(`${card.id}:${invoiceClosingDate}`) ?? [];
    const invoice = calculateInvoice(card.id, card.closing_day, card.due_day, cardInvoiceEntries, invoiceClosingDate, payments, todayInBrazil());
    return sum + invoice.remainingCents / 100;
  }, 0), [cards, cardInvoiceEntries, paymentsByCardInvoice, invoiceClosingDate]);
  const enabledAlerts = useMemo(() => alerts.filter((alert) => alert.is_enabled).length, [alerts]);
  useEffect(() => {
    if (!supabase || !session?.user) {
      setFinancialSummary(null);
      return;
    }
    let active = true;
    void supabase.rpc("get_financial_summary").then(({ data, error }) => {
      if (!active) return;
      if (error || !data || typeof data !== "object") {
        setFinancialSummary(null);
        return;
      }
      setFinancialSummary(data as FinancialSummary);
    });
    return () => { active = false; };
  }, [session, transactions, investmentAssets, investmentOperations]);

  useEffect(() => {
    if (!supabase || !session?.user) {
      setLedgerAccountBalances(null);
      return;
    }
    let active = true;
    void supabase.rpc("get_account_balances", { p_as_of: currentBudgetDate }).then(({ data, error }) => {
      if (!active || error || !Array.isArray(data)) return;
      if (data.length === 0 && accounts.length > 0) return;
      const next: Record<string, number> = {};
      for (const row of data as AccountBalanceRpcRow[]) {
        if (!row.account_id) continue;
        const value = Number(row.balance);
        if (!Number.isFinite(value)) continue;
        next[row.account_id] = toCents(value) / 100;
      }
      setLedgerAccountBalances(next);
    });
    return () => { active = false; };
  }, [session, accounts, transactions, invoicePayments, investmentOperations, incomeEvents, ledgerRefreshVersion, currentBudgetDate]);


  async function handleAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true); setNotice("");
    try {
      if (authMode === "recuperar") {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin });
        if (error) throw error;
        setNotice("Se este e-mail tiver uma conta, você receberá um link para criar uma nova senha.");
      } else if (authMode === "entrar") {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(), password,
          options: { data: { name: displayName.trim() } },
        });
        if (error) throw error;
        if (!data.session) setNotice("Cadastro recebido. Confirme seu e-mail para entrar.");
      }
    } catch (error) { setNotice(authErrorMessage(error)); }
    finally { setBusy(false); }
  }

  async function handleGoogleSignIn() {
    if (!supabase) return;
    setBusy(true); setNotice("");
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: window.location.origin },
      });
      if (error) throw error;
    } catch (error) { setNotice(authErrorMessage(error)); setBusy(false); }
  }

  async function updatePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    if (newPassword.length < 8) { setNotice("A nova senha precisa ter pelo menos 8 caracteres."); return; }
    setBusy(true); setNotice("");
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setNewPassword(""); setRecoveryMode(false);
      setNotice("Senha atualizada com sucesso.");
    } catch (error) { setNotice(authErrorMessage(error)); }
    finally { setBusy(false); }
  }

  /** Troca de aba sempre começa do topo (ou rola até a seção pedida). */
  function goTo(tab: DashboardTab, options: { view?: GastosView; anchor?: string } = {}) {
    setActiveTab(tab);
    if (options.view) setGastosView(options.view);
    // Sem âncora, volta ao topo na hora (evita corrida com a rolagem do usuário).
    if (!options.anchor) { window.scrollTo({ top: 0 }); return; }
    const anchor = options.anchor;
    window.requestAnimationFrame(() => document.getElementById(anchor)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  /** Abre o formulário de lançamento (no modal) já no tipo escolhido. */
  function openTransactionForm(kind: "income" | "expense" | "transfer") {
    setTxKind(kind); setTxPaymentMethod("pix"); setTxAccountId(""); setTxCardId(""); setTxCategoryId(""); setTxInstallmentCount("1");
    setQuickEntryStep("form");
    setQuickEntryOpen(true);
  }

  async function exportPersonalData() {
    if (!supabase) return;
    setBusy(true); setNotice("");
    try {
      const { data, error } = await supabase.functions.invoke("exportar-dados", { body: { action: "exportar" } });
      if (error) throw error;
      if (!data?.data?.tables || data.data.user?.id !== session?.user.id) {
        throw new Error("A exportação não foi confirmada pelo servidor.");
      }
      const blob = new Blob([JSON.stringify(data.data, null, 2)], { type: "application/json;charset=utf-8" });
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = `granaviva-export-${todayInBrazil()}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1_000);
      setNotice("Exportação dos seus dados preparada.");
    } catch (error) { setNotice(errorMessage(error)); }
    finally { setBusy(false); }
  }

  async function deletePersonalAccount() {
    if (!supabase || !session || deleteConfirmText !== "EXCLUIR_CONTA" || !deleteAccountPassword) return;
    const userId = session.user.id;
    setBusy(true); setNotice("");
    try {
      const emailAddress = session.user.email?.trim();
      if (!emailAddress) throw new Error("Não foi possível confirmar o e-mail desta conta.");
      const { data: reauthData, error: reauthError } = await supabase.auth.signInWithPassword({
        email: emailAddress,
        password: deleteAccountPassword,
      });
      if (reauthError || reauthData.user?.id !== userId || !reauthData.session) {
        throw new Error("Senha incorreta. Confirme sua senha atual para excluir a conta.");
      }
      const { error } = await supabase.functions.invoke("excluir-conta", {
        body: { confirmation: "EXCLUIR_CONTA" },
      });
      if (error) throw error;
      let localDataCleared = true;
      try { await clearFinancialRecordsForUser(userId); }
      catch { localDataCleared = false; }
      await supabase.auth.signOut({ scope: "local" });
      setDeleteConfirmText("");
      setDeleteAccountPassword("");
      setNotice(localDataCleared
        ? "Conta excluída permanentemente."
        : "Conta excluída no servidor, mas não foi possível limpar o cache financeiro deste dispositivo.");
    } catch (error) { setNotice(errorMessage(error)); }
    finally { setBusy(false); }
  }

  /** "Apagar todos os dados": limpa no servidor, no cache local e na tela, mantendo a conta. Lança Error para o diálogo. */
  async function resetPersonalData() {
    if (!supabase || !session) throw new Error("Entre novamente para apagar os dados.");
    const client = supabase;
    const userId = session.user.id;
    // Exclusões de lançamento aguardando "Desfazer" vão antes, para não chegarem depois do reset.
    flushPendingTransactionDeletes();
    setBusy(true);
    try {
      const result = await requestDataReset((name, options) => client.functions.invoke(name, options));
      let cacheCleared = true;
      try { await clearFinancialRecordsForUser(userId); } catch { cacheCleared = false; }
      clearFinancialState();
      setDataLoaded(false); setCoreLoadError(null);
      setDataResetVersion((version) => version + 1);
      setReloadToken((value) => value + 1);
      goTo("inicio");
      const outcome = resetNotice(result);
      const cacheWarning = cacheCleared ? undefined : "Não foi possível limpar o cache financeiro deste dispositivo.";
      const description = [outcome.description, cacheWarning].filter(Boolean).join(" ") || undefined;
      if (outcome.tone === "warning" || cacheWarning) toast.warning(outcome.message, { description });
      else toast.success(outcome.message, { description });
    } finally { setBusy(false); }
  }

  async function handleSignOut() {
    if (!supabase) return;
    flushPendingTransactionDeletes();
    setBusy(true);
    const userId = session?.user.id;
    const { error } = await supabase.auth.signOut();
    let cacheCleared = true;
    if (userId) { try { await clearFinancialRecordsForUser(userId); } catch { cacheCleared = false; } }
    setBusy(false);
    setNotice(error ? errorMessage(error) : cacheCleared ? "Sessão encerrada." : "Sessão encerrada, mas não foi possível limpar o cache financeiro deste dispositivo.");
  }

  async function toggleTheme() {
    const next: Theme = theme === "dark" ? "light" : "dark";
    setTheme(next);
    if (supabase && session) {
      const { error } = await supabase.functions.invoke("minhas-preferencias", {
        body: { action: "atualizar", theme: next },
      });
      if (error) setNotice("Tema alterado neste dispositivo, mas não foi possível sincronizar com sua conta.");
    }
  }

  function beginAccountEdit(account:AccountRow){
    setEditingAccountId(account.id);setAccountName(account.name);setAccountInstitutionKey(account.institution_logo_key??"");setAccountType(account.account_type);setOpeningBalance(decimalToBrlInput(account.opening_balance));
    setGastosView("contas");
    setFormSheet("account");
  }
  function closeAccountForm(){
    setFormSheet(null);
    if(editingAccountId){setEditingAccountId(null);setAccountName("");setAccountInstitutionKey("");setOpeningBalance("0,00");}
  }
  async function archiveAccount(account:AccountRow){
    if(!supabase||!session||!window.confirm("Excluir a conta "+account.name+" da lista? O histórico financeiro será preservado."))return;
    setBusy(true);setNotice("");
    try{
      const {error}=await supabase.from("accounts").update({is_archived:true,archived_at:new Date().toISOString(),is_primary:false}).eq("id",account.id).eq("user_id",session.user.id);
      if(error)throw error;
      setAccounts(current=>current.filter(item=>item.id!==account.id));
      if(account.is_primary){
        const {data:nextAccounts,error:lookupError}=await supabase.from("accounts").select("id").eq("user_id",session.user.id).eq("is_archived",false).order("created_at",{ascending:true}).limit(1);
        if(lookupError)throw lookupError;
        if(nextAccounts?.[0]){const {error:primaryError}=await supabase.from("accounts").update({is_primary:true}).eq("id",nextAccounts[0].id).eq("user_id",session.user.id);if(primaryError)throw primaryError;setAccounts(current=>current.map(item=>item.id===nextAccounts[0].id?{...item,is_primary:true}:item));}
      }
      setNotice("Conta excluída da lista. Lançamentos e histórico foram preservados.");
    }catch(error){setNotice(errorMessage(error));}finally{setBusy(false);}
  }

  async function createAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) {
      setNotice("O GranaViva está sem conexão com o serviço financeiro. Recarregue a página e tente novamente.");
      return;
    }
    if (!session?.user?.id) {
      setNotice("Sua sessão expirou. Entre novamente para cadastrar uma conta.");
      return;
    }
    const cleanName = accountName.trim();
    const amount = normalizeBrlAmount(openingBalance, true, true);
    if (!cleanName || cleanName.length > 100 || !amount) {
      setNotice("Informe um nome válido e confira o saldo inicial da conta.");
      return;
    }
    const institution = findBank(accountInstitutionKey);
    setBusy(true);
    setNotice("");
    try {
      let created:AccountRow;
      if(editingAccountId){
        const {data,error}=await supabase.from("accounts").update({name:cleanName,account_type:accountType,institution_name:institution?.name??null,institution_code:institution?.code||null,institution_logo_key:institution?.logoKey??null,opening_balance:amount}).eq("id",editingAccountId).eq("user_id",session.user.id).select("id,name,account_type,opening_balance,opening_balance_date,is_primary,institution_name,institution_code,institution_logo_key").single();
        if(error)throw error;created=data as AccountRow;setAccounts(current=>current.map(item=>item.id===created.id?created:item));setNotice("Conta atualizada com sucesso.");
      }else{
        const {data:primaryAccounts,error:primaryLookupError}=await supabase.from("accounts").select("id").eq("user_id",session.user.id).eq("is_primary",true).limit(1);
        if(primaryLookupError)throw primaryLookupError;
        const {data,error}=await supabase.from("accounts").insert({user_id:session.user.id,name:cleanName,account_type:accountType,institution_name:institution?.name??null,institution_code:institution?.code||null,institution_logo_key:institution?.logoKey??null,opening_balance:amount,opening_balance_date:todayInBrazil(),is_primary:!(primaryAccounts?.[0])}).select("id,name,account_type,opening_balance,opening_balance_date,is_primary,institution_name,institution_code,institution_logo_key").single();
        if(error)throw error;if(!data?.id)throw new Error("O banco não confirmou o cadastro da conta.");created=data as AccountRow;setAccounts(current=>[...current,created]);setNotice("Conta adicionada com sucesso.");
      }
      if (created.account_type !== "investment") {
        setTxAccountId((current) => current || created.id);
        setReceiptAccountId((current) => current || created.id);
      }
      setEditingAccountId(null);
      setAccountName("");
      setAccountInstitutionKey("");
      setOpeningBalance("0,00");
      setFormSheet(null);
    } catch (error) {
      setNotice(`Não foi possível adicionar a conta. ${errorMessage(error)}${error && typeof error === "object" && "code" in error && typeof (error as { code?: unknown }).code === "string" ? ` (código ${(error as { code: string }).code})` : ""}`);
    } finally {
      setBusy(false);
    }
  }

  function beginCardEdit(card:CardRow){
    setEditingCardId(card.id);setCardName(card.name);setCardInstitution(card.institution_name);setCardLastFour(card.last_four);setCardBrand(card.brand ?? "");setCardLimit(decimalToBrlInput(card.credit_limit));setCardClosingDay(String(card.closing_day));setCardDueDay(String(card.due_day));
    setGastosView("contas");
    setFormSheet("card");
  }
  function closeCardForm(){
    setFormSheet(null);
    if(editingCardId){setEditingCardId(null);setCardName("");setCardInstitution("");setCardLastFour("");setCardBrand("Visa");setCardLimit("0,00");setCardClosingDay("10");setCardDueDay("17");}
  }
  async function createCard(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !session) return;
    const limit = normalizeBrlAmount(cardLimit, true);
    const closing = Number(cardClosingDay);
    const due = Number(cardDueDay);
    if (!cardName.trim() || !cardInstitution.trim() || !/^\d{4}$/.test(cardLastFour) ||
        !limit || !Number.isInteger(closing) || closing < 1 || closing > 31 ||
        !Number.isInteger(due) || due < 1 || due > 31) {
      setNotice("Confira nome, instituição, últimos quatro dígitos, limite e dias de fechamento/vencimento.");
      return;
    }
    setBusy(true); setNotice("");
    try {
      if(editingCardId){
        const {data,error}=await supabase.from("cards").update({name:cardName.trim(),institution_name:cardInstitution.trim(),last_four:cardLastFour,brand:cardBrand || null,credit_limit:limit,closing_day:closing,due_day:due}).eq("id",editingCardId).eq("user_id",session.user.id).select("id,name,institution_name,last_four,brand,credit_limit,closing_day,due_day,is_archived").single();
        if(error)throw error;setCards(current=>current.map(item=>item.id===editingCardId?data as CardRow:item));setNotice("Cartão atualizado.");
      }else{
        const {data,error}=await supabase.from("cards").insert({user_id:session.user.id,name:cardName.trim(),institution_name:cardInstitution.trim(),last_four:cardLastFour,brand:cardBrand || null,credit_limit:limit,closing_day:closing,due_day:due}).select("id,name,institution_name,last_four,brand,credit_limit,closing_day,due_day,is_archived").single();
        if(error)throw error;setCards(current=>[...current,data as CardRow]);setNotice("Cartão cadastrado.");
      }
      setEditingCardId(null);setCardName(""); setCardInstitution(""); setCardLastFour(""); setCardBrand("Visa"); setCardLimit("0,00");setFormSheet(null);
    } catch (error) { setNotice(errorMessage(error)); }
    finally { setBusy(false); }
  }

  async function archiveCard(card: CardRow) {
    if (!supabase || !session || !window.confirm(`Arquivar o cartão ${card.name} final ${card.last_four}?`)) return;
    setBusy(true); setNotice("");
    try {
      const { error } = await supabase.from("cards").update({ is_archived: true })
        .eq("id", card.id).eq("user_id", session.user.id);
      if (error) throw error;
      setCards((current) => current.filter((item) => item.id !== card.id));
      setNotice("Cartão arquivado. O histórico financeiro foi preservado.");
    } catch (error) { setNotice(errorMessage(error)); }
    finally { setBusy(false); }
  }

  const sortCategories = (list: CategoryRow[]) => [...list].sort((a,b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name, "pt-BR"));

  /** Cria categoria direto do seletor (CategoryCombobox). */
  async function createCategoryNamed(name: string, kind: CategoryKind): Promise<ComboCategory | null> {
    if (!supabase || !session || !name.trim()) return null;
    const visual = suggestCategoryIcon(name, kind);
    try {
      const { data, error } = await supabase.from("categories").insert({
        user_id: session.user.id, name: name.trim(), kind, icon: visual.icon, color: visual.color,
      }).select("id,name,kind,color,icon").single();
      if (error) throw error;
      setCategories((current) => sortCategories([...current, data as CategoryRow]));
      return data as CategoryRow;
    } catch (error) { setNotice(errorMessage(error)); return null; }
  }

  async function renameCategory(id: string, name: string): Promise<boolean> {
    if (!supabase || !session) return false;
    try {
      const { data, error } = await supabase.from("categories").update({ name: name.trim() }).eq("id", id).eq("user_id", session.user.id).select("id,name,kind,color,icon").single();
      if (error) throw error;
      setCategories((current) => sortCategories(current.map((item) => item.id === id ? data as CategoryRow : item)));
      return true;
    } catch (error) { setNotice(errorMessage(error)); return false; }
  }

  /** Exclui categoria; se estiver em uso (FK ON DELETE RESTRICT), devolve uma explicação amigável. */
  async function deleteCategory(id: string): Promise<string | null> {
    if (!supabase || !session) return "Sessão indisponível. Entre novamente.";
    const { error } = await supabase.from("categories").delete().eq("id", id).eq("user_id", session.user.id);
    if (error) {
      if (error.code === "23503") return "Essa categoria está em uso em lançamentos, orçamentos ou recorrências. Renomeie-a ou mova esses itens para outra categoria antes de excluir.";
      return errorMessage(error);
    }
    setCategories((current) => current.filter((item) => item.id !== id));
    if (budgetCategoryId === id) setBudgetCategoryId("");
    if (recurrenceCategoryId === id) setRecurrenceCategoryId("");
    return null;
  }
  const categoryPickerProps = { categories, onCreate: createCategoryNamed, onRename: renameCategory, onDelete: deleteCategory };


  async function refreshBudgetSpend() {
    if (!supabase || !session) return;
    const { data, error } = await supabase.rpc("get_budget_spend", {
      p_month_start: currentBudgetMonthStart, p_month_end: nextBudgetMonthStart,
    });
    if (error) {
      setNotice("Lançamento salvo, mas não foi possível atualizar os orçamentos. Atualize a tela para sincronizar.");
      return;
    }
    setBudgetSpend(normalizeBudgetSpend(data));
  }

  async function saveBudget(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !session) return;
    const limit = normalizeBrlAmount(budgetLimit);
    const category = categories.find((item) => item.id === budgetCategoryId && item.kind === "expense");
    if (!category || !limit) {
      setNotice("Selecione uma categoria de despesa e informe um limite mensal válido.");
      return;
    }
    setBusy(true); setNotice("");
    try {
      const { data, error } = await supabase.from("budgets").upsert({
        user_id: session.user.id, category_id: category.id,
        year: currentBudgetYear, month: currentBudgetMonth, limit_amount: limit,
      }, { onConflict: "user_id,category_id,year,month" })
        .select("id,category_id,year,month,limit_amount").single();
      if (error) throw error;
      setBudgets((current) => [...current.filter((item) => item.category_id !== category.id), data as BudgetRow]
        .sort((a,b) => a.category_id.localeCompare(b.category_id)));
      setBudgetLimit("");
      setFormSheet(null); setNotice("Limite mensal salvo. O acompanhamento considera apenas despesas realizadas.");
    } catch (error) { setNotice(errorMessage(error)); }
    finally { setBusy(false); }
  }

  async function deleteBudget(budget: BudgetRow) {
    if (!supabase || !session) return;
    const category = categories.find((item) => item.id === budget.category_id);
    if (!window.confirm(`Excluir o orçamento de ${category?.name ?? "categoria"} neste mês? O gasto já realizado não é apagado.`)) return;
    setBusy(true); setNotice("");
    try {
      const { error } = await supabase.from("budgets").delete().eq("id", budget.id).eq("user_id", session.user.id);
      if (error) throw error;
      setBudgets((current) => current.filter((item) => item.id !== budget.id));
      setNotice("Orçamento excluído.");
    } catch (error) { setNotice(errorMessage(error)); }
    finally { setBusy(false); }
  }

  async function generateWhatsappLinkCode() {
    if (!supabase) return;
    setBusy(true); setNotice("");
    try {
      const { data, error } = await supabase.functions.invoke("whatsapp-vincular", { body: { action: "gerar_codigo" } });
      if (error) throw error;
      if (typeof data?.data?.code !== "string") throw new Error("O backend não confirmou o código.");
      setWhatsappLinkCode(data.data.code);
      setWhatsappLinkCodeExpiresAt(typeof data?.data?.expires_at === "string" ? data.data.expires_at : "");
      setWhatsappProviderReady(data?.data?.provider_ready === true);
      setWhatsappSummaryEnabled(false);
      setNotice("Código gerado. A vinculação só será concluída quando o provedor e o número oficial estiverem configurados.");
    } catch (error) { setNotice(errorMessage(error)); }
    finally { setBusy(false); }
  }

  async function saveWhatsappSummaryPreference() {
    if (!supabase || !whatsappLink) return;
    setBusy(true); setNotice("");
    try {
      const { error } = await supabase.functions.invoke("whatsapp-vincular", {
        body: { action: "resumo", enabled: whatsappSummaryEnabled },
      });
      if (error) throw error;
      setWhatsappLink((current) => current ? { ...current, weekly_summary_enabled: whatsappSummaryEnabled } : current);
      setNotice(whatsappSummaryEnabled ? "Consentimento para o resumo semanal ativado." : "Resumo semanal desativado.");
    } catch (error) { setNotice(errorMessage(error)); }
    finally { setBusy(false); }
  }

  async function unlinkWhatsapp() {
    if (!supabase) return;
    setBusy(true); setNotice("");
    try {
      const { error } = await supabase.functions.invoke("whatsapp-vincular", { body: { action: "desvincular" } });
      if (error) throw error;
      setWhatsappLink(null); setWhatsappLinkCode(""); setWhatsappSummaryEnabled(false);
      setNotice("WhatsApp desvinculado e resumos desativados.");
    } catch (error) { setNotice(errorMessage(error)); }
    finally { setBusy(false); }
  }

  async function togglePushNotifications() {
    if (!supabase || !session) return;
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      setNotice("Este navegador não oferece suporte a notificações Push.");
      return;
    }
    setBusy(true); setNotice("");
    try {
      const permissionRequest = Notification.permission === "default"
        ? Notification.requestPermission()
        : Promise.resolve(Notification.permission);
      const registration = await navigator.serviceWorker.ready;
      const current = await registration.pushManager.getSubscription();
      if (current) {
        const stored = pushSubscriptions.find((item) => item.endpoint === current.endpoint);
        if (stored) {
          const { error } = await supabase.functions.invoke("push-inscricoes", { body: { action: "remover", id: stored.id } });
          if (error) throw error;
        }
        await current.unsubscribe();
        const remaining = pushSubscriptions.filter((item) => item.endpoint !== current.endpoint);
        setPushSubscriptions(remaining);
        if (remaining.length === 0) {
          const { error } = await supabase.functions.invoke("minhas-preferencias", {
            body: { action: "atualizar", push_enabled: false },
          });
          if (error) throw error;
        }
        setNotice("Notificações desativadas neste dispositivo.");
        return;
      }
      const permission = await permissionRequest;
      if (permission !== "granted") throw new Error("Permissão de notificações não concedida.");
      const vapid = import.meta.env.VITE_PUSH_VAPID_PUBLIC_KEY;
      if (typeof vapid !== "string" || !/^[A-Za-z0-9_-]{80,100}$/.test(vapid)) {
        throw new Error("A chave pública VAPID ainda não foi configurada neste ambiente.");
      }
      const normalized = vapid.replace(/-/g, "+").replace(/_/g, "/");
      const decoded = atob(normalized + "=".repeat((4 - normalized.length % 4) % 4));
      const key = Uint8Array.from(decoded, (character) => character.charCodeAt(0));
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true, applicationServerKey: key.buffer as ArrayBuffer,
      });
      const p256dh = subscription.getKey("p256dh");
      const authKey = subscription.getKey("auth");
      if (!p256dh || !authKey) { await subscription.unsubscribe(); throw new Error("O navegador não forneceu as chaves da inscrição Push."); }
      const encode = (buffer: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buffer)))
        .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
      const { data, error } = await supabase.functions.invoke("push-inscricoes", {
        body: { action: "registrar", endpoint: subscription.endpoint,
          p256dh: encode(p256dh), auth_key: encode(authKey), user_agent: navigator.userAgent },
      });
      if (error || !data?.data?.id) {
        await subscription.unsubscribe();
        throw error ?? new Error("O backend não confirmou a inscrição.");
      }
      const { error: settingsError } = await supabase.functions.invoke("minhas-preferencias", {
        body: { action: "atualizar", push_enabled: true },
      });
      if (settingsError) {
        await supabase.functions.invoke("push-inscricoes", { body: { action: "remover", id: data.data.id } });
        await subscription.unsubscribe();
        throw settingsError;
      }
      setPushSubscriptions((items) => [...items.filter((item) => item.endpoint !== subscription.endpoint), data.data]);
      setNotice("Notificações ativadas neste dispositivo.");
    } catch (error) { setNotice(errorMessage(error)); }
    finally { setBusy(false); }
  }

  async function previewStatementFile(file?: File) {
    if (!file || !supabase || !session) return;
    if (file.size <= 0 || file.size > 5 * 1024 * 1024) {
      setNotice("O arquivo deve ter até 5 MB.");
      return;
    }
    const extension = file.name.toLowerCase().split(".").pop();
    if (extension !== "csv" && extension !== "ofx") {
      setNotice("Selecione um arquivo .CSV ou .OFX.");
      return;
    }
    const format = extension.toUpperCase() as "CSV" | "OFX";
    if (format !== importFormat) setImportFormat(format);
    const destinationExists = importDestinationType === "account"
      ? accounts.some((item) => item.id === importDestinationId)
      : cards.some((item) => item.id === importDestinationId);
    if (!destinationExists) {
      setNotice("Selecione uma conta ou cartão de destino antes de gerar a prévia.");
      return;
    }
    setBusy(true); setNotice("");
    try {
      const content = await file.text();
      const parsed = format === "CSV" ? parseCsvStatement(content) : parseOfxStatement(content);
      if (importDestinationType === "card" && parsed.some((row) => row.kind !== "expense")) {
        throw new Error("Extratos de cartão só podem ser importados como despesas nesta versão. Escolha uma conta para receitas.");
      }
      // Busca as chaves de deduplicação em páginas: com .limit(10000), acima de
      // 10.000 itens importados no destino os duplicados passavam despercebidos.
      const existingKeys = new Set<string>();
      const IMPORT_DEDUPE_PAGE_SIZE = 1000;
      for (let offset = 0; ; offset += IMPORT_DEDUPE_PAGE_SIZE) {
        const { data, error } = await supabase.from("import_items").select("dedupe_key")
          .eq("user_id", session.user.id).eq("destination_type", importDestinationType)
          .eq("destination_id", importDestinationId)
          .range(offset, offset + IMPORT_DEDUPE_PAGE_SIZE - 1);
        if (error) throw error;
        for (const item of data ?? []) existingKeys.add(item.dedupe_key);
        if ((data?.length ?? 0) < IMPORT_DEDUPE_PAGE_SIZE) break;
      }
      const mapped = parsed.map((row) => ({
        ...row, destinationType: importDestinationType, destinationId: importDestinationId,
      }));
      const decisions = planImportBatch(mapped, existingKeys);
      setImportPreview(decisions.map((decision) => ({
        ...decision.row, dedupeKey: decision.dedupeKey, duplicate: decision.result === "duplicate",
      })));
      setImportFileName(file.name.slice(0, 255));
      setImportFormat(format);
      setNotice(`Prévia pronta: ${parsed.length} lançamentos, ${decisions.filter((item) => item.result === "duplicate").length} duplicados.`);
    } catch (error) {
      setImportPreview([]); setImportFileName("");
      setNotice(errorMessage(error));
    } finally { setBusy(false); }
  }

  async function confirmStatementImport() {
    if (!supabase || !session || !importPreview.length) return;
    const destinationExists = importDestinationType === "account"
      ? accounts.some((item) => item.id === importDestinationId)
      : cards.some((item) => item.id === importDestinationId);
    if (!destinationExists) { setNotice("O destino selecionado não está mais disponível."); return; }
    const candidates = importPreview.filter((row) => !row.duplicate);
    if (!candidates.length) { setNotice("Todos os lançamentos desta prévia já foram importados."); return; }
    setBusy(true); setNotice("");
    let batchId: string | null = null;
    const createdTransactionIds: string[] = [];
    const createdTransactionRows: TransactionRow[] = [];
    try {
      const { data: batch, error: batchError } = await supabase.from("import_batches").insert({
        user_id: session.user.id, format: importFormat, destination_type: importDestinationType,
        destination_id: importDestinationId, file_name: importFileName,
        imported_count: importPreview.length,
        ignored_count: importPreview.filter((row) => row.duplicate).length,
        status: "preview",
      }).select("id").single();
      if (batchError || !batch) throw batchError ?? new Error("Não foi possível iniciar o lote.");
      batchId = batch.id;
      let imported = 0;
      let ignored = importPreview.filter((row) => row.duplicate).length;
      for (const row of candidates) {
        const amount = `${Math.floor(row.amountCents / 100)}.${String(row.amountCents % 100).padStart(2,"0")}`;
        const transactionInput = {
          user_id: session.user.id, kind: row.kind, status: "paid", amount,
          transaction_date: row.date, description: row.description.slice(0,240),
          account_id: importDestinationType === "account" ? importDestinationId : null,
          card_id: importDestinationType === "card" ? importDestinationId : null,
          settled_amount: amount, settled_at: row.date, import_batch_id: batchId,
          source: "import", external_reference: row.sourceId,
        };
        const { data: transaction, error: transactionError } = await supabase.from("transactions")
          .insert(transactionInput).select("id,kind,status,amount,transaction_date,description,account_id,card_id,transfer_from_account_id,transfer_to_account_id,category_id").single();
        if (transactionError || !transaction) throw transactionError ?? new Error("Não foi possível criar um lançamento importado.");
        createdTransactionIds.push(transaction.id);
        createdTransactionRows.push(transaction as TransactionRow);
        const { error: itemError } = await supabase.from("import_items").insert({
          user_id: session.user.id, batch_id: batchId, transaction_id: transaction.id,
          destination_type: importDestinationType, destination_id: importDestinationId,
          dedupe_key: row.dedupeKey, source_reference: row.sourceId,
          snapshot: {}, result: "created",
        });
        if (itemError?.code === "23505") {
          const { error: removeError } = await supabase.from("transactions").delete()
            .eq("id", transaction.id).eq("user_id", session.user.id);
          if (removeError) throw removeError;
          createdTransactionIds.pop();
          createdTransactionRows.pop();
          ignored++;
          continue;
        }
        if (itemError) throw itemError;
        imported++;
      }
      const { error: finalizeError } = await supabase.from("import_batches").update({
        imported_count: imported + ignored, ignored_count: ignored, status: "committed",
      }).eq("id", batchId).eq("user_id", session.user.id);
      if (finalizeError) throw finalizeError;
      setTransactions((current) => [...createdTransactionRows, ...current]);
      setImportPreview([]); setImportFileName("");
      setNotice(`Importação concluída: ${imported} lançamentos criados e ${ignored} duplicados ignorados.`);
    } catch (error) {
      if (batchId) {
        await supabase.from("import_items").delete().eq("batch_id", batchId).eq("user_id", session.user.id);
        if (createdTransactionIds.length) {
          await supabase.from("transactions").delete().in("id", createdTransactionIds).eq("user_id", session.user.id);
        }
        await supabase.from("import_batches").delete().eq("id", batchId).eq("user_id", session.user.id);
      }
      setNotice(`Importação cancelada e revertida: ${errorMessage(error)}`);
    } finally { setBusy(false); }
  }

  async function createIncomeEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !session) return;
    const amount = normalizeBrlAmount(incomeAmount);
    const selectedIncomeAsset = investmentAssets.find((asset) => asset.id === incomeAssetId);
    if (!selectedIncomeAsset || !amount || !incomeReferenceDate ||
        (incomePaymentDate && incomePaymentDate < incomeReferenceDate) ||
        (["announced", "planned", "received"].includes(incomeStatus) && !incomePaymentDate) ||
        (incomeStatus === "received" && !incomeSettlementReady) ||
        (incomeStatus === "received" && !incomeDestinationAccountId) ||
        (incomeStatus === "received" && selectedIncomeAsset.currency !== "BRL")) {
      setNotice(incomeStatus === "received" && !incomeSettlementReady
        ? "A liquidação de proventos será habilitada quando a migration financeira estiver ativa no banco."
        : incomeStatus === "received" && selectedIncomeAsset?.currency === "USD"
          ? "Proventos em USD ficam registrados como previstos até existir uma conta USD e conversão cambial explícita."
          : "Confira o ativo, valor, datas e a conta de destino do recebimento.");
      return;
    }
    setBusy(true); setNotice("");
    try {
      const eventPayload = {
        user_id: session.user.id, asset_id: incomeAssetId, event_type: incomeEventType,
        reference_date: incomeReferenceDate, payment_date: incomePaymentDate || null,
        announced_amount: amount, received_amount: incomeStatus === "received" ? amount : "0.00",
        status: incomeStatus,
      };
      let data: unknown;
      let error: { message: string } | null;
      if (incomeSettlementReady) {
        const result = await supabase.from("income_events").insert({
          ...eventPayload,
          account_id: incomeStatus === "received" ? incomeDestinationAccountId : null,
          settlement_idempotency_key: incomeStatus === "received" ? crypto.randomUUID() : null,
        }).select("id,asset_id,event_type,reference_date,payment_date,announced_amount,received_amount,status,account_id,transaction_id,settlement_state").single();
        data = result.data; error = result.error;
      } else {
        const result = await supabase.from("income_events").insert(eventPayload)
          .select("id,asset_id,event_type,reference_date,payment_date,announced_amount,received_amount,status").single();
        data = result.data; error = result.error;
      }
      if (error) throw error;
      setIncomeEvents((current) => [{ ...(data as IncomeEventRow), settlement_state: (data as IncomeEventRow).settlement_state ?? "unsettled" }, ...current]);
      setIncomeAmount(""); setIncomePaymentDate(""); setIncomeDestinationAccountId("");
      setFormSheet(null); setNotice("Provento registrado no histórico da carteira.");
    } catch (error) { setNotice(errorMessage(error)); }
    finally { setBusy(false); }
  }

  function investmentErrorMessage(error: unknown): string {
    const code = error && typeof error === "object" && "code" in error ? String((error as { code?: unknown }).code ?? "") : "";
    if (code === "23505") return "Você já tem esse investimento na carteira. Para somar uma nova compra, use “Registrar operação”.";
    if (code === "42501" || code === "PGRST301") return "Sua sessão expirou. Entre novamente para salvar.";
    if (code === "23514" && isAssetClassCheckViolation(error as { code?: string; message?: string })) return "O servidor ainda não aceita este tipo de investimento. Tente de novo mais tarde.";
    if (code === "23514") return "Algum valor ficou fora do permitido. Confira os campos e tente de novo.";
    const message = errorMessage(error);
    if (/failed to fetch|network|load failed/i.test(message)) return "Sem conexão com o servidor. Verifique sua internet e tente de novo.";
    return message;
  }

  /** Cria (ou edita) um investimento; no cadastro grava também a posição inicial informada. */
  async function saveInvestment({ asset, opening, draft }: InvestmentSubmit): Promise<string | null> {
    if (!supabase || !session) return "Sua sessão expirou. Entre novamente para salvar.";
    const client = supabase;
    const userId = session.user.id;
    const assetSelect = "id,symbol,name,asset_class,currency,current_price,price_as_of,price_source,metadata";
    setBusy(true);
    try {
      if (investmentDialog?.mode === "edit") {
        const target = investmentDialog.asset;
        const { data, error } = await client.from("investment_assets")
          // Grava a classe real também na edição: linhas antigas (fixed_income + tipo nos metadados) passam à classe nova.
          .update({ symbol: asset.symbol, name: asset.name, asset_class: asset.asset_class, currency: asset.currency, metadata: asset.metadata })
          .eq("id", target.id).eq("user_id", userId).select(assetSelect).single();
        if (error) return investmentErrorMessage(error);
        setInvestmentAssets((current) => current.map((item) => item.id === target.id ? data as InvestmentAssetRow : item).sort((a, b) => a.symbol.localeCompare(b.symbol)));
        setNotice(`${asset.name} atualizado.`);
        return null;
      }

      // Mesmo ativo de mercado já cadastrado: soma a nova compra em vez de duplicar o cadastro.
      const existing = KIND_BY_ID[draft.kind].mode === "market"
        ? investmentAssets.find((item) => item.symbol === asset.symbol && effectiveKind(item) === draft.kind && item.currency === asset.currency)
        : undefined;
      let created: InvestmentAssetRow | null = existing ?? null;
      if (!created) {
        const result = await client.from("investment_assets").insert({
          user_id: userId, symbol: asset.symbol, name: asset.name, asset_class: asset.asset_class, currency: asset.currency, metadata: asset.metadata,
        }).select(assetSelect).single();
        if (result.error) return investmentErrorMessage(result.error);
        const createdAsset = result.data as InvestmentAssetRow;
        created = createdAsset;
        setInvestmentAssets((current) => [...current, createdAsset].sort((a, b) => a.symbol.localeCompare(b.symbol)));
        setInvestmentAssetId(createdAsset.id);
        setIncomeAssetId((current) => current || createdAsset.id);
      }
      if (opening) {
        const operation = existing ? { ...opening, operation_type: "buy" as const } : opening;
        const { data, error } = await client.from("investment_operations").insert({ user_id: userId, asset_id: created.id, ...operation })
          .select("id,asset_id,operation_type,operation_date,quantity,unit_price,gross_amount,fees").single();
        if (error) {
          return existing
            ? investmentErrorMessage(error)
            : `${asset.name} foi cadastrado, mas o valor não foi salvo (${investmentErrorMessage(error)}). Registre o valor em “Registrar operação”.`;
        }
        setInvestmentOperations((current) => [...current, data as InvestmentOperationRow]);
      }
      return null;
    } catch (error) {
      return investmentErrorMessage(error);
    } finally {
      setBusy(false);
    }
  }

  /** Exclui o investimento com suas operações e proventos ainda não recebidos. */
  async function deleteInvestmentAsset(asset: InvestmentAssetRow) {
    if (!supabase || !session) return;
    if (incomeEvents.some((event) => event.asset_id === asset.id && event.status === "received")) {
      setNotice("Este investimento tem proventos recebidos que já viraram lançamentos. Para preservar o histórico, ele não pode ser excluído; registre a venda para zerar a posição.");
      setConfirmDeleteAssetId(null);
      return;
    }
    setBusy(true); setNotice("");
    try {
      const userId = session.user.id;
      const pendingEvents = await supabase.from("income_events").delete().eq("user_id", userId).eq("asset_id", asset.id).neq("status", "received");
      if (pendingEvents.error) throw pendingEvents.error;
      const operations = await supabase.from("investment_operations").delete().eq("user_id", userId).eq("asset_id", asset.id);
      if (operations.error) throw operations.error;
      const removed = await supabase.from("investment_assets").delete().eq("user_id", userId).eq("id", asset.id);
      if (removed.error) throw removed.error;
      setIncomeEvents((current) => current.filter((event) => event.asset_id !== asset.id));
      setInvestmentOperations((current) => current.filter((operation) => operation.asset_id !== asset.id));
      setInvestmentAssets((current) => current.filter((item) => item.id !== asset.id));
      setInvestmentAssetId((current) => current === asset.id ? "" : current);
      setIncomeAssetId((current) => current === asset.id ? "" : current);
      setNotice(`${asset.name} foi excluído da carteira.`);
    } catch (error) { setNotice(investmentErrorMessage(error)); }
    finally { setBusy(false); setConfirmDeleteAssetId(null); }
  }

  async function deleteInvestmentOperation(operation: InvestmentOperationRow) {
    if (!supabase || !session) return;
    setBusy(true); setNotice("");
    try {
      const { error } = await supabase.from("investment_operations").delete().eq("user_id", session.user.id).eq("id", operation.id);
      if (error) throw error;
      setInvestmentOperations((current) => current.filter((item) => item.id !== operation.id));
      setNotice("Operação excluída do histórico.");
    } catch (error) { setNotice(investmentErrorMessage(error)); }
    finally { setBusy(false); }
  }

  async function updateManualInvestmentPrice(event: FormEvent<HTMLFormElement>, asset: InvestmentAssetRow) {
    event.preventDefault();
    if (!supabase || !session) return;
    const raw = normalizeManualReferencePrice(manualPriceInputs[asset.id] ?? "");
    if (raw === null) {
      setNotice("Informe um preço positivo com até 8 casas decimais.");
      return;
    }
    setBusy(true); setNotice("");
    try {
      const observedAt = new Date().toISOString();
      const { data, error } = await supabase.from("investment_assets")
        .update({ current_price: raw, price_as_of: observedAt, price_source: "manual" })
        .eq("id", asset.id).eq("user_id", session.user.id)
        .select("id,current_price,price_as_of,price_source").single();
      if (error) throw error;
      setInvestmentAssets((current) => current.map((item) => item.id === asset.id
        ? { ...item, current_price: data.current_price, price_as_of: data.price_as_of, price_source: "manual" }
        : item));
      setManualPriceInputs((current) => ({ ...current, [asset.id]: "" }));
      setNotice("Preço de referência manual atualizado. Ele não altera operações, custo médio ou alertas do Radar.");
    } catch (error) { setNotice(errorMessage(error)); }
    finally { setBusy(false); }
  }

  async function createInvestmentOperation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !session) return;
    const parsedQuantity = normalizeInvestmentQuantity(investmentQuantity);
    const quantityAtoms = parsedQuantity?.atoms ?? 0n;
    const quantity = Number(quantityAtoms) / 100_000_000;
    const quantityNormalized = parsedQuantity?.normalized ?? "0.00000000";
    const unitPrice = normalizeBrlAmount(investmentUnitPrice);
    const fees = normalizeBrlAmount(investmentFees, true);
    const asset = investmentAssets.find((item) => item.id === investmentAssetId);
    if (!asset || quantityAtoms <= 0n || quantityAtoms > 1000000000n * 100_000_000n ||
        !unitPrice || !fees || !isIsoDate(investmentDate)) {
      setNotice("Confira ativo, quantidade, preço, taxas e data da operação.");
      return;
    }
    const unitPriceCents = decimalToCents(unitPrice);
    const grossCents = (quantityAtoms * unitPriceCents + 50_000_000n) / 100_000_000n;
    const feeCents = decimalToCents(fees);
    if (grossCents <= 0n || grossCents > 99999999999999n || feeCents > 99999999999999n || (investmentOperationType === "sell" && grossCents < feeCents)) {
      setNotice("O valor bruto deve caber no limite financeiro e cobrir as taxas da operação.");
      return;
    }
    const gross = `${grossCents / 100n}.${String(grossCents % 100n).padStart(2, "0")}`;
    const currentSummary = investmentSummary(asset.id);
    if (currentSummary.error || (investmentOperationType === "sell" && quantity > currentSummary.quantity + 1e-9)) {
      setNotice(currentSummary.error ?? "A venda não pode superar a quantidade disponível na carteira.");
      return;
    }
    const net = investmentOperationType === "sell" ? grossCents - feeCents : grossCents + feeCents;
    if (net > 99999999999999n) { setNotice("O valor líquido excede o limite financeiro permitido."); return; }
    const netAmount = `${net / 100n}.${String(net % 100n).padStart(2, "0")}`;
    setBusy(true); setNotice("");
    try {
      const { data, error } = await supabase.from("investment_operations").insert({
        user_id: session.user.id, asset_id: asset.id, operation_type: investmentOperationType,
        operation_date: investmentDate, quantity: quantityNormalized,
        unit_price: unitPrice, gross_amount: gross, fees,
        net_amount: netAmount,
      }).select("id,asset_id,operation_type,operation_date,quantity,unit_price,gross_amount,fees").single();
      if (error) throw error;
      setInvestmentOperations((current) => [...current, data as InvestmentOperationRow]);
      setInvestmentQuantity(""); setInvestmentUnitPrice(""); setInvestmentFees("0,00");
      setFormSheet(null); setNotice("Operação registrada no histórico da carteira.");
    } catch (error) { setNotice(errorMessage(error)); }
    finally { setBusy(false); }
  }

  function investmentSummary(assetId: string) {
    const operations: InvestmentOperation[] = investmentOperations.filter((item) => item.asset_id === assetId).map((item) => {
      const common = { date: item.operation_date, quantity: Number(item.quantity) };
      if (item.operation_type === "opening") return { type: "opening", ...common, costCents: Number(decimalToCents(item.gross_amount) + decimalToCents(item.fees)) };
      if (item.operation_type === "buy") return { type: "buy", ...common, unitPriceCents: Number(decimalToCents(item.unit_price)), feesCents: Number(decimalToCents(item.fees)) };
      return { type: "sell", ...common, unitPriceCents: Number(decimalToCents(item.unit_price)), feesCents: Number(decimalToCents(item.fees)) };
    });
    return calculateInvestmentSummary(operations);
  }

  async function createGoal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !session) return;
    const target = normalizeBrlAmount(goalTarget);
    const monthly = normalizeBrlAmount(goalMonthly, true);
    if (!goalName.trim() || goalName.trim().length > 100 || !target || !monthly ||
        (goalTargetMonth && !isIsoMonth(goalTargetMonth))) {
      setNotice("Confira o nome, o valor da meta, a contribuição mensal e o mês desejado.");
      return;
    }
    setBusy(true); setNotice("");
    try {
      const { data, error } = await supabase.from("goals").insert({
        user_id: session.user.id, name: goalName.trim(), target_amount: target,
        monthly_contribution: monthly, target_month: goalTargetMonth ? `${goalTargetMonth}-01` : null,
      }).select("id,name,target_amount,current_amount,monthly_contribution,target_month").single();
      if (error) throw error;
      setGoals((current) => [...current, data as GoalRow]);
      setGoalName(""); setGoalTarget(""); setGoalMonthly("0,00"); setGoalTargetMonth("");
      setFormSheet(null); setNotice("Meta criada. Registre contribuições para acompanhar o progresso.");
    } catch (error) { setNotice(errorMessage(error)); }
    finally { setBusy(false); }
  }

  async function contributeToGoal(goal: GoalRow) {
    if (!supabase || !session) return;
    const amount = normalizeBrlAmount(goalContributionAmounts[goal.id] ?? "");
    if (!amount) { setNotice("Informe um valor válido para a contribuição."); return; }
    setBusy(true); setNotice("");
    try {
      const { data, error } = await supabase.rpc("add_goal_contribution", {
        p_goal_id: goal.id, p_amount: amount, p_contribution_date: todayInBrazil(),
      });
      if (error) throw error;
      const result = Array.isArray(data) ? data[0] : data;
      // O PostgREST devolve `numeric` como número JSON; aceita os dois formatos.
      if (!result || (typeof result.current_amount !== "string" && typeof result.current_amount !== "number")) throw new Error("Não foi possível confirmar o saldo atualizado da meta.");
      setGoals((current) => current.map((item) => item.id === goal.id
        ? { ...item, current_amount: String(result.current_amount) } : item));
      setGoalContributions((current) => [{ id: result.contribution_id, goal_id: goal.id, amount, contribution_date: todayInBrazil(), source: "manual", created_at: new Date().toISOString() }, ...current].slice(0, 100));
      setGoalContributionAmounts((current) => ({ ...current, [goal.id]: "" }));
      setFormSheet(null); setNotice("Contribuição registrada no histórico da meta.");
    } catch (error) { setNotice(errorMessage(error)); }
    finally { setBusy(false); }
  }

  async function createRecurrence(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !session) return;
    const amount = normalizeBrlAmount(recurrenceAmount);
    const interval = Number(recurrenceInterval);
    const weekday = Number(recurrenceWeekday);
    const monthDay = Number(recurrenceMonthDay);
    const month = Number(recurrenceMonth);
    if (!recurrenceName.trim() || recurrenceName.trim().length > 100 || !amount || !recurrenceStart ||
        (recurrenceEnd && recurrenceEnd < recurrenceStart) ||
        (recurrenceFrequency === "interval" && (!Number.isInteger(interval) || interval < 1 || interval > 366)) ||
        (recurrenceFrequency === "weekly" && (!Number.isInteger(weekday) || weekday < 0 || weekday > 6)) ||
        ((recurrenceFrequency === "monthly" || recurrenceFrequency === "yearly") && (!Number.isInteger(monthDay) || monthDay < 1 || monthDay > 31)) ||
        (recurrenceFrequency === "yearly" && (!Number.isInteger(month) || month < 1 || month > 12)) ||
        (recurrenceCardId && recurrenceKind !== "expense")) {
      setNotice("Confira nome, valor, frequência, data inicial/final e os parâmetros do calendário.");
      return;
    }
    const horizonBase = recurrenceStart > todayInBrazil() ? recurrenceStart : todayInBrazil();
    const horizon = new Date(`${horizonBase}T12:00:00.000Z`);
    horizon.setUTCFullYear(horizon.getUTCFullYear() + 10);
    const nextDate = generateOccurrences({
      id: "recurrence-preview", frequency: recurrenceFrequency, startsOn: recurrenceStart,
      endsOn: recurrenceEnd || null, intervalCount: recurrenceFrequency === "interval" ? interval : 1,
      weekday: recurrenceFrequency === "weekly" ? weekday : undefined,
      monthDay: recurrenceFrequency === "monthly" || recurrenceFrequency === "yearly" ? monthDay : undefined,
      monthOfYear: recurrenceFrequency === "yearly" ? month : undefined,
    }, todayInBrazil(), horizon.toISOString().slice(0, 10))[0];
    if (!nextDate) {
      setNotice("Esta regra não possui uma próxima ocorrência dentro do período definido.");
      return;
    }
    setBusy(true); setNotice("");
    try {
      const { data, error } = await supabase.from("recurrence_rules").insert({
        user_id: session.user.id, name: recurrenceName.trim(), kind: recurrenceKind, amount,
        frequency: recurrenceFrequency, interval_count: recurrenceFrequency === "interval" ? interval : 1,
        weekday: recurrenceFrequency === "weekly" ? weekday : null,
        month_day: recurrenceFrequency === "monthly" || recurrenceFrequency === "yearly" ? monthDay : null,
        month_of_year: recurrenceFrequency === "yearly" ? month : null,
        starts_on: recurrenceStart, ends_on: recurrenceEnd || null, next_occurrence_on: nextDate,
        category_id: recurrenceCategoryId || null, account_id: recurrenceCardId ? null : recurrenceAccountId || null,
        card_id: recurrenceCardId || null, is_active: true,
      }).select("id,name,kind,amount,frequency,interval_count,weekday,month_day,month_of_year,starts_on,ends_on,next_occurrence_on,account_id,card_id,is_active").single();
      if (error) throw error;
      setRecurrences((current) => [...current, data as RecurrenceRow].sort((a,b) => a.next_occurrence_on.localeCompare(b.next_occurrence_on)));
      setRecurrenceName(""); setRecurrenceAmount(""); setRecurrenceEnd(""); setRecurrenceCategoryId("");
      setFormSheet(null); setNotice("Regra de recorrência cadastrada. Nenhum lançamento foi criado automaticamente.");
    } catch (error) { setNotice(errorMessage(error)); }
    finally { setBusy(false); }
  }

  async function toggleRecurrence(rule: RecurrenceRow) {
    if (!supabase || !session) return;
    setBusy(true); setNotice("");
    try {
      const { data, error } = await supabase.from("recurrence_rules").update({ is_active: !rule.is_active })
        .eq("id", rule.id).eq("user_id", session.user.id)
        .select("id,name,kind,amount,frequency,interval_count,weekday,month_day,month_of_year,starts_on,ends_on,next_occurrence_on,account_id,card_id,is_active").single();
      if (error) throw error;
      setRecurrences((current) => current.map((item) => item.id === rule.id ? data as RecurrenceRow : item));
      setNotice(data.is_active ? "Recorrência reativada." : "Recorrência pausada.");
    } catch (error) { setNotice(errorMessage(error)); }
    finally { setBusy(false); }
  }

  async function registerInvoicePayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !session) return;
    const amount = normalizeBrlAmount(invoicePaymentAmount);
    const card = cards.find((item) => item.id === invoicePaymentCardId);
    const account = accounts.find((item) => item.id === invoicePaymentAccountId);
    const today = todayInBrazil();
    if (!amount || !card || !account || account.account_type === "investment" || !isIsoDate(invoiceClosingDate) ||
        !isIsoDate(invoicePaymentDate) || invoicePaymentDate > today) {
      setNotice("Selecione cartão, conta, fechamento da fatura e uma data de pagamento válida (até hoje).");
      return;
    }
    const paymentCents = Number(decimalToCents(amount));
    const existingPayments = invoicePayments.filter((item) => item.card_id === card.id && item.invoice_closing_date === invoiceClosingDate)
      .map((item) => ({ amountCents: Number(decimalToCents(item.amount)), date: item.payment_date, accountId: item.account_id }));
    const invoice = calculateInvoice(card.id, card.closing_day, card.due_day, cardInvoiceEntries, invoiceClosingDate, existingPayments, today);
    if (invoice.totalCents <= 0 || paymentCents > invoice.remainingCents) {
      setNotice(invoice.totalCents <= 0
        ? "Não encontramos compras para essa fatura e data de fechamento."
        : "O pagamento informado ultrapassa o saldo restante da fatura.");
      return;
    }
    setBusy(true); setNotice("");
    try {
      const { data, error } = await supabase.from("card_invoice_payments").insert({
        user_id: session.user.id, card_id: card.id, account_id: account.id,
        invoice_closing_date: invoiceClosingDate, amount, payment_date: invoicePaymentDate,
        description: `Pagamento da fatura · ${card.name}`,
      }).select("id,card_id,account_id,invoice_closing_date,amount,payment_date,description").single();
      if (error) throw error;
      setInvoicePayments((current) => [data as CardInvoicePaymentRow, ...current]);
      setInvoicePaymentAmount("");
      setInvoicePaymentOpenCardId(null);
      setNotice("Pagamento da fatura registrado. O saldo da conta e o limite disponível foram atualizados.");
    } catch (error) { setNotice(errorMessage(error)); }
    finally { setBusy(false); }
  }

  async function deleteInvoicePayment(payment: CardInvoicePaymentRow) {
    if (!supabase || !session || !window.confirm("Excluir este pagamento de fatura? O saldo da conta e o limite do cartão serão recalculados.")) return;
    setBusy(true); setNotice("");
    try {
      const { error } = await supabase.from("card_invoice_payments").delete()
        .eq("id", payment.id).eq("user_id", session.user.id);
      if (error) throw error;
      setInvoicePayments((current) => current.filter((item) => item.id !== payment.id));
      setNotice("Pagamento removido e saldos recalculados.");
    } catch (error) { setNotice(errorMessage(error)); }
    finally { setBusy(false); }
  }

  async function createTransaction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !session) return;
    const amount = normalizeBrlAmount(txAmount);
    const validTransfer = txKind === "transfer" && Boolean(txTransferFromId) && Boolean(txTransferToId) && txTransferFromId !== txTransferToId;
    const selectedAccount = accounts.find((account) => account.id === txAccountId);
    const isCreditExpense = txKind === "expense" && txPaymentMethod === "credit";
    const installmentCount = isCreditExpense ? Number(txInstallmentCount) : 1;
    const validInstallments = Number.isInteger(installmentCount) && installmentCount >= 1 && installmentCount <= 48;
    const accountMatchesPayment = Boolean(selectedAccount) && selectedAccount?.account_type !== "investment" &&
      (txKind !== "expense" || (txPaymentMethod === "cash"
        ? selectedAccount?.account_type === "cash"
        : selectedAccount?.account_type !== "cash"));
    const validRegular = txKind !== "transfer" && validInstallments &&
      (isCreditExpense ? Boolean(txCardId) : accountMatchesPayment) &&
      !(txCardId && !isCreditExpense);
    if (!amount || !txDescription.trim() || (!validTransfer && !validRegular) || !txDate) {
      setNotice(txKind === "transfer"
        ? "Selecione contas de origem e destino diferentes, além de descrição, valor e data."
        : "Preencha descrição, valor, data e selecione uma conta ou cartão. Cartões são usados somente para despesas.");
      return;
    }
    setBusy(true); setNotice("");
    try {
      const selectTransaction = "id,kind,status,payment_method,amount,transaction_date,description,account_id,card_id,transfer_from_account_id,transfer_to_account_id,category_id";
      const result = txKind === "transfer"
        ? await supabase.from("transactions").insert({
            user_id: session.user.id, kind: "transfer", status: txStatus, amount,
            transaction_date: txDate, description: txDescription.trim(),
            account_id: null, card_id: null, category_id: null,
            transfer_from_account_id: txTransferFromId, transfer_to_account_id: txTransferToId,
            settled_amount: txStatus === "paid" ? amount : "0.00",
            settled_at: txStatus === "paid" ? txDate : null, source: "manual",
          }).select(selectTransaction).single()
        : await supabase.from("transactions").insert({
            user_id: session.user.id, kind: txKind, status: txStatus, amount,
            transaction_date: txDate, description: txDescription.trim(),
            account_id: isCreditExpense ? null : txAccountId, card_id: isCreditExpense ? txCardId : null, category_id: txCategoryId || null,
            payment_method: txKind === "expense" ? (isCreditExpense ? "credit" : txPaymentMethod) : null,
            installment_group_id: txCardId && installmentCount > 1 ? crypto.randomUUID() : null,
            installment_number: txCardId && installmentCount > 1 ? 1 : null,
            installment_count: txCardId && installmentCount > 1 ? installmentCount : null,
            transfer_from_account_id: null, transfer_to_account_id: null,
            settled_amount: txStatus === "paid" ? amount : "0.00",
            settled_at: txStatus === "paid" ? txDate : null, source: "manual",
          }).select(selectTransaction).single();
      const { data, error } = result;
      if (error) throw error;
      setTransactions((current) => [data as TransactionRow, ...current].slice(0, 10000));
      setTxDescription(""); setTxAmount(""); setTxCategoryId(""); setTxInstallmentCount("1"); setTxPaymentMethod("pix");
      setQuickEntryOpen(false);
      setNotice(txStatus === "paid" ? "Lançamento realizado criado." : "Lançamento previsto criado.");
      await refreshBudgetSpend();
    } catch (error) { setNotice(errorMessage(error)); }
    finally { setBusy(false); }
  }

  function beginTransactionEdit(item: TransactionRow) {
    setEditingTransactionId(item.id);
    setEditDescription(item.description);
    setEditAmount(decimalToBrlInput(item.amount));
    setEditDate(item.transaction_date);
    setEditStatus(item.status === "planned" ? "planned" : "paid");
  }

  async function saveTransactionEdit(item: TransactionRow) {
    if (!supabase || !session) return;
    const amount = normalizeBrlAmount(editAmount);
    if (!amount || !editDescription.trim() || !editDate) {
      setNotice("Confira a descrição, o valor e a data do lançamento."); return;
    }
    setBusy(true); setNotice("");
    try {
      const { data, error } = await supabase.from("transactions").update({
        description: editDescription.trim(), amount, transaction_date: editDate,
        status: editStatus, settled_amount: editStatus === "paid" ? amount : "0.00",
        settled_at: editStatus === "paid" ? editDate : null,
      }).eq("id", item.id).eq("user_id", session.user.id)
        .select("id,kind,status,amount,transaction_date,description,account_id,card_id,transfer_from_account_id,transfer_to_account_id,category_id").single();
      if (error) throw error;
      setTransactions((current) => current.map((row) => row.id === item.id ? data as TransactionRow : row));
      setEditingTransactionId(null);
      setNotice("Lançamento atualizado.");
      await refreshBudgetSpend();
    } catch (error) { setNotice(errorMessage(error)); }
    finally { setBusy(false); }
  }

  async function openReceiptFile(transactionId: string) {
    if (!supabase || !session) return;
    setBusy(true); setNotice("");
    try {
      const receipt = receiptFiles.find((item) => item.transaction_id === transactionId);
      if (!receipt) throw new Error("Comprovante não encontrado para este lançamento.");
      const { data, error } = await supabase.storage.from("receipt-files").createSignedUrl(receipt.storage_path, 60);
      if (error || !data?.signedUrl) throw error ?? new Error("Não foi possível abrir o comprovante.");
      window.location.assign(data.signedUrl);
    } catch (error) { setNotice(errorMessage(error)); }
    finally { setBusy(false); }
  }

  /** Exclusões de lançamento aguardando a janela de "Desfazer" (id do lançamento → confirmação). */
  const pendingTransactionDeletes = useRef(new Map<string, { toastId: string | number; commit: () => void }>());

  /** Confirma agora todas as exclusões pendentes (ao sair da página ou da conta). */
  const flushPendingTransactionDeletes = useCallback(() => {
    for (const [id, pending] of [...pendingTransactionDeletes.current]) {
      pendingTransactionDeletes.current.delete(id);
      toast.dismiss(pending.toastId);
      pending.commit();
    }
  }, []);

  useEffect(() => {
    window.addEventListener("pagehide", flushPendingTransactionDeletes);
    return () => { window.removeEventListener("pagehide", flushPendingTransactionDeletes); flushPendingTransactionDeletes(); };
  }, [flushPendingTransactionDeletes]);

  /** Remove o lançamento (e o comprovante) no servidor; em caso de erro, devolve a linha à lista. */
  async function commitTransactionDelete(item: TransactionRow, restore: () => void) {
    if (!supabase || !session) { restore(); return; }
    try {
      const receipt = receiptFiles.find((file) => file.transaction_id === item.id);
      if (receipt) {
        const { error: storageError } = await supabase.storage.from("receipt-files").remove([receipt.storage_path]);
        if (storageError) throw storageError;
      }
      const { error } = await supabase.from("transactions").delete()
        .eq("id", item.id).eq("user_id", session.user.id);
      if (error) {
        if (receipt) {
          await supabase.from("receipt_files").delete().eq("id", receipt.id).eq("user_id", session.user.id);
          setReceiptFiles((current) => current.filter((file) => file.id !== receipt.id));
          throw new Error("O comprovante foi removido, mas o lançamento permaneceu. Tente excluir novamente.");
        }
        throw error;
      }
      setReceiptFiles((current) => current.filter((file) => file.transaction_id !== item.id));
      await refreshBudgetSpend();
    } catch (error) {
      restore();
      setNotice(errorMessage(error));
    }
  }

  /** Exclui com "Desfazer" (5 s): some da lista na hora e só é apagado no servidor quando o aviso expira. */
  function deleteTransaction(item: TransactionRow) {
    if (!supabase || !session || pendingTransactionDeletes.current.has(item.id)) return;
    setNotice("");
    const index = transactions.findIndex((row) => row.id === item.id);
    const restore = () => setTransactions((current) => {
      if (current.some((row) => row.id === item.id)) return current;
      const next = [...current];
      next.splice(Math.min(Math.max(index, 0), next.length), 0, item);
      return next;
    });
    setTransactions((current) => current.filter((row) => row.id !== item.id));
    if (editingTransactionId === item.id) setEditingTransactionId(null);
    if (expandedTransactionId === item.id) setExpandedTransactionId(null);
    const hasReceipt = receiptFiles.some((file) => file.transaction_id === item.id);
    const commit = () => { void commitTransactionDelete(item, restore); };
    const toastId = toastWithUndo({
      message: hasReceipt ? "Lançamento e comprovante excluídos" : "Lançamento excluído",
      description: item.description,
      onUndo: () => { pendingTransactionDeletes.current.delete(item.id); restore(); },
      onCommit: () => {
        // Já confirmado pelo flush (pagehide/saída)? Não repete.
        if (!pendingTransactionDeletes.current.delete(item.id)) return;
        commit();
      },
    });
    pendingTransactionDeletes.current.set(item.id, { toastId, commit });
  }

  function patchReceiptDraft<K extends keyof ReceiptDraft>(key: K, value: ReceiptDraft[K]) {
    setReceiptDraft((current) => current ? { ...current, [key]: value } : current);
  }

  async function askAssistant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !assistantConsent || assistantQuestion.trim().length < 2) {
      setNotice("Leia e aceite o envio dos dados à IA antes de continuar."); return;
    }
    setBusy(true); setAssistantAnswer(""); setAssistantConsent(false); setNotice("");
    try {
      const facts = {
        "lancamentos recentes": transactions.slice(0, 20).map((item) => ({
          tipo: item.kind, situacao: item.status, valor: item.amount,
          data: item.transaction_date, descricao: item.description,
        })),
      };
      const { data, error } = await supabase.functions.invoke("assistente", {
        body: { consent: true, question: assistantQuestion.trim(), facts, history: [] },
      });
      if (error) throw error;
      setAssistantAnswer(data?.data?.answer ?? "Não foi possível obter uma resposta.");
    } catch (error) { setNotice(errorMessage(error)); }
    finally { setBusy(false); }
  }

  async function readReceipt(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !receiptFile || !receiptConsent) {
      setNotice("Selecione um comprovante e confirme o envio à IA."); return;
    }
    const supported = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
    if (!supported.includes(receiptFile.type) || receiptFile.size > 5 * 1024 * 1024) {
      setNotice("Envie PDF, JPEG, PNG ou WEBP de até 5 MB."); return;
    }
    setBusy(true); setReceiptDraft(null); setReceiptConsent(false); setNotice("");
    try {
      const bytes = new Uint8Array(await receiptFile.arrayBuffer());
      let binary = "";
      for (let offset = 0; offset < bytes.length; offset += 0x8000) {
        binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
      }
      const { data, error } = await supabase.functions.invoke("ler-comprovante", {
        body: { consent: true, file_base64: btoa(binary), mime_type: receiptFile.type },
      });
      if (error) throw error;
      const draft = data?.data?.draft as ReceiptDraft | null;
      if (draft) setReceiptDraft({ ...draft, amount: receiptAmountToBrlInput(draft.amount) });
      else setNotice(data?.data?.message ?? "Não foi possível extrair os dados. Faça o lançamento manualmente.");
    } catch (error) { setNotice(errorMessage(error)); }
    finally { setBusy(false); }
  }

  async function confirmReceiptDraft() {
    if (!supabase || !session || !receiptDraft?.sufficient || !receiptDraft.amount ||
        !receiptDraft.date || !receiptDraft.kind || !receiptDraft.description || !receiptAccountId || !receiptFile) return;
    if (receiptDraft.installment_count && receiptDraft.installment_count > 1) {
      setNotice("Este comprovante indica compra parcelada. O lançamento parcelado precisa ser cadastrado manualmente nesta versão.");
      return;
    }
    if (receiptFile.size <= 0 || receiptFile.size > 5 * 1024 * 1024 ||
        !["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(receiptFile.type)) {
      setNotice("O arquivo do comprovante não é válido ou excede 5 MB.");
      return;
    }
    const amount = normalizeBrlAmount(receiptDraft.amount);
    if (!amount) { setNotice("O valor extraído precisa ser revisado."); return; }
    setBusy(true); setNotice("");
    const transactionId = crypto.randomUUID();
    let storagePath: string | null = null;
    let transactionCreated = false;
    try {
      let categoryId: string | null = null;
      if (receiptDraft.category) {
        const { data: category, error: categoryError } = await supabase.from("categories")
          .select("id").eq("user_id", session.user.id).eq("kind", receiptDraft.kind)
          .ilike("name", receiptDraft.category).maybeSingle();
        if (categoryError) throw categoryError;
        categoryId = category?.id ?? null;
      }
      let cardId: string | null = null;
      if (receiptDraft.card_last_four) {
        const { data: matchedCards, error: cardError } = await supabase.from("cards")
          .select("id").eq("user_id", session.user.id).eq("is_archived", false)
          .eq("last_four", receiptDraft.card_last_four);
        if (cardError) throw cardError;
        if (matchedCards?.length === 1) cardId = matchedCards[0].id;
      }
      const { data, error } = await supabase.from("transactions").insert({
        id: transactionId, user_id: session.user.id, kind: receiptDraft.kind, status: "paid",
        amount, transaction_date: receiptDraft.date, description: receiptDraft.description,
        category_id: categoryId, account_id: cardId ? null : receiptAccountId,
        card_id: cardId, payment_method: receiptDraft.payment_method,
        settled_amount: amount, settled_at: receiptDraft.date, source: "receipt",
      }).select("id,kind,status,amount,transaction_date,description,account_id,card_id,transfer_from_account_id,transfer_to_account_id,category_id").single();
      if (error || !data) throw error ?? new Error("Não foi possível criar o lançamento.");
      transactionCreated = true;

      const extension = receiptFile.type === "image/jpeg" ? "jpg" :
        receiptFile.type === "image/png" ? "png" :
        receiptFile.type === "image/webp" ? "webp" : "pdf";
      storagePath = `${session.user.id}/${transactionId}/${crypto.randomUUID()}.${extension}`;
      const bytes = await receiptFile.arrayBuffer();
      const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
      const sha256 = [...digest].map((byte) => byte.toString(16).padStart(2, "0")).join("");
      const { error: uploadError } = await supabase.storage.from("receipt-files").upload(storagePath, receiptFile, {
        contentType: receiptFile.type, cacheControl: "0", upsert: false,
      });
      if (uploadError) throw uploadError;

      const { data: receiptRow, error: receiptError } = await supabase.from("receipt_files").insert({
        user_id: session.user.id, transaction_id: transactionId, storage_path: storagePath,
        mime_type: receiptFile.type, byte_size: receiptFile.size, sha256,
      }).select("id,transaction_id,storage_path,mime_type,byte_size,created_at").single();
      if (receiptError || !receiptRow) throw receiptError ?? new Error("Não foi possível vincular o comprovante ao lançamento.");

      await refreshBudgetSpend();
      setReceiptFiles((current) => [receiptRow as ReceiptFileRow, ...current].slice(0, 100));
      setTransactions((current) => [data as TransactionRow, ...current].slice(0, 10000));
      setReceiptDraft(null); setReceiptFile(null); setReceiptConsent(false);
      setNotice("Lançamento confirmado e comprovante armazenado com acesso privado.");
    } catch (error) {
      let cleanupFailed = false;
      if (storagePath) {
        const { error: removeError } = await supabase.storage.from("receipt-files").remove([storagePath]);
        if (removeError) cleanupFailed = true;
      }
      if (transactionCreated) {
        const { error: deleteError } = await supabase.from("transactions").delete()
          .eq("id", transactionId).eq("user_id", session.user.id);
        if (deleteError) cleanupFailed = true;
      }
      setNotice(cleanupFailed
        ? `A gravação do comprovante falhou e a limpeza automática precisa de revisão: ${errorMessage(error)}`
        : `Lançamento não confirmado; os dados parciais foram revertidos. ${errorMessage(error)}`);
    } finally { setBusy(false); }
  }

  async function createAlert(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    const value = condition === "daily_drop"
      ? Number(threshold.trim().replace(",", "."))
      : Number(parseBrlAmount(threshold) ?? Number.NaN);
    if (!Number.isFinite(value) || value <= 0 || (condition === "daily_drop" && value > 100) || !symbol.trim()) {
      setNotice(condition === "daily_drop" ? "Informe o ativo e uma queda entre 0,01% e 100%." : "Informe o ativo e um valor de preço válido.");
      return;
    }
    setBusy(true); setNotice("");
    try {
      const { data, error } = await supabase.functions.invoke("radar-alertas", {
        body: { action: "criar", asset_class: assetClass, symbol: symbol.trim().toUpperCase(),
          condition_type: condition, threshold: value },
      });
      if (error) throw error;
      setAlerts((current) => [data.data as RadarAlert, ...current]);
      setSymbol(""); setThreshold("");
      setFormSheet(null); setNotice("Alerta criado.");
    } catch (error) { setNotice(errorMessage(error)); }
    finally { setBusy(false); }
  }

  async function changeAlert(alert: RadarAlert, action: "ativar" | "desativar" | "excluir") {
    if (!supabase) return;
    setBusy(true); setNotice("");
    try {
      const { data, error } = await supabase.functions.invoke("radar-alertas", {
        body: { action, id: alert.id },
      });
      if (error) throw error;
      if (action === "excluir") setAlerts((current) => current.filter((item) => item.id !== alert.id));
      else setAlerts((current) => current.map((item) => item.id === alert.id
        ? { ...item, ...data.data } : item));
    } catch (error) { setNotice(errorMessage(error)); }
    finally { setBusy(false); }
  }

  const metadataName = session?.user.user_metadata && typeof session.user.user_metadata === "object"
    ? String((session.user.user_metadata as Record<string, unknown>).display_name ?? (session.user.user_metadata as Record<string, unknown>).name ?? "")
    : "";
  const userDisplayName = (profile?.display_name || metadataName || "").trim();
  const moduleNotice = (...modules: OptionalModule[]) => moduleUnavailable(...modules)
    ? <p className="module-notice" role="status"><span>{optionalModuleHint(modules.find((module) => unavailableModules.includes(module)) ?? modules[0])}</span><button type="button" className="link-button" onClick={retryLoad}>Tentar novamente</button></p>
    : null;
  const firstName = userDisplayName.split(/\s+/)[0];
  const greetingHour = Number(new Intl.DateTimeFormat("pt-BR", { hour: "numeric", hour12: false, timeZone: "America/Sao_Paulo" }).format(new Date()));
  const greeting = greetingHour < 12 ? "Bom dia" : greetingHour < 18 ? "Boa tarde" : "Boa noite";
  const investedTotals = investmentAssets.reduce((sum, asset) => {
    const summary = investmentSummary(asset.id);
    const currentPrice = asset.current_price == null ? null : Number(asset.current_price);
    const amount = summary.quantity > 0 ? (currentPrice != null && currentPrice > 0 ? currentPrice * summary.quantity : Number(summary.costBasisCents) / 100) : 0;
    if (asset.currency === "USD") sum.usd += amount; else sum.brl += amount;
    return sum;
  }, { brl: 0, usd: 0 });
  const investedBrl = financialSummary?.investment_reference_brl == null ? investedTotals.brl : Number(financialSummary.investment_reference_brl);
  const investedUsd = financialSummary?.investment_reference_usd == null ? investedTotals.usd : Number(financialSummary.investment_reference_usd);
  const receiptTransactionIds = useMemo(() => new Set(receiptFiles.map((file) => file.transaction_id)), [receiptFiles]);
  const navigate = (item: NavDestination) => { setDrawerOpen(false); goTo(item.tab, item.view ? { view: item.view } : {}); };
  const openInvestmentForm = (kind: InvestmentKind | null = null) => setInvestmentDialog({ mode: "create", kind });
  const openFixedIncomeForm = () => openInvestmentForm("fixed_income");
  /** Linha de preço atual e distância até o gatilho de um alerta do Radar. */
  const radarPriceStatus = (alert: RadarAlert) => {
    const status = alertPriceStatus(alert, investmentAssets);
    if (status.currentPrice === null || !status.asset) {
      return <small className="text-caption text-muted-foreground">{status.noDistanceReason === "no-asset" ? "Sem ativo correspondente na carteira — cadastre o ativo para acompanhar o preço atual e a distância até o gatilho." : "Sem preço de referência na carteira — atualize o preço do ativo para acompanhar a distância até o gatilho."}</small>;
    }
    const price = new Intl.NumberFormat("pt-BR", { style: "currency", currency: status.asset.currency, minimumFractionDigits: 2, maximumFractionDigits: 8 }).format(status.currentPrice);
    const source = status.priceSource === "brapi.dev" ? " · brapi.dev" : status.priceSource === "manual" ? " · informado manualmente" : "";
    const distance = status.distance;
    let distanceText = "";
    if (distance) {
      const value = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(distance.value);
      const percent = distance.percent.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
      distanceText = distance.state === "triggered"
        ? distance.direction === "above" ? ` · acima do gatilho em ${value} (${percent}%)` : ` · abaixo do gatilho em ${value} (${percent}%)`
        : ` · faltam ${value} (${percent}%) para atingir`;
    } else if (status.noDistanceReason === "daily-drop") distanceText = " · a distância depende da variação do dia";
    else if (status.noDistanceReason === "foreign-currency") distanceText = " · gatilho em reais; sem conversão de moeda";
    return <small className="text-caption text-muted-foreground tabular-nums">Preço atual: {price}{source}{distanceText}</small>;
  };

  const assetActions = (asset: InvestmentAssetRow) => <InvestmentAssetActions
    asset={asset}
    operations={investmentOperations}
    busy={busy}
    confirmingDelete={confirmDeleteAssetId === asset.id}
    onEdit={() => setInvestmentDialog({ mode: "edit", asset })}
    onAskDelete={() => setConfirmDeleteAssetId(asset.id)}
    onCancelDelete={() => setConfirmDeleteAssetId(null)}
    onConfirmDelete={() => void deleteInvestmentAsset(asset)}
    onDeleteOperation={(operation) => void deleteInvestmentOperation(operation)}
  />;

  const txMerchant = txKind === "transfer" ? null : detectMerchant(txDescription);
  const txSuggestedCategory = txMerchant?.categoryHint ? categories.find((category) => category.kind === txKind && category.name === txMerchant.categoryHint) ?? null : null;
  const transactionForm = (
              <FormGrid className="transaction-form" onSubmit={(event) => void createTransaction(event)}>
                <div className="wide-field grid min-w-0 gap-1.5">
                  <label htmlFor="tx-description">Descrição</label>
                  <div className="tx-description-control relative flex items-center">
                    {txMerchant && <img className="brand-tile merchant-logo absolute left-2 animate-pop-in motion-reduce:animate-none" src={txMerchant.logoPath} alt="" aria-hidden="true" width={28} height={28} />}
                    <input id="tx-description" className={txMerchant ? "pl-[46px]" : undefined} value={txDescription} onChange={(event) => setTxDescription(event.target.value)} maxLength={240} placeholder="Ex.: Uber, iFood, Mercado" autoComplete="off" required aria-describedby={txMerchant ? "tx-merchant-hint" : undefined} />
                  </div>
                  {txMerchant && <p className="tx-merchant-hint flex flex-wrap items-center justify-between gap-2 text-caption text-muted-foreground" id="tx-merchant-hint" role="status"><span>Reconhecido: <strong className="text-foreground">{txMerchant.name}</strong></span>{txSuggestedCategory && txSuggestedCategory.id !== txCategoryId && <Button variant="link" className="min-h-11" onClick={() => setTxCategoryId(txSuggestedCategory.id)}>Usar categoria “{txSuggestedCategory.name}”</Button>}</p>}
                </div>

                <label>Tipo de lançamento<select value={txKind} onChange={(event) => { const nextKind = event.target.value as "income" | "expense" | "transfer"; setTxKind(nextKind); setTxCategoryId(""); setTxCardId(""); setTxPaymentMethod("pix"); }}><option value="expense">Despesa</option><option value="income">Receita</option><option value="transfer">Transferência / aporte / resgate</option></select></label>
                <label>Situação<select value={txStatus} onChange={(event) => setTxStatus(event.target.value as "paid" | "planned")}><option value="paid">Realizado</option><option value="planned">Previsto</option></select></label>
                <label>Valor (R$)<input className="tabular-nums" inputMode="decimal" value={txAmount} onChange={(event) => setTxAmount(formatBrlInput(event.target.value))} placeholder="0,00" required /></label>
                <DatePicker label="Data" value={txDate} onChange={(value) => setTxDate(value)} required />
                {txKind === "transfer" ? <>
                  <label>Conta de origem<select value={txTransferFromId} onChange={(event) => setTxTransferFromId(event.target.value)} required><option value="">Selecione</option>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></label>
                  <label>Conta de destino<select value={txTransferToId} onChange={(event) => setTxTransferToId(event.target.value)} required><option value="">Selecione</option>{accounts.filter((account) => account.id !== txTransferFromId).map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></label>
                </> : <>
                  {txKind === "expense" && <label>Como pagou?<select value={txPaymentMethod} onChange={(event) => { const method = event.target.value as "pix" | "debit" | "cash" | "credit"; setTxPaymentMethod(method); setTxAccountId(""); setTxCardId(""); setTxInstallmentCount("1"); }}><option value="pix">PIX</option><option value="debit">Débito</option><option value="cash">Dinheiro físico</option><option value="credit">Cartão de crédito</option></select></label>}
                  {!(txKind === "expense" && txPaymentMethod === "credit") && <label>Conta<select value={txAccountId} onChange={(event) => setTxAccountId(event.target.value)}><option value="">Selecione a conta</option>{accounts.filter((account) => account.account_type !== "investment" && (txKind !== "expense" || (txPaymentMethod === "cash" ? account.account_type === "cash" : account.account_type !== "cash"))).map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></label>}
                  {txKind === "expense" && txPaymentMethod === "credit" && <label>Cartão de crédito<select value={txCardId} onChange={(event) => setTxCardId(event.target.value)} required><option value="">Selecione o cartão</option>{cards.map((card) => <option key={card.id} value={card.id}>{card.name} · final {card.last_four}</option>)}</select></label>}
                  {txKind === "expense" && txPaymentMethod === "credit" && txCardId && <label>Parcelamento<select value={txInstallmentCount} onChange={(event) => setTxInstallmentCount(event.target.value)}>{Array.from({ length: 48 }, (_, index) => index + 1).map((count) => <option key={count} value={count}>{count === 1 ? "À vista" : `${count}x`}</option>)}</select></label>}
                  <CategoryCombobox {...categoryPickerProps} className="wide-field" label="Categoria" kind={txKind === "income" ? "income" : "expense"} value={txCategoryId} onChange={setTxCategoryId} />
                </>}
                <FormSubmit disabled={busy || (txKind === "expense" && txPaymentMethod === "credit" ? cards.length === 0 : txKind === "transfer" ? accounts.length < 2 : !accounts.some((account) => account.account_type !== "investment"))}>Salvar lançamento</FormSubmit>
              </FormGrid>
  );

  return (
    <main className="app-shell" data-theme={theme} data-balances-hidden={balancesHidden ? "true" : "false"}>
      <TooltipProvider delayDuration={200}>
      <div className={"app-frame" + (signedIn ? " is-authenticated" : "")}>
        {!signedIn ? (
          <WelcomeScreen
            supabaseConfigured={Boolean(supabase)}
            authReady={authReady}
            authMode={authMode}
            onAuthModeChange={(mode) => { setAuthMode(mode); setNotice(""); }}
            email={email}
            onEmailChange={setEmail}
            password={password}
            onPasswordChange={setPassword}
            displayName={displayName}
            onDisplayNameChange={setDisplayName}
            showPassword={showPassword}
            onToggleShowPassword={() => setShowPassword((value) => !value)}
            busy={busy}
            notice={notice}
            onSubmit={(event) => void handleAuth(event)}
            onGoogleSignIn={() => void handleGoogleSignIn()}
          />
        ) : (<>
          <Sidebar activeTab={activeTab} gastosView={gastosView} onNavigate={navigate} userName={userDisplayName} userEmail={session?.user.email} open={drawerOpen} onOpenChange={setDrawerOpen} />
          <div className="app-main min-w-0 lg:ml-(--sidebar-width)">
          <MobileHeader
            title={screenTitle(activeTab, gastosView)}
            subtitle={activeTab === "inicio" ? `${greeting}${firstName ? ", " + firstName : ""}` : undefined}
            description={screenDescription(activeTab, gastosView)}
            alertsLabel={`Radar e notificações: ${alerts.length} alertas`}
            hasActiveAlerts={enabledAlerts > 0}
            balancesHidden={balancesHidden}
            onToggleBalances={() => setBalancesHidden((hidden) => !hidden)}
            onOpenAlerts={() => goTo("patrimonio", { anchor: "patrimonio-radar" })}
            onQuickAdd={() => { setQuickEntryStep("choose"); setQuickEntryOpen(true); }}
            menuOpen={drawerOpen}
            onOpenMenu={() => setDrawerOpen(true)}
          />
          <section className="dashboard grid min-w-0 gap-4 safe-px pt-4 pb-[calc(env(safe-area-inset-bottom,0px)+48px)] md:px-6 lg:mx-auto lg:w-full lg:max-w-[calc(var(--content-width)+64px)] lg:gap-5 lg:px-8 lg:pt-5 lg:pb-8" aria-labelledby="screen-title">
            {activeTab === "inicio" && <DashboardOverview
              loading={!dataLoaded}
              balancesHidden={balancesHidden}
              currentDate={currentBudgetDate}
              accounts={accounts}
              accountBalances={accountBalances}
              cards={cards}
              cardCommittedAmounts={cardCommittedAmounts}
              transactions={transactions}
              categories={categories}
              goals={goals}
              budgets={budgets}
              budgetSpend={budgetSpend}
              onOpenBudgets={() => goTo("gastos", { view: "planejar" })}
              investedBrl={investedBrl}
              investedUsd={investedUsd}
              onNewTransaction={openTransactionForm}
              onOpenTransactions={() => goTo("gastos", { view: "lancamentos" })}
              onOpenAccounts={() => goTo("gastos", { view: "contas" })}
              onOpenInvestments={() => goTo("patrimonio")}
              onOpenGoals={() => goTo("planejamento")}
              onOpenReports={() => goTo("relatorios")}
            />}
            <section className="panel privacy-panel grid min-w-0 content-start gap-4 rounded-card border border-border-soft bg-card shadow-surface p-4 lg:p-6" hidden={activeTab !== "conta"} id="conta" aria-labelledby="privacy-title">
              <header className="grid gap-1"><span className="text-caption font-semibold tracking-wide text-primary uppercase">Privacidade e controle</span><h2 id="privacy-title" className="m-0 text-section font-semibold tracking-tight text-foreground">Seus dados e sua conta</h2><p className="m-0 text-[13px] text-muted-foreground">Exporte uma cópia dos seus dados ou solicite a exclusão permanente da conta e dos comprovantes privados.</p></header>
              <div className="account-profile-card flex min-w-0 items-center gap-3 rounded-card border border-border-soft bg-background p-4">
                <span className="account-avatar grid size-12 shrink-0 place-items-center rounded-full bg-primary-soft text-base font-bold text-primary-on-soft" aria-hidden="true">{(profile?.display_name || session?.user.email || "GV").split(/\s+/).map((part) => part[0]).join("").slice(0,2).toUpperCase()}</span>
                <span className="grid min-w-0 gap-0.5"><strong className="truncate text-body font-semibold text-foreground">{profile?.display_name || "Minha conta"}</strong><small className="truncate text-caption text-muted-foreground">{session?.user.email}</small></span>
              </div>
              <div className="account-menu-list grid overflow-hidden rounded-card border border-border-soft bg-background">
                <button type="button" className="flex min-h-16 w-full min-w-0 cursor-pointer items-center gap-3 border-0 border-t border-border bg-transparent px-4 py-3 text-left text-inherit transition-colors duration-150 first:border-t-0 hover:bg-accent" onClick={() => goTo("gastos", { view: "conexoes" })}><span className="account-menu-icon grid size-9 shrink-0 place-items-center rounded-control bg-primary-soft text-primary" aria-hidden="true"><Plug size={18} strokeWidth={1.75} /></span><span className="grid min-w-0 flex-1 gap-0.5"><strong className="truncate text-body font-medium text-foreground">Conexões</strong><small className="truncate text-caption text-muted-foreground">WhatsApp e notificações, quando configurados</small></span><ChevronRight size={18} strokeWidth={1.75} className="shrink-0 text-subtle" aria-hidden="true" /></button>
                <button type="button" className="flex min-h-16 w-full min-w-0 cursor-pointer items-center gap-3 border-0 border-t border-border bg-transparent px-4 py-3 text-left text-inherit transition-colors duration-150 first:border-t-0 hover:bg-accent" onClick={() => void toggleTheme()}><span className="account-menu-icon grid size-9 shrink-0 place-items-center rounded-control bg-secondary-soft text-secondary-text" aria-hidden="true"><Palette size={18} strokeWidth={1.75} /></span><span className="grid min-w-0 flex-1 gap-0.5"><strong className="truncate text-body font-medium text-foreground">Personalização</strong><small className="truncate text-caption text-muted-foreground">Tema {theme === "dark" ? "escuro" : "claro"} · tocar para trocar</small></span><ChevronRight size={18} strokeWidth={1.75} className="shrink-0 text-subtle" aria-hidden="true" /></button>
                <button type="button" className="flex min-h-16 w-full min-w-0 cursor-pointer items-center gap-3 border-0 border-t border-border bg-transparent px-4 py-3 text-left text-inherit transition-colors duration-150 first:border-t-0 hover:bg-accent" onClick={() => goTo("planejamento")}><span className="account-menu-icon grid size-9 shrink-0 place-items-center rounded-control bg-secondary-soft text-secondary-text" aria-hidden="true"><Target size={18} strokeWidth={1.75} /></span><span className="grid min-w-0 flex-1 gap-0.5"><strong className="truncate text-body font-medium text-foreground">Metas e planejamento</strong><small className="truncate text-caption text-muted-foreground">Objetivos e valores a receber</small></span><ChevronRight size={18} strokeWidth={1.75} className="shrink-0 text-subtle" aria-hidden="true" /></button>
                <button type="button" className="flex min-h-16 w-full min-w-0 cursor-pointer items-center gap-3 border-0 border-t border-border bg-transparent px-4 py-3 text-left text-inherit transition-colors duration-150 first:border-t-0 hover:bg-accent" onClick={() => goTo("relatorios")}><span className="account-menu-icon grid size-9 shrink-0 place-items-center rounded-control bg-primary-soft text-primary" aria-hidden="true"><BarChart3 size={18} strokeWidth={1.75} /></span><span className="grid min-w-0 flex-1 gap-0.5"><strong className="truncate text-body font-medium text-foreground">Relatórios</strong><small className="truncate text-caption text-muted-foreground">Acompanhamento financeiro</small></span><ChevronRight size={18} strokeWidth={1.75} className="shrink-0 text-subtle" aria-hidden="true" /></button>
              </div>
              {recoveryMode && <form className="recovery-form grid gap-3 rounded-card border border-primary/40 bg-primary-soft/40 p-4" onSubmit={(event) => void updatePassword(event)}><strong className="text-body font-semibold text-foreground">Defina sua nova senha</strong><label>Nova senha<input type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} minLength={8} autoComplete="new-password" required /></label><Button variant="primary" type="submit" className="min-h-11 justify-self-start lg:min-h-10" disabled={busy}>Salvar nova senha</Button></form>}
              <nav className="section-jump -mx-4 flex gap-2 overflow-x-auto px-4 py-0.5 [scrollbar-width:none] lg:mx-0 lg:px-0 [&>a]:inline-flex [&>a]:min-h-9 [&>a]:shrink-0 [&>a]:items-center [&>a]:rounded-pill [&>a]:border [&>a]:border-border [&>a]:bg-card [&>a]:px-3.5 [&>a]:text-[13px] [&>a]:font-medium [&>a]:whitespace-nowrap [&>a]:text-muted-foreground [&>a]:no-underline [&>a]:transition-colors [&>a:hover]:border-ring [&>a:hover]:text-foreground" aria-label="Atalhos da área da conta"><a href="#conta-assistente">Assistente</a><a href="#conta-comprovante">Ler comprovante</a><a href="#conta-proximos-passos">Próximos recursos</a></nav>
              <Disclosure className="account-data-details" summary={<><ShieldCheck size={18} strokeWidth={1.75} aria-hidden="true" /> Dados, backup e privacidade</>}>
              <div className="privacy-actions grid gap-3 sm:max-w-md">
                <Button variant="secondary" icon={Download} className="min-h-11 justify-self-start lg:min-h-10" onClick={() => void exportPersonalData()} disabled={busy}>Exportar meus dados (JSON)</Button>
                <label>Para excluir, digite EXCLUIR_CONTA
                  <input value={deleteConfirmText} onChange={(event) => setDeleteConfirmText(event.target.value)} autoComplete="off" spellCheck={false} placeholder="EXCLUIR_CONTA" />
                </label>
                <label>Confirme sua senha atual
                  <input type="password" value={deleteAccountPassword} onChange={(event) => setDeleteAccountPassword(event.target.value)} autoComplete="current-password" placeholder="Senha da conta" />
                </label>
                <Button variant="destructive" icon={Trash2} className="min-h-11 justify-self-start lg:min-h-10" onClick={() => void deletePersonalAccount()} disabled={busy || deleteConfirmText !== "EXCLUIR_CONTA" || !deleteAccountPassword}>Excluir minha conta permanentemente</Button>
              </div>
              <p className="helper-text m-0">A exportação inclui metadados dos comprovantes; os arquivos podem ser abertos individualmente no histórico. A exclusão exige autenticação recente (últimos 15 minutos), remove comprovantes do Storage e apaga os dados vinculados à conta. Essa ação não pode ser desfeita.</p>
              </Disclosure>
              <ResetDataSection busy={busy} onExport={() => void exportPersonalData()} onReset={resetPersonalData} />
              <Button variant="danger" icon={LogOut} className="account-signout-button min-h-11 w-full lg:min-h-10" onClick={() => void handleSignOut()} disabled={busy}>Sair da conta</Button>
            </section>
            <section className="panel" id="patrimonio" hidden={activeTab !== "patrimonio"} aria-labelledby="radar-title">
              <h2 id="radar-title" className="sr-only">Patrimônio e investimentos</h2>
              <FixedIncomeHub
                assets={investmentAssets}
                incomeEvents={incomeEvents}
                investmentSummary={investmentSummary}
                manualPriceInputs={manualPriceInputs}
                onManualPriceChange={(assetId, value) => setManualPriceInputs((current) => ({ ...current, [assetId]: value }))}
                onUpdateReference={(event, asset) => void updateManualInvestmentPrice(event, asset)}
                onAddTitle={openFixedIncomeForm}
                renderActions={assetActions}
                busy={busy}
              />
              {signedIn && supabase && session && <IncomeGoalsPanel
                key={`income-goals-${dataResetVersion}`}
                client={supabase}
                userId={session.user.id}
                assets={investmentAssets}
                operations={investmentOperations}
                events={incomeEvents}
                today={todayInBrazil()}
                onOpenPlanning={() => goTo("planejamento")}
              />}
              <nav className="section-jump -mx-4 flex gap-2 overflow-x-auto px-4 py-0.5 [scrollbar-width:none] lg:mx-0 lg:px-0 [&>a]:inline-flex [&>a]:min-h-9 [&>a]:shrink-0 [&>a]:items-center [&>a]:rounded-pill [&>a]:border [&>a]:border-border [&>a]:bg-card [&>a]:px-3.5 [&>a]:text-[13px] [&>a]:font-medium [&>a]:whitespace-nowrap [&>a]:text-muted-foreground [&>a]:no-underline [&>a]:transition-colors [&>a:hover]:border-ring [&>a:hover]:text-foreground" aria-label="Atalhos do patrimônio">
                <a href="#metas-rendimentos">Metas de renda</a><a href="#patrimonio-radar">Radar</a><a href="#patrimonio-investimentos">Carteira</a><a href="#patrimonio-proventos">Proventos</a>
              </nav>
              <section className="subpanel grid min-w-0 content-start gap-4 rounded-card border border-border-soft bg-card shadow-surface p-4 lg:p-6" id="patrimonio-investimentos" aria-labelledby="investments-title">
                <SectionHeader title={<><span className="sm:hidden">Carteira</span><span className="hidden sm:inline">Carteira de investimentos</span></>} titleId="investments-title" icon={TrendingUp} caption={`${investmentAssets.length} ${investmentAssets.length === 1 ? "investimento" : "investimentos"}`}
                  action={<Button variant="primary" icon={Plus} aria-label="Adicionar investimento" className="min-h-11 lg:min-h-10" onClick={() => openInvestmentForm()}><span className="sm:hidden" aria-hidden="true">Adicionar</span><span className="hidden sm:inline">Adicionar investimento</span></Button>} />
                {investmentAssets.length > 0 && <PortfolioAllocation assets={investmentAssets} investmentSummary={investmentSummary} />}
                {investmentAssets.length > 0 && <FormSheet {...sheet("operation")} label="Registrar operação" title="Registrar operação"><FormGrid onSubmit={(event) => void createInvestmentOperation(event)}>
                  <label>Ativo<select value={investmentAssetId} onChange={(event) => { const id = event.target.value; setInvestmentAssetId(id); const selected = investmentAssets.find((asset) => asset.id === id); if (selected?.current_price != null) setInvestmentUnitPrice(decimalToBrlInput(selected.current_price)); }} required>{investmentAssets.map((asset) => <option key={asset.id} value={asset.id}>{asset.symbol} · {asset.name}</option>)}</select></label>
                  <label>Operação<select value={investmentOperationType} onChange={(event) => setInvestmentOperationType(event.target.value as "opening" | "buy" | "sell")}><option value="buy">Compra</option><option value="sell">Venda</option><option value="opening">Posição inicial</option></select></label>
                  <label>{(() => { const selected = investmentAssets.find((item) => item.id === investmentAssetId); return selected && KIND_BY_ID[effectiveKind(selected)].mode === "amount" ? "Quantidade de títulos/cotas" : "Quantidade de cotas"; })()}<input inputMode="decimal" value={investmentQuantity} onChange={(event) => setInvestmentQuantity(event.target.value)} placeholder="Ex.: 10" required /></label>
                  <label>{(() => { const selected = investmentAssets.find((item) => item.id === investmentAssetId); return selected && KIND_BY_ID[effectiveKind(selected)].mode === "amount" ? "Preço unitário / PU" : "Preço por cota"; })()} ({investmentAssets.find((item) => item.id === investmentAssetId)?.currency ?? "BRL"})<input inputMode="decimal" value={investmentUnitPrice} onChange={(event) => setInvestmentUnitPrice(event.target.value)} placeholder="Informe o preço de referência" required /></label>
                  <label>Taxas ({investmentAssets.find((item) => item.id === investmentAssetId)?.currency ?? "BRL"})<input inputMode="decimal" value={investmentFees} onChange={(event) => setInvestmentFees(event.target.value)} required /></label>
                  <DatePicker label="Data" value={investmentDate} onChange={(value) => setInvestmentDate(value)} required />
                  <p className="rounded-control bg-elevated p-3 text-[13px] text-muted-foreground" aria-live="polite">Total estimado da operação: <strong className="tabular-nums text-foreground">{(() => { const q = Number(normalizeInvestmentQuantity(investmentQuantity)?.atoms ?? 0n) / 100_000_000; const p = Number(parseBrlAmount(investmentUnitPrice) ?? Number.NaN); const f = Number(parseBrlAmount(investmentFees, { allowZero: true }) ?? 0); const total = q * p + (investmentOperationType === "sell" ? -f : f); return Number.isFinite(total) && q > 0 && p > 0 ? <Money value={BigInt(Math.round(total * 100))} currency={investmentAssets.find((item) => item.id === investmentAssetId)?.currency ?? "BRL"} variant="inline" /> : "—"; })()}</strong></p>
                  <FormSubmit disabled={busy}>Registrar operação</FormSubmit>
                </FormGrid></FormSheet>}
                {investmentAssets.length === 0 ? <EmptyState icon={TrendingUp} title="Sua carteira começa aqui" action={<Button variant="primary" onClick={() => openInvestmentForm()}>Adicionar primeiro investimento</Button>}>Cadastre ações, FIIs, fundos, renda fixa, cripto ou previdência e veja o total e a distribuição por classe.</EmptyState> : <InvestmentClassCards assets={investmentAssets} incomeEvents={incomeEvents} investmentSummary={investmentSummary} manualPriceInputs={manualPriceInputs} onManualPriceChange={(assetId, value) => setManualPriceInputs((current) => ({ ...current, [assetId]: value }))} onUpdateReference={(event, asset) => void updateManualInvestmentPrice(event, asset)} renderActions={assetActions} busy={busy} />}
                <p className="helper-text m-0 inline-flex items-center gap-1">Preços informados são referências manuais, não cotações automáticas.<InfoTip label="Sobre preços de referência">Não alteram operações, saldos, custo médio nem resultado, e não alimentam o Radar. Ações, FIIs, cripto e renda fixa ainda não têm cotação automática.</InfoTip></p>
              </section>

              <section id="patrimonio-radar" className="subpanel radar-panel grid min-w-0 content-start gap-4 rounded-card border border-border-soft bg-card shadow-surface p-4 lg:p-6" aria-labelledby="radar-alerts-title">
              <SectionHeader titleId="radar-alerts-title" title="Radar de preços" icon={Radar} caption={plural(alerts.length, "alerta cadastrado", "alertas cadastrados")} />
              {moduleNotice("radar", "radar_historico")}
              <FormSheet {...sheet("alert")} label="Criar alerta de preço" title="Criar alerta de preço"><FormGrid onSubmit={(event) => void createAlert(event)}>
                <label>Classe<select value={assetClass} onChange={(event) => setAssetClass(event.target.value as RadarAlert["asset_class"])}><option value="stock">Ação</option><option value="fii">FII</option><option value="etf">ETF</option><option value="bdr">BDR</option><option value="crypto">Cripto</option></select></label>
                <label>Ativo<input value={symbol} onChange={(event) => setSymbol(event.target.value.toUpperCase())} placeholder="Ex.: PETR4" maxLength={32} required /></label>
                <label>Condição<select value={condition} onChange={(event) => setCondition(event.target.value as RadarAlert["condition_type"])}><option value="above">Preço acima de</option><option value="below">Preço abaixo de</option><option value="daily_drop">Queda no dia (%)</option></select></label>
                <label>{condition === "daily_drop" ? "Queda (%)" : "Valor (R$)"}<input inputMode="decimal" value={threshold} onChange={(event) => setThreshold(condition === "daily_drop" ? event.target.value : formatBrlInput(event.target.value))} placeholder="0,00" required /></label>
                <FormSubmit disabled={busy}>Criar alerta</FormSubmit>
              </FormGrid></FormSheet>
              {alerts.length === 0 ? <EmptyState icon={BellRing} compact>Você ainda não tem alertas cadastrados.</EmptyState> : (
                <ul className="alert-list m-0 grid list-none p-0">
                  {alerts.map((alert) => <li key={alert.id} className="flex min-w-0 items-center gap-3 border-t border-border py-3 first:border-t-0 first:pt-0" data-enabled={alert.is_enabled ? "true" : "false"}>
                    <div className="grid min-w-0 flex-1 gap-0.5"><strong className="text-body font-semibold text-foreground">{alert.symbol} {!alert.is_enabled && <Badge tone="neutral">Pausado</Badge>}{(() => { const distance = alertPriceStatus(alert, investmentAssets).distance; return <>{distance?.state === "triggered" && <Badge tone="accent">Gatilho atingido</Badge>}{distance?.state === "near" && <Badge tone="warning">Próximo do gatilho</Badge>}</>; })()}</strong><span className="text-caption text-foreground tabular-nums">{alert.asset_class.toUpperCase()} · {alert.condition_type === "above" ? "Acima de" : alert.condition_type === "below" ? "Abaixo de" : "Queda diária de"} {alert.condition_type === "daily_drop" ? `${Number(alert.threshold).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%` : <Money value={alert.threshold} variant="inline" />}</span>{radarPriceStatus(alert)}<small className="text-caption text-muted-foreground">Geração {alert.generation} · {alert.is_enabled ? "Ativo" : "Pausado"}</small></div>
                    <ActionsMenu label={`Ações do alerta ${alert.symbol}`} disabled={busy} className="my-0 mr-[-10px]" items={[{ label: alert.is_enabled ? "Pausar" : "Reativar", icon: alert.is_enabled ? Pause : Play, onSelect: () => void changeAlert(alert, alert.is_enabled ? "desativar" : "ativar") }, { label: "Excluir", icon: Trash2, destructive: true, onSelect: () => void changeAlert(alert, "excluir") }]} />
                  </li>)}
                </ul>
              )}
              <div className="radar-fire-history grid gap-3 border-t border-border pt-4">
                <SectionHeader as="h3" title="Últimos disparos" caption={plural(radarFires.length, "registrado", "registrados")} />
                {radarFires.length === 0 ? <EmptyState icon={History} compact>Nenhum alerta disparado ainda.</EmptyState> : <RowList>{radarFires.slice(0, 20).map((fire) => {
                  const alertId = fire.alert_key.split(":")[0];
                  const alert = alerts.find((item) => item.id === alertId);
                  return <RowItem key={fire.alert_key} title={<>{alert?.symbol ?? "Ativo"} · {alert?.condition_type === "daily_drop" ? "Queda diária" : alert?.condition_type === "above" ? "Preço acima" : "Preço abaixo"}</>} value={<>Preço observado: {Number(fire.observed_price).toLocaleString("pt-BR", { maximumFractionDigits: 8 })}</>} meta={<>Fonte: {fire.source ?? "não informada"} · Cotação de {fire.quote_observed_at ? new Date(fire.quote_observed_at).toLocaleString("pt-BR") : "horário indisponível"} · Alerta registrado {new Date(fire.fired_at).toLocaleString("pt-BR")}</>} />;
                })}</RowList>}
              </div>
              </section>

              <section className="subpanel grid min-w-0 content-start gap-4 rounded-card border border-border-soft bg-card shadow-surface p-4 lg:p-6" id="patrimonio-proventos" aria-labelledby="income-events-title">
                <SectionHeader title="Dividendos e proventos" titleId="income-events-title" icon={Coins} caption={`${incomeEvents.filter((item) => item.status === "received").length} recebidos`} />
                {investmentAssets.length === 0 ? <EmptyState icon={Coins} compact>Cadastre um ativo para registrar dividendos, JCP e outros proventos.</EmptyState> : <>
                  <FormSheet {...sheet("income")} label="Registrar provento" title="Registrar provento"><FormGrid onSubmit={(event) => void createIncomeEvent(event)}>
                    <label>Ativo<select value={incomeAssetId} onChange={(event) => setIncomeAssetId(event.target.value)} required>{investmentAssets.map((asset) => <option key={asset.id} value={asset.id}>{asset.symbol} · {asset.name}</option>)}</select></label>
                    <label>Tipo<select value={incomeEventType} onChange={(event) => setIncomeEventType(event.target.value as IncomeEventRow["event_type"])}><option value="dividend">Dividendo</option><option value="jcp">Juros sobre capital próprio</option><option value="distribution">Distribuição</option><option value="coupon">Cupom</option><option value="interest">Juros</option><option value="amortization">Amortização</option><option value="other">Outro</option></select></label>
                    <label>Valor (R$)<input inputMode="decimal" value={incomeAmount} onChange={(event) => setIncomeAmount(formatBrlInput(event.target.value))} placeholder="0,00" required /></label>
                    <DatePicker label="Data de referência" value={incomeReferenceDate} onChange={(value) => setIncomeReferenceDate(value)} required />
                    <DatePicker label="Data de pagamento" min={incomeReferenceDate} value={incomePaymentDate} onChange={(value) => setIncomePaymentDate(value)} />
                    <label>Situação<select value={incomeStatus} onChange={(event) => { const next = event.target.value as IncomeEventRow["status"]; setIncomeStatus(next); if (next !== "received") setIncomeDestinationAccountId(""); }}><option value="announced">Anunciado</option><option value="planned">Previsto</option><option value="received" disabled={!incomeSettlementReady}>Recebido</option><option value="cancelled">Cancelado</option></select></label>
                    {incomeStatus === "received" && incomeSettlementReady && <label>Destino do provento<select value={incomeDestinationAccountId} onChange={(event) => setIncomeDestinationAccountId(event.target.value)} required><option value="">Selecione a conta</option>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}{account.account_type === "investment" ? " · reinvestir no caixa da corretora" : " · receber na conta"}</option>)}</select></label>}
                    {incomeStatus === "received" && !incomeSettlementReady && <p className="helper-text">O crédito em conta para proventos ainda não está disponível.</p>}
                    {incomeStatus === "received" && investmentAssets.find((asset) => asset.id === incomeAssetId)?.currency === "USD" && <p className="helper-text">Proventos em USD não são creditados em conta (sem conversão de moeda).</p>}
                    <FormSubmit disabled={busy}>Registrar provento</FormSubmit>
                  </FormGrid></FormSheet>
                </>}
                {incomeEvents.length > 0 && <RowList>{incomeEvents.slice(0, 20).map((item) => {
                  const asset = investmentAssets.find((entry) => entry.id === item.asset_id);
                  const amount = item.status === "received" ? item.received_amount : item.announced_amount;
                  return <RowItem key={item.id} title={<>{asset?.symbol ?? "Ativo"} · {item.event_type.toUpperCase()}</>} value={<><Money value={decimalToCents(amount)} currency={asset?.currency ?? "BRL"} variant="inline" className="font-semibold text-foreground" /> · {item.status === "received" ? (item.settlement_state === "settled" ? "Recebido · lançado no saldo" : "Recebido · sem conciliação") : item.status === "cancelled" ? "Cancelado" : item.status === "planned" ? "Previsto" : "Anunciado"}</>} meta={<>Referência: {formatDateBR(item.reference_date)}{item.payment_date ? ` · Pagamento: ${formatDateBR(item.payment_date)}` : ""}</>} />;
                })}</RowList>}
                <div className="income-calendar grid gap-1 rounded-card border border-border-soft bg-background p-4"><strong className="text-body font-semibold text-foreground">Próximos pagamentos</strong>{incomeEvents.filter((item) => item.payment_date && item.payment_date >= todayInBrazil() && ["announced","planned"].includes(item.status)).sort((a,b) => (a.payment_date ?? "").localeCompare(b.payment_date ?? "")).slice(0,6).map((item) => { const asset = investmentAssets.find((entry) => entry.id === item.asset_id); return <div key={item.id} className="grid grid-cols-[92px_minmax(0,1fr)_auto] items-center gap-2 border-t border-border py-2 text-[13px] first-of-type:border-t-0"><span className="text-muted-foreground tabular-nums">{formatDateBR(item.payment_date)}</span><b className="truncate font-semibold text-foreground">{asset?.symbol ?? "Ativo"}</b><Money value={decimalToCents(item.announced_amount)} currency={asset?.currency ?? "BRL"} className="text-foreground" /></div>; })}{!incomeEvents.some((item) => item.payment_date && item.payment_date >= todayInBrazil() && ["announced","planned"].includes(item.status)) && <EmptyState icon={CalendarClock} compact>Nenhum pagamento futuro cadastrado.</EmptyState>}</div>
                <p className="helper-text m-0">Valores lançados por você. Só os recebidos entram no total.</p>
              </section>
            </section>

            <PlanningPanel
              hidden={activeTab !== "planejamento"}
              busy={busy}
              dataLoaded={dataLoaded}
              currentDate={currentBudgetDate}
              goals={goals}
              goalContributions={goalContributions}
              goalName={goalName}
              setGoalName={setGoalName}
              goalTarget={goalTarget}
              setGoalTarget={setGoalTarget}
              goalMonthly={goalMonthly}
              setGoalMonthly={setGoalMonthly}
              goalTargetMonth={goalTargetMonth}
              setGoalTargetMonth={setGoalTargetMonth}
              goalContributionAmounts={goalContributionAmounts}
              setGoalContributionAmounts={setGoalContributionAmounts}
              sheet={sheet}
              onCreateGoal={createGoal}
              onContributeToGoal={contributeToGoal}
              signedIn={signedIn}
              supabaseClient={supabase}
              sessionUserId={session?.user.id ?? null}
              dataResetVersion={dataResetVersion}
              accounts={accounts}
              onNotice={setNotice}
              onLedgerChange={requestLedgerRefresh}
            />
            <section className="panel" id="gastos" hidden={activeTab !== "gastos"} aria-labelledby="accounts-title">
              <h2 id="accounts-title" className="sr-only">Gastos: lançamentos, contas, cartões e orçamentos</h2>
              <TransactionsSummary hidden={gastosView !== "lancamentos"} loading={!dataLoaded} accountsCount={accounts.length} cardsCount={cards.length}
                monthKey={transactionsMonth ?? ""} transactions={transactions} categories={categories} />
              
<div className="finance-totals grid grid-cols-3 gap-2" hidden={gastosView !== "contas"}>
                <div className="grid gap-0.5 rounded-card border border-border-soft bg-card px-3 py-3 text-center shadow-surface">
                  <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Quanto eu tenho</span>
                  <Money className="text-body font-bold text-foreground" variant="figure" value={accounts.reduce((sum, item) => sum + (accountBalances[item.id] ?? Number(item.opening_balance)), 0)} masked={balancesHidden} />
                </div>
                <div className="grid gap-0.5 rounded-card border border-border-soft bg-card px-3 py-3 text-center shadow-surface">
                  <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Quanto eu devo</span>
                  <Money className="text-body font-bold text-foreground" variant="figure" value={openInvoicesTotal} masked={balancesHidden} />
                </div>
                <div className="grid gap-0.5 rounded-card border border-border-soft bg-card px-3 py-3 text-center shadow-surface">
                  <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Limite livre</span>
                  <Money className="text-body font-bold text-foreground" variant="figure" value={cards.reduce((sum, item) => sum + Number(item.credit_limit), 0) - Object.values(cardCommittedAmounts).reduce((sum, value) => sum + value, 0)} masked={balancesHidden} />
                </div>
              </div>
              <section className="subpanel finance-management grid min-w-0 content-start gap-4 rounded-card border border-border-soft bg-card shadow-surface p-4 lg:p-6" hidden={gastosView !== "contas"} id="gastos-contas" aria-labelledby="my-accounts-title">
                <SectionHeader title="Minhas contas" titleId="my-accounts-title" icon={Landmark} caption={plural(accounts.length, "conta ativa", "contas ativas")}
                  action={<strong className="management-total text-body font-semibold whitespace-nowrap text-foreground tabular-nums"><Money value={accounts.reduce((sum, item) => sum + (accountBalances[item.id] ?? Number(item.opening_balance)), 0)} masked={balancesHidden} /></strong>} />
 <FormSheet open={formSheet === "account"} onOpenChange={(open) => { if (open) setFormSheet("account"); else closeAccountForm(); }} icon={editingAccountId ? Pencil : Plus} label={editingAccountId ? "Editar conta" : "Adicionar conta"} title={editingAccountId ? "Editar conta" : "Adicionar conta"}><FormGrid onSubmit={(event)=>void createAccount(event)}>
  <label>Nome da conta<input value={accountName} onChange={(event)=>setAccountName(event.target.value)} maxLength={100} placeholder="Ex.: Conta principal" required/></label>
  <label>Banco ou instituição<select value={accountInstitutionKey} onChange={(event)=>setAccountInstitutionKey(event.target.value)}><option value="">Selecione o banco (opcional)</option>{BANK_CATALOG.map((bank)=><option key={bank.logoKey} value={bank.logoKey}>{bank.name}{bank.code?" · "+bank.code:""}</option>)}</select></label>
  {accountInstitutionKey&&(()=>{const bank=findBank(accountInstitutionKey);return bank?<div className="bank-selected col-span-full flex items-center gap-3 rounded-control bg-elevated px-3 py-2 text-[13px]"><img className="bank-logo brand-tile size-7 rounded-lg" src={bank.logoPath} alt="" aria-hidden="true"/><strong className="text-foreground">{bank.name}</strong></div>:null;})()}
  <label>Tipo<select value={accountType} onChange={(event)=>setAccountType(event.target.value)}><option value="checking">Conta corrente</option><option value="savings">Poupança</option><option value="cash">Dinheiro</option><option value="investment">Investimentos</option><option value="other">Outra</option></select></label>
  <label>Saldo inicial (R$)<input inputMode="decimal" value={openingBalance} onChange={(event)=>setOpeningBalance(formatBrlInput(event.target.value))} placeholder="0,00" required/></label>
  <FormActions><Button variant="primary" type="submit" disabled={busy}>{busy?"Salvando…":editingAccountId?"Salvar alterações":"Adicionar conta"}</Button>{editingAccountId&&<Button variant="quiet" onClick={closeAccountForm}>Cancelar</Button>}</FormActions>
 </FormGrid></FormSheet>
                {!dataLoaded ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-hidden="true">{[0, 1].map((key) => <Skeleton key={key} height={176} radius={14} />)}</div>
                  : accounts.length === 0 ? <EmptyState icon={Landmark} title="Nenhuma conta ainda" compact>Cadastre sua primeira conta para começar.</EmptyState>
                  : <div className="finance-card-grid grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{accounts.map((account) => <AccountCard key={account.id} account={account}
                    bank={findBank(account.institution_logo_key) ?? findBankByCode(account.institution_code)} balance={accountBalances[account.id] ?? Number(account.opening_balance)}
                    balancesHidden={balancesHidden} busy={busy} onEdit={() => beginAccountEdit(account)} onDelete={() => void archiveAccount(account)} />)}</div>}
              </section>

              <section className="subpanel finance-management grid min-w-0 content-start gap-4 rounded-card border border-border-soft bg-card shadow-surface p-4 lg:p-6" hidden={gastosView !== "contas"} id="gastos-cartoes" aria-labelledby="cards-title">
                <SectionHeader title="Meus cartões" titleId="cards-title" icon={CreditCard} caption={plural(cards.length, "cartão ativo", "cartões ativos")}
                  action={<strong className="management-total text-body font-semibold whitespace-nowrap text-foreground tabular-nums"><Money value={cards.reduce((sum, item) => sum + Number(item.credit_limit), 0)} masked={balancesHidden} /> <span className="font-normal text-muted-foreground">em limites</span></strong>} />
 <FormSheet open={formSheet === "card"} onOpenChange={(open) => { if (open) setFormSheet("card"); else closeCardForm(); }} icon={editingCardId ? Pencil : Plus} label={editingCardId ? "Editar cartão" : "Adicionar cartão"} title={editingCardId ? "Editar cartão" : "Adicionar cartão"}><FormGrid onSubmit={(event)=>void createCard(event)}>
  <label>Nome do cartão<input value={cardName} onChange={(event)=>setCardName(event.target.value)} maxLength={100} placeholder="Ex.: Cartão principal" required/></label><label>Instituição<input list="card-institution-options" value={cardInstitution} onChange={(event)=>setCardInstitution(event.target.value)} maxLength={120} placeholder="Banco ou instituição (ex.: Itaú, DM)" required/><datalist id="card-institution-options">{BANK_CATALOG.map((bank)=><option key={bank.slug} value={bank.name}/>)}<option value="DM"/></datalist></label><label>Bandeira<select value={cardBrand} onChange={(event)=>setCardBrand(event.target.value)} required><option value="">Selecione a bandeira</option><option>Visa</option><option>Mastercard</option><option>Elo</option><option>American Express</option><option>Hipercard</option><option>Diners Club</option><option>Discover</option><option>JCB</option><option>UnionPay</option><option value="Sem bandeira">Sem bandeira</option></select></label>
  <label>Últimos 4 dígitos<input inputMode="numeric" autoComplete="off" value={cardLastFour} onChange={(event)=>setCardLastFour(event.target.value.replace(/\D/g,"").slice(0,4))} pattern="[0-9]{4}" maxLength={4} required/></label>
  <label>Limite (R$)<input inputMode="decimal" value={cardLimit} onChange={(event)=>setCardLimit(formatBrlInput(event.target.value))} required/></label><label>Fechamento<input type="number" min="1" max="31" value={cardClosingDay} onChange={(event)=>setCardClosingDay(event.target.value)} required/></label><label>Vencimento<input type="number" min="1" max="31" value={cardDueDay} onChange={(event)=>setCardDueDay(event.target.value)} required/></label>
  <FormActions><Button variant="primary" type="submit" disabled={busy}>{busy?"Salvando…":editingCardId?"Salvar alterações":"Adicionar cartão"}</Button>{editingCardId&&<Button variant="quiet" onClick={closeCardForm}>Cancelar</Button>}</FormActions>
 </FormGrid></FormSheet>
                {!dataLoaded ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-hidden="true"><Skeleton height={300} radius={14} /></div>
                  : cards.length === 0 ? <EmptyState icon={CreditCard} title="Nenhum cartão cadastrado" compact>Cadastre um cartão para acompanhar limite e faturas.</EmptyState>
                  : <div className="finance-card-grid grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{cards.map((card) => {
                    const issuer = findBankByName(card.institution_name) ?? findBankByName(card.name);
                    const isDmIssuer = /\bdm\b|dmcard/i.test(card.institution_name) || /\bdm\b|dmcard/i.test(card.name);
                    const invoicePaymentsForCard = invoicePayments.filter((item) => item.card_id === card.id && item.invoice_closing_date === invoiceClosingDate).map((item) => ({ amountCents: Number(decimalToCents(item.amount)), date: item.payment_date, accountId: item.account_id }));
                    const cardInvoice = calculateInvoice(card.id, card.closing_day, card.due_day, cardInvoiceEntries, invoiceClosingDate, invoicePaymentsForCard, todayInBrazil());
                    return <CreditCardTile key={card.id} card={card} used={cardCommittedAmounts[card.id] ?? 0} balancesHidden={balancesHidden} busy={busy}
                      issuerLogo={isDmIssuer ? { src: "https://www.vocedm.com.br/portal/wp-content/uploads/2025/06/logo_main_white_small-1.svg", alt: "DM" } : issuer ? { src: issuer.logoPath, alt: `Logo ${issuer.name}` } : null}
                      invoiceClosingLabel={formatDateBR(invoiceClosingDate)} invoiceRemaining={cardInvoice.remainingCents / 100}
                      invoiceTotal={cardInvoice.totalCents / 100} invoicePaid={cardInvoice.paidCents / 100} invoiceStatus={cardInvoice.status}
                      invoiceDueLabel={formatDateBR(invoiceDueDate(invoiceClosingDate, card.closing_day, card.due_day))}
                      canPayInvoice={accounts.some((account) => account.account_type !== "investment")} invoiceFormOpen={invoicePaymentOpenCardId === card.id}
                      onPayInvoice={() => { setInvoicePaymentCardId(card.id); setInvoicePaymentOpenCardId((current) => current === card.id ? null : card.id); setInvoicePaymentAmount(formatBrlInput(String(cardInvoice.remainingCents / 100))); }}
                      onEdit={() => beginCardEdit(card)} onDelete={() => void archiveCard(card)}
                      invoiceForm={<form className="finance-inline-invoice-form grid min-w-0 gap-3 border-t border-border pt-3" onSubmit={(event)=>void registerInvoicePayment(event)}><DatePicker label="Fechamento da fatura" value={invoiceClosingDate} onChange={(value) => { if (value) setInvoiceClosingDate(value); }} required /><label>Conta para pagamento<select value={invoicePaymentAccountId} onChange={(event)=>setInvoicePaymentAccountId(event.target.value)} required><option value="">Selecione a conta</option>{accounts.filter((account)=>account.account_type!=="investment").map((account)=><option key={account.id} value={account.id}>{account.name}</option>)}</select></label><label>Valor a pagar (R$)<input inputMode="decimal" value={invoicePaymentAmount} onChange={(event)=>setInvoicePaymentAmount(formatBrlInput(event.target.value))} placeholder="0,00" required/></label><DatePicker label="Data do pagamento" max={todayInBrazil()} value={invoicePaymentDate} onChange={(value) => setInvoicePaymentDate(value)} required /><div className="flex flex-wrap gap-2"><Button variant="primary" type="submit" className="min-h-11 flex-1 lg:min-h-10" disabled={busy||!invoicePaymentAccountId}>Confirmar pagamento</Button><Button variant="quiet" className="min-h-11 lg:min-h-9" onClick={()=>setInvoicePaymentOpenCardId(null)}>Cancelar</Button></div></form>} />;
                  })}</div>}
                <p className="helper-text m-0">Pagar a fatura baixa o valor da conta escolhida e libera o limite, sem duplicar despesas.</p>
                {invoicePayments.length > 0 && <div className="grid gap-2">
                  <h3 className="m-0 text-body font-semibold text-foreground">Pagamentos de fatura</h3>
                  <ul className="invoice-payment-list m-0 grid list-none p-0">{invoicePayments.slice(0, 8).map((payment) => {
                    const card = cards.find((item) => item.id === payment.card_id);
                    const account = accounts.find((item) => item.id === payment.account_id);
                    return <li key={payment.id} className="flex min-w-0 items-center gap-3 border-t border-border py-3 first:border-t-0">
                      <span className="grid min-w-0 flex-1 gap-0.5">
                        <strong className="truncate text-body font-medium text-foreground">{card?.name ?? "Cartão"} · fatura fechada em {formatDateBR(payment.invoice_closing_date)}</strong>
                        <small className="truncate text-caption text-muted-foreground">Pago em {formatDateBR(payment.payment_date)} pela conta {account?.name ?? "arquivada"}</small>
                      </span>
                      <Money value={payment.amount} className="shrink-0 text-body text-foreground" />
                      <ActionsMenu label={`Ações do pagamento da fatura ${card?.name ?? "do cartão"} de ${formatDateBR(payment.payment_date)}`} disabled={busy} className="my-0 mr-[-10px]"
                        items={[{ label: "Excluir pagamento", icon: Trash2, destructive: true, onSelect: () => void deleteInvoicePayment(payment) }]} />
                    </li>;
                  })}</ul>
                </div>}
              </section>
              <section className={"subpanel grid min-w-0 content-start gap-4 rounded-card border border-border-soft bg-card shadow-surface p-4 lg:p-6"} hidden={gastosView !== "planejar"} id="gastos-orcamentos" aria-labelledby="budgets-title" aria-busy={!dataLoaded || undefined}>
                <SectionHeader title="Orçamentos do mês" titleId="budgets-title" icon={PiggyBank} caption={<span className="first-letter:uppercase">{new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" }).format(new Date(`${currentBudgetMonthStart}T12:00:00`))}</span>} />
                <FormSheet {...sheet("budget")} label="Definir orçamento" title="Definir orçamento"><FormGrid onSubmit={(event) => void saveBudget(event)}>
                  <CategoryCombobox {...categoryPickerProps} label="Categoria" kind="expense" value={budgetCategoryId} onChange={setBudgetCategoryId} allowEmpty={false} required />
                  <label>Limite mensal (R$)<input inputMode="decimal" value={budgetLimit} onChange={(event) => setBudgetLimit(formatBrlInput(event.target.value))} placeholder="0,00" required /></label>
                  <FormSubmit disabled={busy || categories.every((category) => category.kind !== "expense")}>Definir ou atualizar limite</FormSubmit>
                </FormGrid></FormSheet>
                {!dataLoaded ? <ListSkeleton rows={3} /> : budgets.length === 0 ? <EmptyState icon={PiggyBank} compact title="Nenhum orçamento neste mês">Defina limites para acompanhar os gastos por categoria neste mês.</EmptyState> : (() => {
                  const cards = sortBudgetCards(budgets.map((budget) => ({
                    id: budget.id,
                    name: categories.find((item) => item.id === budget.category_id)?.name ?? "Categoria",
                    spentCents: budgetSpend.filter((item) => item.category_id === budget.category_id).reduce((total, item) => total + decimalToCents(item.settled_amount), 0n),
                    limitCents: decimalToCents(budget.limit_amount),
                  })));
                  const totals = summarizeBudgets(cards);
                  const byId = new Map(budgets.map((budget) => [budget.id, budget]));
                  const exceededCards = cards.filter((card) => card.exceeded);
                  const daysLeft = budgetDaysLeft(currentBudgetYear, currentBudgetMonth, todayInBrazil());
                  const lastDay = new Date(currentBudgetYear, currentBudgetMonth, 0).getDate();
                  return <div className="grid gap-4">
                    <div className="finance-totals grid grid-cols-3 gap-2">
                      <div className="grid gap-0.5 rounded-card border border-border-soft bg-card px-3 py-3 text-center shadow-surface">
                        <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Limites</span>
                        <Money className="text-body font-bold text-foreground" variant="figure" value={totals.limitCents} masked={balancesHidden} />
                      </div>
                      <div className="grid gap-0.5 rounded-card border border-border-soft bg-card px-3 py-3 text-center shadow-surface">
                        <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Gasto</span>
                        <Money className="text-body font-bold text-foreground" variant="figure" value={totals.spentCents} masked={balancesHidden} />
                      </div>
                      <div className="grid gap-0.5 rounded-card border border-border-soft bg-card px-3 py-3 text-center shadow-surface">
                        <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Restante</span>
                        <Money className="text-body font-bold" variant="figure" tone="auto" value={totals.remainingCents} masked={balancesHidden} />
                      </div>
                    </div>
                    {exceededCards.length > 0 && <p className="m-0 flex flex-wrap items-center gap-1.5 rounded-control border border-negative/30 bg-negative-soft px-3 py-2.5 text-sm font-medium text-negative-on-soft">
                      {exceededCards.length === 1
                        ? <><strong>{exceededCards[0].name}</strong> estourou o limite em <Money value={-exceededCards[0].remainingCents} variant="inline" masked={balancesHidden} /></>
                        : <><strong>{exceededCards.length} orçamentos estourados</strong> neste mês</>}
                    </p>}
                    <ul className="budget-list m-0 grid list-none gap-3 p-0 sm:grid-cols-2">{cards.map((card) => {
                      const budget = byId.get(card.id);
                      if (!budget) return null;
                      const category = categories.find((item) => item.id === budget.category_id);
                      const pace = daysLeft > 0 ? card.remainingCents / BigInt(daysLeft) : card.remainingCents;
                      return <li key={card.id} className="budget-row grid gap-2.5 rounded-card border border-border-soft bg-card p-4 shadow-surface" data-state={card.exceeded ? "over" : card.percent > 80 ? "warning" : "ok"}>
                        <div className="flex min-w-0 items-center gap-3">
                          {category && <CategoryIcon category={category} size={36} />}
                          <span className="grid min-w-0 flex-1 gap-0.5">
                            <strong className="budget-row-title truncate text-body font-semibold text-foreground">{card.name}</strong>
                            <small className={card.exceeded ? "text-caption font-medium text-negative-on-soft" : card.percent > 80 ? "text-caption font-medium text-warning" : "text-caption text-muted-foreground"}>{card.exceeded ? "Limite ultrapassado" : card.percent > 80 ? "Perto do limite" : "Dentro do limite"}</small>
                          </span>
                          <Badge tone={card.exceeded ? "negative" : card.percent >= 90 ? "warning" : "positive"}>{card.exceeded ? "Estourado" : card.percent >= 90 ? "Quase no limite" : "Sob controle"}</Badge>
                          <ActionsMenu label={`Ações do orçamento de ${card.name}`} disabled={busy} className="my-0 mr-[-10px]"
                            items={[{ label: "Editar limite", icon: Pencil, onSelect: () => { setBudgetCategoryId(budget.category_id); setBudgetLimit(decimalToBrlInput(budget.limit_amount)); setFormSheet("budget"); } }, { label: "Excluir orçamento", icon: Trash2, destructive: true, onSelect: () => void deleteBudget(budget) }]} />
                        </div>
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-[22px] leading-tight font-bold text-foreground tabular-nums">{card.percent}%</span>
                          <span className="shrink-0 text-right text-caption text-muted-foreground tabular-nums"><Money value={card.spentCents} className="block text-body text-foreground" masked={balancesHidden} />de <Money value={card.limitCents} variant="inline" masked={balancesHidden} /></span>
                        </div>
                        <GoalProgress mode="budget" current={Number(card.spentCents)} target={Number(card.limitCents)} label={`Uso do orçamento de ${card.name}`} format={(cents) => formatCents(BigInt(Math.round(cents)))} />
                        <p className="m-0 text-caption text-muted-foreground tabular-nums">{card.exceeded
                          ? <>Passou <Money value={-card.remainingCents} variant="inline" masked={balancesHidden} /> do limite</>
                          : daysLeft > 0
                            ? <>Restam <Money value={card.remainingCents} variant="inline" masked={balancesHidden} /> · <Money value={pace} variant="inline" masked={balancesHidden} />/dia até dia {lastDay}</>
                            : <>Restam <Money value={card.remainingCents} variant="inline" masked={balancesHidden} /></>}</p>
                      </li>;
                    })}</ul>
                  </div>;
                })()}
                <p className="helper-text m-0">Conta só despesas realizadas neste mês; previstas ficam de fora.</p>
              </section>
              <section className="subpanel channel-card channel-card--whatsapp grid min-w-0 content-start gap-4 rounded-card border border-border-soft bg-card shadow-surface p-4 lg:p-6" hidden={gastosView !== "conexoes"} id="gastos-integracoes" aria-labelledby="whatsapp-title">
                <SectionHeader titleId="whatsapp-title" icon={MessageCircle} title="WhatsApp"
                  action={<Badge tone={moduleUnavailable("whatsapp") ? "warning" : whatsappLink ? "positive" : "neutral"}>{moduleUnavailable("whatsapp") ? "Indisponível agora" : whatsappLink ? "Vinculado" : "Não vinculado"}</Badge>} />
                {moduleNotice("whatsapp")}
                <p className="helper-text m-0">O envio e o recebimento de mensagens ainda não estão ativos. Nenhuma mensagem é enviada.</p>
                {whatsappLink ? <>
                  <p className="helper-text m-0">Número vinculado: <span className="text-foreground tabular-nums">{whatsappLink.phone}</span></p>
                  <label className="inline-checkbox"><input type="checkbox" checked={whatsappSummaryEnabled} onChange={(event) => setWhatsappSummaryEnabled(event.target.checked)} /> Aceito receber um resumo financeiro semanal por WhatsApp.</label>
                  <div className="flex flex-wrap gap-2"><Button variant="primary" className="min-h-11 flex-1 sm:flex-none lg:min-h-10" onClick={() => void saveWhatsappSummaryPreference()} disabled={busy}>Salvar consentimento</Button><Button variant="danger" className="min-h-11 lg:min-h-9" onClick={() => void unlinkWhatsapp()} disabled={busy}>Desvincular</Button></div>
                </> : <>
                  <p className="helper-text m-0">Vincule seu número com um código temporário. Isso não ativa resumos.</p>
                  <Button variant="primary" className="min-h-11 justify-self-start lg:min-h-10" onClick={() => void generateWhatsappLinkCode()} disabled={busy}>Gerar código de vinculação</Button>
                  {whatsappLinkCode && <div className="notice m-0 grid gap-1.5" aria-live="polite">
                    <p className="m-0">Código temporário: <strong className="font-mono text-base tracking-[.12em] tabular-nums">{whatsappLinkCode}</strong> · {whatsappLinkCodeExpiresAt ? <WhatsappCodeCountdown expiresAt={whatsappLinkCodeExpiresAt} /> : "Expira em 10 minutos."}</p>
                    {whatsappProviderReady
                      ? <p className="m-0">Envie este código de 6 dígitos para o número oficial do GranaViva no WhatsApp para concluir a vinculação.</p>
                      : <p className="m-0">O número oficial do GranaViva ainda não foi configurado, então não há para onde enviar o código por enquanto. A vinculação será liberada quando o número estiver disponível.</p>}
                  </div>}
                </>}
              </section>
              <section className="subpanel channel-card channel-card--push grid min-w-0 content-start gap-4 rounded-card border border-border-soft bg-card shadow-surface p-4 lg:p-6" hidden={gastosView !== "conexoes"} id="gastos-notificacoes" aria-labelledby="push-title">
                <SectionHeader title="Notificações neste dispositivo" titleId="push-title" icon={Bell} caption={moduleUnavailable("notificacoes") ? "Indisponível agora" : `${pushSubscriptions.length} ${pushSubscriptions.length === 1 ? "inscrição" : "inscrições"} na conta`} />
                {moduleNotice("notificacoes")}
                <p className="helper-text m-0">Receba avisos neste aparelho. O navegador pede sua permissão. Os avisos chegam quando o serviço de envio estiver ativo.</p>
                {pushSubscriptions.length > 0 ? <>
                  <p className="helper-text m-0">Este dispositivo está inscrito para notificações ({pushSubscriptions.length} {pushSubscriptions.length === 1 ? "inscrição" : "inscrições"} na conta).</p>
                  <Button variant="danger" className="min-h-11 justify-self-start lg:min-h-10" onClick={() => void togglePushNotifications()} disabled={busy}>Desativar notificações neste dispositivo</Button>
                </> : <Button variant="primary" className="min-h-11 justify-self-start lg:min-h-10" onClick={() => void togglePushNotifications()} disabled={busy}>Ativar notificações</Button>}
              </section>
              <section className="subpanel channel-card channel-card--imports grid min-w-0 content-start gap-4 rounded-card border border-border-soft bg-card shadow-surface p-4 lg:p-6" hidden={gastosView !== "conexoes"} id="gastos-importacao" aria-labelledby="imports-title">
                <SectionHeader title="Importar extrato bancário" titleId="imports-title" icon={Upload} caption="CSV ou OFX, até 5 MB" />
                <p className="helper-text m-0">Você revisa a prévia, sem duplicados, antes de importar.</p>
                <div className="grid min-w-0 gap-3 min-[560px]:grid-cols-2 [&>.file-field]:col-span-full">
                  <label>Destino<select value={importDestinationType} onChange={(event) => { const next = event.target.value as "account" | "card"; setImportDestinationType(next); setImportDestinationId(next === "account" ? accounts[0]?.id ?? "" : cards[0]?.id ?? ""); setImportPreview([]); setImportFileName(""); }}><option value="account">Conta</option><option value="card">Cartão</option></select></label>
                  <label>{importDestinationType === "account" ? "Conta" : "Cartão"}<select value={importDestinationId} onChange={(event) => { setImportDestinationId(event.target.value); setImportPreview([]); setImportFileName(""); }} required><option value="">Selecione</option>{(importDestinationType === "account" ? accounts : cards).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
                  <FileField label="Arquivo CSV ou OFX" accept=".csv,.ofx,text/csv,application/x-ofx" disabled={busy} fileName={importFileName} onFile={(file) => void previewStatementFile(file)} />
                </div>
                {importPreview.length > 0 && <>
                  <SectionHeader as="h3" title="Prévia do extrato" caption={`${importPreview.filter((row) => !row.duplicate).length} novos · ${importPreview.filter((row) => row.duplicate).length} duplicados`} className="border-t border-border pt-4" />
                  <ul className="import-preview-list m-0 grid list-none p-0">{importPreview.slice(0, 30).map((row, index) => <li key={row.dedupeKey + index} data-duplicate={row.duplicate ? "true" : "false"} className={"flex min-w-0 items-center gap-3 border-t border-border py-3 first:border-t-0 first:pt-0" + (row.duplicate ? " opacity-60" : "")}>
                    <TransactionGlyph kind={row.kind} description={row.description} size={32} />
                    <span className="grid min-w-0 flex-1 gap-0.5">
                      <strong className="import-preview-title truncate text-body font-medium text-foreground">{row.description}</strong>
                      <small className="truncate text-caption text-muted-foreground">{formatDateBR(row.date)} · {row.duplicate ? "Já importado — será ignorado" : "Novo — será criado como realizado"}</small>
                    </span>
                    <Money value={row.kind === "income" ? absCents(BigInt(row.amountCents)) : -absCents(BigInt(row.amountCents))} sign="always" tone={row.kind === "income" ? "positive" : "foreground"} className="shrink-0 text-body" />
                  </li>)}</ul>
                  {importPreview.length > 30 && <p className="helper-text m-0">Mostrando 30 de {importPreview.length} linhas; o lote completo será processado após sua confirmação.</p>}
                  <div className="flex flex-wrap gap-2"><Button variant="primary" className="min-h-11 flex-1 sm:flex-none lg:min-h-10" onClick={() => void confirmStatementImport()} disabled={busy || importPreview.every((row) => row.duplicate)}>Confirmar importação</Button><Button variant="quiet" className="min-h-11 lg:min-h-9" onClick={() => { setImportPreview([]); setImportFileName(""); setNotice("Prévia descartada."); }} disabled={busy}>Descartar prévia</Button></div>
                </>}
              </section>
              
              
              
              <section className={"subpanel grid min-w-0 content-start gap-4 rounded-card border border-border-soft bg-card shadow-surface p-4 lg:p-6"} hidden={gastosView !== "planejar"} id="gastos-recorrencias" aria-labelledby="recurrences-title">
                <SectionHeader title="Recorrências" titleId="recurrences-title" icon={Repeat} caption={plural(recurrences.filter((rule) => rule.is_active).length, "ativa", "ativas")} />
                <FormSheet {...sheet("recurrence")} label="Criar recorrência" title="Criar recorrência"><FormGrid onSubmit={(event) => void createRecurrence(event)}>
                  <label>Nome da regra<input value={recurrenceName} onChange={(event) => setRecurrenceName(event.target.value)} maxLength={100} placeholder="Ex.: Aluguel, salário, academia" required /></label>
                  <label>Tipo<select value={recurrenceKind} onChange={(event) => { const nextKind = event.target.value as "income" | "expense"; setRecurrenceKind(nextKind); setRecurrenceCategoryId(""); if (nextKind === "income") setRecurrenceCardId(""); }}><option value="expense">Despesa</option><option value="income">Receita</option></select></label>
                  <label>Valor (R$)<input inputMode="decimal" value={recurrenceAmount} onChange={(event) => setRecurrenceAmount(formatBrlInput(event.target.value))} placeholder="0,00" required /></label>
                  <label>Frequência<select value={recurrenceFrequency} onChange={(event) => setRecurrenceFrequency(event.target.value as RecurrenceRow["frequency"])}><option value="daily">Diária</option><option value="weekly">Semanal</option><option value="biweekly">Quinzenal</option><option value="monthly">Mensal</option><option value="yearly">Anual</option><option value="interval">A cada intervalo de dias</option></select></label>
                  {recurrenceFrequency === "interval" && <label>Intervalo em dias<input type="number" min="1" max="366" value={recurrenceInterval} onChange={(event) => setRecurrenceInterval(event.target.value)} required /></label>}
                  {recurrenceFrequency === "weekly" && <label>Dia da semana<select value={recurrenceWeekday} onChange={(event) => setRecurrenceWeekday(event.target.value)}>{["Domingo","Segunda-feira","Terça-feira","Quarta-feira","Quinta-feira","Sexta-feira","Sábado"].map((day,index) => <option key={day} value={index}>{day}</option>)}</select></label>}
                  {(recurrenceFrequency === "monthly" || recurrenceFrequency === "yearly") && <label>Dia do mês<input type="number" min="1" max="31" value={recurrenceMonthDay} onChange={(event) => setRecurrenceMonthDay(event.target.value)} required /></label>}
                  {recurrenceFrequency === "yearly" && <label>Mês<select value={recurrenceMonth} onChange={(event) => setRecurrenceMonth(event.target.value)}>{["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"].map((month,index) => <option key={month} value={index+1}>{month}</option>)}</select></label>}
                  <DatePicker label="Começa em" value={recurrenceStart} onChange={(value) => setRecurrenceStart(value)} required />
                  <DatePicker label="Termina em (opcional)" min={recurrenceStart} value={recurrenceEnd} onChange={(value) => setRecurrenceEnd(value)} />
                  <CategoryCombobox {...categoryPickerProps} label="Categoria" kind={recurrenceKind} value={recurrenceCategoryId} onChange={setRecurrenceCategoryId} />
                  <label>Conta<select value={recurrenceAccountId} onChange={(event) => { setRecurrenceAccountId(event.target.value); if (event.target.value) setRecurrenceCardId(""); }}><option value="">Não vinculada</option>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></label>
                  <label>Cartão<select value={recurrenceCardId} onChange={(event) => { setRecurrenceCardId(event.target.value); if (event.target.value) setRecurrenceAccountId(""); }} disabled={recurrenceKind !== "expense"}><option value="">Não vincular cartão</option>{cards.map((card) => <option key={card.id} value={card.id}>{card.name} · final {card.last_four}</option>)}</select></label>
                  <FormSubmit disabled={busy}>Criar recorrência</FormSubmit>
                </FormGrid></FormSheet>
                {!dataLoaded ? <ListSkeleton rows={2} /> : recurrences.length === 0 ? <EmptyState icon={Repeat} compact title="Nenhuma recorrência">Cadastre uma regra para acompanhar despesas e receitas periódicas.</EmptyState> : <ul className="recurrence-list m-0 grid list-none p-0">{recurrences.map((rule) => <li key={rule.id} className="flex min-w-0 items-center gap-3 border-t border-border py-3 first:border-t-0 first:pt-0" data-active={rule.is_active ? "true" : "false"}>
                  <span className={rule.kind === "income" ? "tx-icon is-income" : "tx-icon is-expense"} aria-hidden="true"><Repeat size={18} strokeWidth={1.75} /></span>
                  <span className="grid min-w-0 flex-1 gap-0.5">
                    <strong className="truncate text-body font-medium text-foreground">{rule.name}</strong>
                    <small className="truncate text-caption text-muted-foreground"><span className="sr-only">{rule.kind === "income" ? "Receita" : "Despesa"} · </span>{({daily:"Diária",weekly:"Semanal",biweekly:"Quinzenal",monthly:"Mensal",yearly:"Anual",interval:"Por intervalo"})[rule.frequency]} · próx. <span className="tabular-nums">{formatDateBR(rule.next_occurrence_on)}</span></small>
                  </span>
                  <span className="grid shrink-0 justify-items-end gap-1">
                    <Money value={flowCents(rule.kind, rule.amount)} sign="always" tone={rule.kind === "income" ? "positive" : "foreground"} className="text-body" />
                    {!rule.is_active && <Badge tone="neutral">Pausada</Badge>}
                  </span>
                  <ActionsMenu label={`Ações da recorrência ${rule.name}`} disabled={busy} className="my-0 mr-[-10px]"
                    items={[{ label: rule.is_active ? "Pausar" : "Reativar", icon: rule.is_active ? Pause : Play, onSelect: () => void toggleRecurrence(rule) }]} />
                </li>)}</ul>}
                <p className="helper-text m-0">A regra agenda a próxima data; ainda não cria lançamentos sozinha.</p>
              </section>
              <TransactionsList
                hidden={gastosView !== "lancamentos"}
                loading={!dataLoaded}
                today={todayInBrazil()}
                transactions={transactions}
                categories={categories}
                accounts={accounts}
                cards={cards}
                cardInstallments={cardInstallments}
                month={transactionsMonth}
                onMonthChange={setTransactionsMonth}
                receiptTransactionIds={receiptTransactionIds}
                busy={busy}
                limit={transactionLimit}
                onShowMore={() => setTransactionLimit((limit) => limit + TRANSACTION_PAGE_SIZE)}
                expandedId={expandedTransactionId}
                onToggleExpanded={setExpandedTransactionId}
                editingId={editingTransactionId}
                renderEditForm={(item) => <form className="transaction-edit-form grid grid-cols-2 gap-3 rounded-card border border-border-soft bg-card shadow-surface p-3 sm:p-4" onSubmit={(event) => { event.preventDefault(); void saveTransactionEdit(item); }}>
                  <label className="col-span-2">Descrição<input value={editDescription} onChange={(event) => setEditDescription(event.target.value)} maxLength={240} required /></label>
                  <label>Valor (R$)<input inputMode="decimal" className="tabular-nums" value={editAmount} onChange={(event) => setEditAmount(formatBrlInput(event.target.value))} required /></label>
                  <DatePicker label="Data" value={editDate} onChange={(value) => setEditDate(value)} required />
                  <label className="col-span-2 sm:col-span-1">Situação<select value={editStatus} onChange={(event) => setEditStatus(event.target.value as "paid" | "planned")}><option value="paid">Realizado</option><option value="planned">Previsto</option></select></label>
                  <div className="col-span-2 flex flex-wrap gap-2">
                    <Button variant="primary" type="submit" className="min-h-11 flex-1 sm:flex-none lg:min-h-10" disabled={busy}>Salvar alterações</Button>
                    <Button variant="quiet" className="min-h-11 lg:min-h-9" disabled={busy} onClick={() => setEditingTransactionId(null)}>Cancelar</Button>
                  </div>
                </form>}
                onNew={() => openTransactionForm("expense")}
                onEdit={(item) => { setExpandedTransactionId(item.id); beginTransactionEdit(item); }}
                onDelete={deleteTransaction}
                onOpenReceipt={(id) => void openReceiptFile(id)}
              />
            </section>


            <ReportsPanel hidden={activeTab !== "relatorios"} currentDate={currentBudgetDate} transactions={transactions} categories={categories} />
            <section className="panel grid min-w-0 content-start gap-4 rounded-card border border-border-soft bg-card shadow-surface p-4 lg:p-6" id="conta-assistente" hidden={activeTab !== "conta"} aria-labelledby="assistant-title">
              <header className="grid gap-1"><span className="text-caption font-semibold tracking-wide text-primary uppercase">Inteligência artificial com controle</span>
              <h2 id="assistant-title" className="m-0 text-section font-semibold tracking-tight text-foreground">Assistente financeiro</h2></header>
              <p className="m-0 text-[13px] text-muted-foreground">Faça uma pergunta sobre seus lançamentos recentes. Nenhum dado é enviado sem sua confirmação explícita nesta solicitação.</p>
              <form className="assistant-form" onSubmit={(event) => void askAssistant(event)}>
                <label>Pergunta<textarea value={assistantQuestion} onChange={(event) => setAssistantQuestion(event.target.value)} maxLength={1000} rows={3} placeholder="Ex.: Quais despesas recentes devo revisar?" required /></label>
                <label className="consent-row"><input type="checkbox" checked={assistantConsent} disabled={busy} onChange={(event) => setAssistantConsent(event.target.checked)} /> Li e autorizo o envio da pergunta e dos até 20 lançamentos recentes à IA para gerar esta resposta. O envio ocorre somente ao tocar em Perguntar.</label>
                <FormSubmit disabled={busy || !assistantConsent || assistantQuestion.trim().length < 2}>Perguntar</FormSubmit>
              </form>
              {assistantAnswer && <p className="assistant-answer" role="status">{assistantAnswer}</p>}
            </section>

            <section className="panel grid min-w-0 content-start gap-4 rounded-card border border-border-soft bg-card shadow-surface p-4 lg:p-6" id="conta-comprovante" hidden={activeTab !== "conta"} aria-labelledby="receipt-title">
              <header className="grid gap-1"><span className="text-caption font-semibold tracking-wide text-primary uppercase">Leitura assistida</span>
              <h2 id="receipt-title" className="m-0 text-section font-semibold tracking-tight text-foreground">Ler comprovante</h2></header>
              <p className="m-0 text-[13px] text-muted-foreground">Envie um PDF ou imagem para extrair uma prévia. O arquivo é processado em memória; esta etapa não armazena o anexo.</p>
              <form className="assistant-form" onSubmit={(event) => void readReceipt(event)}>
                <FileField label="Arquivo" accept="application/pdf,image/jpeg,image/png,image/webp" disabled={busy} fileName={receiptFile?.name} onFile={(file) => { setReceiptFile(file ?? null); setReceiptDraft(null); setReceiptConsent(false); }} />
                <label className="consent-row"><input type="checkbox" checked={receiptConsent} disabled={busy} onChange={(event) => setReceiptConsent(event.target.checked)} /> Autorizo o envio deste arquivo à IA para leitura e extração de uma prévia.</label>
                <FormSubmit disabled={busy || !receiptFile || !receiptConsent}>Analisar comprovante</FormSubmit>
              </form>
              {receiptDraft && <div className="receipt-preview">
                <strong>{receiptDraft.sufficient ? "Revise os dados extraídos" : "Não foi possível extrair um lançamento único"}</strong>
                {receiptDraft.sufficient && <div className="receipt-edit-grid">
                  <label>Descrição<input value={receiptDraft.description ?? ""} onChange={(event) => patchReceiptDraft("description", event.target.value)} maxLength={80} required /></label>
                  <label>Tipo<select value={receiptDraft.kind ?? "expense"} onChange={(event) => patchReceiptDraft("kind", event.target.value as "income" | "expense")}><option value="expense">Despesa</option><option value="income">Receita</option></select></label>
                  <label>Valor (R$)<input inputMode="decimal" value={receiptDraft.amount ?? ""} onChange={(event) => patchReceiptDraft("amount", formatBrlInput(event.target.value))} placeholder="0,00" required /></label>
                  <DatePicker label="Data" value={receiptDraft.date ?? ""} onChange={(value) => patchReceiptDraft("date", value)} required />
                  <CategoryCombobox {...categoryPickerProps} label="Categoria" kind={receiptDraft.kind ?? "expense"} value={categories.find((category) => category.kind === (receiptDraft.kind ?? "expense") && category.name.toLowerCase() === (receiptDraft.category ?? "").trim().toLowerCase())?.id ?? ""} onChange={(id) => patchReceiptDraft("category", categories.find((category) => category.id === id)?.name ?? null)} />
                  <label>Forma de pagamento<input value={receiptDraft.payment_method ?? ""} onChange={(event) => patchReceiptDraft("payment_method", event.target.value || null)} maxLength={40} placeholder="Opcional" /></label>
                </div>}
                {receiptDraft.warnings.length > 0 && <ul>{receiptDraft.warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul>}
                {receiptDraft.sufficient && <><label>Conta para registrar<select value={receiptAccountId} onChange={(event) => setReceiptAccountId(event.target.value)}><option value="">Selecione</option>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></label>{receiptDraft.installment_count && receiptDraft.installment_count > 1 && <p>Parcelamento identificado ({receiptDraft.installment_count} vezes). O registro parcelado ainda não está habilitado neste fluxo.</p>}<button className="primary-button" type="button" disabled={busy || !receiptAccountId || Boolean(receiptDraft.installment_count && receiptDraft.installment_count > 1)} onClick={() => void confirmReceiptDraft()}>Confirmar e criar lançamento</button></>}
              </div>}
              <p className="muted-copy">A confirmação cria somente o lançamento. O comprovante original fica armazenado em área privada, vinculado ao lançamento e acessível somente à sua conta.</p>
            </section>

            <section className="panel coming-panel grid min-w-0 content-start gap-4 rounded-card border border-border-soft bg-card shadow-surface p-4 lg:p-6 border-dashed bg-transparent" id="conta-proximos-passos" hidden={activeTab !== "conta"} aria-labelledby="coming-title"><span className="text-caption font-semibold tracking-wide text-primary uppercase">Próximas conexões</span><h2 id="coming-title" className="m-0 text-section font-semibold tracking-tight text-foreground">Seu financeiro em expansão</h2><p className="m-0 text-[13px] text-muted-foreground">As integrações externas dependem da configuração de cada serviço. Nenhuma automação ou notificação é ativada sem a autorização necessária.</p></section>
            {coreLoadError && !notice && <div className="toast toast-error" role="alert"><span>{coreLoadError}</span><button type="button" className="toast-action" onClick={retryLoad}>Tentar novamente</button><button type="button" className="icon-button" aria-label="Fechar aviso" onClick={() => setCoreLoadError(null)}><X size={16} strokeWidth={1.75} aria-hidden="true" /></button></div>}
            {notice && <div className="toast" role="status" aria-live="polite"><span>{notice}</span><button type="button" className="icon-button" aria-label="Fechar aviso" onClick={() => setNotice("")}><X size={16} strokeWidth={1.75} aria-hidden="true" /></button></div>}
          </section>

          </div>
          <Modal open={investmentDialog !== null} size="form"
            title={investmentDialog?.mode === "edit" ? "Editar investimento" : "Adicionar investimento"}
            description={investmentDialog?.mode === "edit" ? "Atualize o cadastro. Valores mudam pelo histórico de operações." : "Registre o que você já tem ou acabou de aplicar"}
            onClose={() => setInvestmentDialog(null)}>
            {investmentDialog && <InvestmentForm
              key={investmentDialog.mode === "edit" ? investmentDialog.asset.id : "novo-" + (investmentDialog.kind ?? "tipo")}
              mode={investmentDialog.mode}
              initialKind={investmentDialog.mode === "create" ? investmentDialog.kind : null}
              initialDraft={investmentDialog.mode === "edit" ? draftFromAsset(investmentDialog.asset, todayInBrazil()) : undefined}
              currentSymbol={investmentDialog.mode === "edit" ? investmentDialog.asset.symbol : undefined}
              currentMetadata={investmentDialog.mode === "edit" ? investmentDialog.asset.metadata : undefined}
              today={todayInBrazil()}
              busy={busy}
              onSubmit={saveInvestment}
              onClose={() => setInvestmentDialog(null)}
            />}
          </Modal>
          <QuickEntryModal open={quickEntryOpen} step={quickEntryStep} kind={txKind} form={transactionForm} onBack={() => setQuickEntryStep("choose")} onClose={() => setQuickEntryOpen(false)} onSelect={openTransactionForm} onOpenPlanning={() => { setQuickEntryOpen(false); goTo("planejamento"); }} />
        </>)}
      </div>
      <Toaster />
      </TooltipProvider>
    </main>
  );
}