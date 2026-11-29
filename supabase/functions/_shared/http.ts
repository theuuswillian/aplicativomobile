export type JsonRecord = Record<string, unknown>;

/**
 * Normaliza uma origem para comparação exata: remove espaços, aspas acidentais e a barra final,
 * e põe esquema/host em minúsculas. Não aceita curingas nem caminhos.
 */
export function normalizeOrigin(value: string): string | null {
  const trimmed = value.trim().replace(/^["']|["']$/g, "").trim().replace(/\/+$/, "");
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.pathname !== "/" || url.search || url.hash || url.username || url.password) return null;
    return url.origin.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Lê APP_ORIGIN como uma origem exata ou uma lista separada por vírgulas
 * (ex.: produção e, opcionalmente, um Preview). Valores malformados são ignorados.
 */
export function parseAllowedOrigins(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw.split(",").map(normalizeOrigin).filter((origin): origin is string => origin !== null);
}

function configuredOrigins(): string[] {
  const deno = (globalThis as typeof globalThis & {
    Deno?: { env: { get(name: string): string | undefined } };
  }).Deno;
  return parseAllowedOrigins(deno?.env.get("APP_ORIGIN"));
}

function matchOrigin(origin: string | null): string | null {
  if (origin === null) return null;
  const normalized = normalizeOrigin(origin);
  if (!normalized) return null;
  return configuredOrigins().includes(normalized) ? origin : null;
}

const corsHeaders = (origin: string | null): HeadersInit => {
  const headers: Record<string, string> = {
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-supabase-api-version",
    "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
    "Access-Control-Max-Age": "600",
    "Vary": "Origin",
  };

  const allowed = matchOrigin(origin);
  if (allowed) headers["Access-Control-Allow-Origin"] = allowed;

  return headers;
};

export function isAllowedOrigin(origin: string | null): boolean {
  if (origin === null) return true;
  return matchOrigin(origin) !== null;
}

export function originNotAllowedResponse(origin: string | null): Response {
  return jsonResponse(
    { error: { code: "ORIGIN_NOT_ALLOWED", message: "Origem não permitida." } },
    403,
    origin,
  );
}

export function jsonResponse(
  body: JsonRecord,
  status = 200,
  origin: string | null = null,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders(origin),
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export function handleOptions(request: Request): Response {
  return new Response(null, {
    status: 204,
    headers: corsHeaders(request.headers.get("origin")),
  });
}

export function methodNotAllowed(
  allowed: string[],
  origin: string | null,
): Response {
  const response = jsonResponse(
    { error: { code: "METHOD_NOT_ALLOWED", message: "Método não permitido." } },
    405,
    origin,
  );
  response.headers.set("Allow", allowed.join(", "));
  return response;
}

export function invalidRequest(
  message = "Requisição inválida.",
  origin: string | null = null,
): Response {
  return jsonResponse(
    { error: { code: "INVALID_REQUEST", message } },
    400,
    origin,
  );
}

export function internalError(origin: string | null): Response {
  return jsonResponse(
    { error: { code: "INTERNAL_ERROR", message: "Não foi possível concluir a operação." } },
    500,
    origin,
  );
}

export function isJsonRequest(request: Request): boolean {
  const contentType = request.headers.get("content-type");
  if (!contentType) return false;
  const mediaType = contentType.split(";", 1)[0].trim().toLowerCase();
  return mediaType === "application/json";
}

export async function readJsonObject(
  request: Request,
  maxBytes = 16_384,
): Promise<JsonRecord | null> {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > maxBytes) return null;

  if (!request.body) return null;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    const raw = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
    return value as JsonRecord;
  } catch {
    return null;
  }
}
