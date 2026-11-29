import { createClient } from "npm:@supabase/supabase-js@2";
import { authenticateRequest } from "../_shared/auth.ts";
import {
  handleOptions, internalError, isAllowedOrigin, isJsonRequest, jsonResponse,
  methodNotAllowed, originNotAllowedResponse, readJsonObject,
} from "../_shared/http.ts";

const PAGE_SIZE = 1_000;
const MAX_ROWS_PER_TABLE = 50_000;

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("origin");
  if (!isAllowedOrigin(origin)) return originNotAllowedResponse(origin);
  if (request.method === "OPTIONS") return handleOptions(request);
  if (request.method !== "POST") return methodNotAllowed(["POST", "OPTIONS"], origin);
  const auth = await authenticateRequest(request);
  if (!auth.ok) return auth.response;
  if (!isJsonRequest(request)) return jsonResponse({ error: { code: "INVALID_CONTENT_TYPE", message: "Envie conteúdo JSON." } }, 415, origin);
  const body = await readJsonObject(request, 1_024);
  if (!body || body.action !== "exportar" || Object.keys(body).length !== 1) {
    return jsonResponse({ error: { code: "INVALID_REQUEST", message: "Ação de exportação inválida." } }, 400, origin);
  }

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!url || !anonKey || !serviceRoleKey || !token) return jsonResponse({ error: { code: "SERVER_CONFIGURATION", message: "Serviço indisponível." } }, 503, origin);

  const db = createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const serviceDb = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const userId = auth.context.user.id;
  try {
    const tableNames = [
      "accounts", "cards", "categories", "transactions", "recurrence_rules",
      "budgets", "goals", "goal_contributions", "income_goals", "income_events",
      "investment_assets", "investment_operations", "overtime_entries",
      "overtime_conversion_batches", "receivables", "receivable_loans",
      "receivable_repayments", "liabilities", "tangible_assets", "net_worth_snapshots",
      "card_invoice_payments", "card_invoice_installments", "radar_alerts", "radar_fires",
      "import_batches", "import_items", "receipt_files", "whatsapp_links",
      "whatsapp_pending_transactions",
    ];
    const [profile, settings] = await Promise.all([
      db.from("profiles").select("*").eq("id", userId).maybeSingle(),
      db.from("settings").select("*").eq("user_id", userId).maybeSingle(),
    ]);
    if (profile.error || settings.error) return internalError(origin);
    const tables = await Promise.all(tableNames.map(async (table) => {
      const rows: unknown[] = [];
      for (let offset = 0; offset <= MAX_ROWS_PER_TABLE; offset += PAGE_SIZE) {
        // Esta fila é intencionalmente service-role-only; a consulta privilegiada
        // continua estritamente limitada ao user_id derivado do JWT validado.
        const client = table === "whatsapp_pending_transactions" ? serviceDb : db;
        const { data, error } = await client.from(table).select("*")
          .eq("user_id", userId).range(offset, offset + PAGE_SIZE - 1);
        if (error) throw error;
        rows.push(...(data ?? []));
        if (rows.length > MAX_ROWS_PER_TABLE) throw new RangeError("Exportação excede o limite de linhas por tabela.");
        if ((data?.length ?? 0) < PAGE_SIZE) return rows;
      }
      throw new RangeError("Exportação excede o limite de linhas por tabela.");
    }));
    const exportedTables: Record<string, unknown[]> = Object.fromEntries(
      tableNames.map((name, index) => [name, tables[index]]),
    );
    const totalRows = Object.values(exportedTables).reduce((total, rows) => total + rows.length, 0);
    if (totalRows > 50_000) {
      return jsonResponse({ error: { code: "EXPORT_TOO_LARGE", message: "A exportação excede o limite seguro. Solicite um arquivo por período." } }, 413, origin);
    }
    const receiptRows = exportedTables.receipt_files ?? [];
    const receiptDownloads: Array<{ receipt_id: string; download_url: string; expires_at: string }> = [];
    const receiptBucket = db.storage.from("receipt-files");
    for (let offset = 0; offset < receiptRows.length; offset += 100) {
      const batch = receiptRows.slice(offset, offset + 100);
      const paths = batch.map((row) => {
        if (!row || typeof row !== "object" || !("storage_path" in row) || typeof row.storage_path !== "string") {
          throw new TypeError("Registro de comprovante inválido na exportação.");
        }
        if (!row.storage_path.startsWith(`${userId}/`)) {
          throw new TypeError("Caminho de comprovante fora da conta autenticada.");
        }
        return row.storage_path;
      });
      const { data, error } = await receiptBucket.createSignedUrls(paths, 3600);
      if (error || !data || data.length !== batch.length) throw new Error("Não foi possível preparar os comprovantes da exportação.");
      for (let index = 0; index < batch.length; index++) {
        const row = batch[index] as { id?: unknown };
        const signed = data[index];
        if (!signed.signedUrl || signed.error) throw new Error("Não foi possível preparar um comprovante da exportação.");
        receiptDownloads.push({
          receipt_id: typeof row.id === "string" ? row.id : "",
          download_url: signed.signedUrl,
          expires_at: new Date(Date.now() + 3600_000).toISOString(),
        });
      }
    }
    return jsonResponse({
      data: {
        schema_version: 2,
        exported_at: new Date().toISOString(),
        user: { id: userId, email: auth.context.user.email ?? null },
        profile: profile.data,
        settings: settings.data,
        tables: exportedTables,
        receipt_downloads: receiptDownloads,
        receipt_downloads_expire_in_seconds: 3600,
        excluded_sensitive_data: ["push_subscriptions", "whatsapp_link_codes", "whatsapp_inbox", "whatsapp_outbox", "ai_usage", "ai_usage_reservations", "rate_limit_buckets", "push_deliveries", "push_delivery_attempts"],
      },
    }, 200, origin);
  } catch (error) {
    if (error instanceof RangeError) return jsonResponse({ error: { code: "EXPORT_TOO_LARGE", message: "A exportação excede o limite seguro. Solicite um arquivo por período." } }, 413, origin);
    console.error("exportar-dados failed", error);
    return internalError(origin);
  }
});
