import { createClient } from "npm:@supabase/supabase-js@2";
import { authenticateRequest } from "../_shared/auth.ts";
import { hasRecentAuthentication } from "../_shared/recent-auth.ts";
import { listUserReceiptPaths, RECEIPT_BUCKET, removeReceiptPaths } from "../_shared/receipt-storage.ts";
import {
  handleOptions, internalError, isAllowedOrigin, isJsonRequest, jsonResponse,
  methodNotAllowed, originNotAllowedResponse, readJsonObject,
} from "../_shared/http.ts";

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("origin");
  if (!isAllowedOrigin(origin)) return originNotAllowedResponse(origin);
  if (request.method === "OPTIONS") return handleOptions(request);
  if (request.method !== "POST") return methodNotAllowed(["POST", "OPTIONS"], origin);
  const auth = await authenticateRequest(request);
  if (!auth.ok) return auth.response;
  if (!isJsonRequest(request)) return jsonResponse({ error: { code: "INVALID_CONTENT_TYPE", message: "Envie conteúdo JSON." } }, 415, origin);

  const body = await readJsonObject(request, 1_024);
  if (!body || body.confirmation !== "EXCLUIR_CONTA" || Object.keys(body).length !== 1) {
    return jsonResponse({ error: { code: "CONFIRMATION_REQUIRED", message: "Confirme a exclusão digitando EXCLUIR_CONTA." } }, 400, origin);
  }

  const bearer = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  let authTime: unknown = null;
  try {
    const payload = bearer?.split(".")[1];
    if (payload) {
      const normalized = payload.replace(/-/g, "+").replace(/_/g, "/");
      const decoded = atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "="));
      const claims = JSON.parse(decoded) as { auth_time?: unknown };
      authTime = claims.auth_time;
    }
  } catch { authTime = null; }
  if (!hasRecentAuthentication(authTime)) {
    return jsonResponse({ error: { code: "RECENT_AUTH_REQUIRED", message: "Confirme sua senha novamente antes de excluir a conta." } }, 403, origin);
  }

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return jsonResponse({ error: { code: "SERVER_CONFIGURATION", message: "Serviço indisponível." } }, 503, origin);

  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const userId = auth.context.user.id;
  try {
    const bucket = admin.storage.from(RECEIPT_BUCKET);
    const listing = await listUserReceiptPaths(bucket, userId);
    if (!listing.ok) {
      if (listing.reason === "too_many") {
        return jsonResponse({ error: { code: "TOO_MANY_RECEIPTS", message: "Há muitos comprovantes para excluir com segurança nesta operação." } }, 413, origin);
      }
      return internalError(origin);
    }
    const paths = listing.paths;

    // Remove os comprovantes do Storage ANTES de apagar o banco: se a
    // remoção falhar, nada foi apagado e a operação pode ser repetida. Na
    // ordem inversa, uma falha no Storage deixaria a conta viva sem dados e
    // com arquivos órfãos sem referência no banco.
    const removal = await removeReceiptPaths(bucket, paths, { stopOnError: true });
    if (removal.pending > 0) return internalError(origin);

    const { error: cleanupError } = await admin.rpc("delete_user_financial_data", { p_user_id: userId });
    if (cleanupError) return internalError(origin);

    const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
    if (deleteError) return internalError(origin);
    return jsonResponse({ data: { deleted: true, removed_receipts: paths.length } }, 200, origin);
  } catch { return internalError(origin); }
});
