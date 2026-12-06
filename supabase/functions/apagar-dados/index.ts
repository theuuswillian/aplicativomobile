import { createClient } from "npm:@supabase/supabase-js@2";
import { authenticateRequest } from "../_shared/auth.ts";
import { listUserReceiptPaths, RECEIPT_BUCKET, removeReceiptPaths } from "../_shared/receipt-storage.ts";
import {
  handleOptions, internalError, isAllowedOrigin, isJsonRequest, jsonResponse,
  methodNotAllowed, originNotAllowedResponse, readJsonObject,
} from "../_shared/http.ts";

// Apaga todos os dados financeiros do usuário autenticado e mantém a conta,
// o perfil, os ajustes e os vínculos. Os registros são removidos pela RPC
// reset_my_data (sob o JWT do próprio usuário). Os comprovantes são removidos
// do Storage ANTES de apagar o banco: se a remoção falhar, nada foi apagado
// e a operação pode ser repetida; na ordem inversa, os arquivos ficariam
// órfãos no Storage sem referência no banco.
Deno.serve(async (request: Request) => {
  const origin = request.headers.get("origin");
  if (!isAllowedOrigin(origin)) return originNotAllowedResponse(origin);
  if (request.method === "OPTIONS") return handleOptions(request);
  if (request.method !== "POST") return methodNotAllowed(["POST", "OPTIONS"], origin);
  const auth = await authenticateRequest(request);
  if (!auth.ok) return auth.response;
  if (!isJsonRequest(request)) return jsonResponse({ error: { code: "INVALID_CONTENT_TYPE", message: "Envie conteúdo JSON." } }, 415, origin);

  const body = await readJsonObject(request, 1_024);
  if (!body || body.confirmation !== "APAGAR" || Object.keys(body).length !== 1) {
    return jsonResponse({ error: { code: "CONFIRMATION_REQUIRED", message: "Confirme digitando APAGAR." } }, 400, origin);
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
        return jsonResponse({ error: { code: "TOO_MANY_RECEIPTS", message: "Há muitos comprovantes para apagar com segurança nesta operação." } }, 413, origin);
      }
      return internalError(origin);
    }

    // Remove os arquivos do Storage antes de apagar os registros do banco.
    // Se algum lote falhar, aborta sem tocar no banco: os comprovantes
    // continuam referenciados e a operação pode ser repetida.
    const removal = await removeReceiptPaths(bucket, listing.paths, { stopOnError: true });
    if (removal.pending > 0) return internalError(origin);

    const { error: resetError } = await auth.context.supabase.rpc("reset_my_data");
    if (resetError) return internalError(origin);

    return jsonResponse({
      data: { reset: true, removed_receipts: removal.removed, pending_receipts: 0 },
    }, 200, origin);
  } catch { return internalError(origin); }
});
