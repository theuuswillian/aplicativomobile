import { describe, expect, it } from "vitest";
import {
  isPushSubscriptionId,
  validatePushSubscription,
} from "../supabase/functions/_shared/push-validation";
import {
  base64UrlBytes,
  createVapidAuthorization,
  encryptWebPushPayload,
  toArrayBuffer,
} from "../supabase/functions/_shared/push-webpush";

// Regras de domínio do Push, espelhadas em supabase/functions/_shared/push-validation.ts
// e push-webpush.ts (usadas por push-inscricoes e push-worker). O push-worker só é
// chamado server-to-server pelo radar-worker; não há disparo direto pelo cron.

function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function subscriptionKeys(): { p256dh: string; auth_key: string } {
  const p256dh = new Uint8Array(65);
  p256dh[0] = 4;
  for (let index = 1; index < 65; index++) p256dh[index] = index;
  const auth = new Uint8Array(16);
  for (let index = 0; index < 16; index++) auth[index] = index + 1;
  return { p256dh: base64Url(p256dh), auth_key: base64Url(auth) };
}

function subscription(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    endpoint: "https://fcm.googleapis.com/wp/abc123",
    ...subscriptionKeys(),
    ...overrides,
  };
}

async function vapidKeyPair(): Promise<{ publicKey: string; privateKey: string }> {
  const pair = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  );
  const publicKey = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const privateKey = new Uint8Array(await crypto.subtle.exportKey("pkcs8", pair.privateKey));
  return { publicKey: base64Url(publicKey), privateKey: base64Url(privateKey) };
}

async function clientPublicKey(): Promise<string> {
  const pair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  return base64Url(new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey)));
}

describe("validatePushSubscription — inscrição de dispositivo", () => {
  it("aceita inscrições dos provedores confiáveis e normaliza user_agent ausente para null", () => {
    const keys = subscriptionKeys();
    expect(validatePushSubscription(subscription())).toEqual({
      ok: true,
      value: { endpoint: "https://fcm.googleapis.com/wp/abc123", ...keys, user_agent: null },
    });
    for (const endpoint of [
      "https://updates.push.services.mozilla.com/wpush/v2/abc",
      "https://web.push.apple.com/abc",
      "https://example.notify.windows.com/abc",
    ]) {
      expect(validatePushSubscription(subscription({ endpoint })).ok).toBe(true);
    }
  });

  it("rejeita endpoint fora dos provedores confiáveis ou fora do formato canônico", () => {
    expect(validatePushSubscription(subscription({ endpoint: "http://fcm.googleapis.com/x" }))).toEqual({ ok: false });
    expect(validatePushSubscription(subscription({ endpoint: "https://example.com/x" }))).toEqual({ ok: false });
    expect(validatePushSubscription(subscription({ endpoint: "https://fcm.googleapis.com/x#frag" }))).toEqual({ ok: false });
    expect(validatePushSubscription(subscription({ endpoint: "https://user:pass@fcm.googleapis.com/x" }))).toEqual({ ok: false });
    // Sem caminho, a URL canônica ganha "/" e deixa de ser idêntica à informada.
    expect(validatePushSubscription(subscription({ endpoint: "https://fcm.googleapis.com" }))).toEqual({ ok: false });
    expect(validatePushSubscription(subscription({ endpoint: "não-é-url" }))).toEqual({ ok: false });
    expect(validatePushSubscription(subscription({ endpoint: "x".repeat(2049) }))).toEqual({ ok: false });
  });

  it("exige chaves Web Push com o tamanho decodificado exato (65 e 16 bytes)", () => {
    const keys = subscriptionKeys();
    expect(validatePushSubscription(subscription({ p256dh: base64Url(new Uint8Array(64)) }))).toEqual({ ok: false });
    expect(validatePushSubscription(subscription({ auth_key: base64Url(new Uint8Array(15)) }))).toEqual({ ok: false });
    expect(validatePushSubscription(subscription({ p256dh: "caracteres inválidos!" }))).toEqual({ ok: false });
    expect(validatePushSubscription(subscription({ p256dh: keys.p256dh, auth_key: keys.auth_key })).ok).toBe(true);
  });

  it("rejeita user_agent longo demais, chave desconhecida e valor que não é objeto", () => {
    expect(validatePushSubscription(subscription({ user_agent: "x".repeat(257) }))).toEqual({ ok: false });
    expect(validatePushSubscription(subscription({ user_agent: "Mozilla/5.0" })).ok).toBe(true);
    expect(validatePushSubscription(subscription({ user_agent: null })).ok).toBe(true);
    expect(validatePushSubscription(subscription({ outro: 1 }))).toEqual({ ok: false });
    expect(validatePushSubscription(null)).toEqual({ ok: false });
    expect(validatePushSubscription("inscrição")).toEqual({ ok: false });
  });
});

describe("isPushSubscriptionId", () => {
  it("aceita UUID válido e rejeita outros formatos", () => {
    expect(isPushSubscriptionId("123e4567-e89b-42d3-a456-426614174000")).toBe(true);
    expect(isPushSubscriptionId("123e4567-e89b-02d3-a456-426614174000")).toBe(false);
    expect(isPushSubscriptionId("")).toBe(false);
  });
});

describe("push-webpush — primitivas de envio", () => {
  it("copia bytes em toArrayBuffer e codifica base64url sem preenchimento", () => {
    const source = new Uint8Array([1, 2, 3]);
    const copy = toArrayBuffer(source);
    source[0] = 9;
    expect(new Uint8Array(copy)).toEqual(new Uint8Array([1, 2, 3]));
    expect(base64UrlBytes(new Uint8Array([0, 255, 16]))).toBe("AP8Q");
    expect(base64UrlBytes(new Uint8Array([251, 255]))).toBe("-_8");
  });

  it("gera autorização VAPID com o JWT assinado e a chave pública informada", async () => {
    const keys = await vapidKeyPair();
    const authorization = await createVapidAuthorization(
      "https://fcm.googleapis.com/wp/abc123",
      keys.publicKey,
      keys.privateKey,
      "mailto:contato@exemplo.com",
    );
    expect(authorization.startsWith("vapid t=")).toBe(true);
    expect(authorization.endsWith(`, k=${keys.publicKey}`)).toBe(true);
  });

  it("rejeita VAPID com endpoint não confiável, assunto inválido ou par de chaves divergente", async () => {
    const keys = await vapidKeyPair();
    const other = await vapidKeyPair();
    await expect(
      createVapidAuthorization("https://example.com/x", keys.publicKey, keys.privateKey, "mailto:a@b.com"),
    ).rejects.toThrow("Untrusted push endpoint");
    await expect(
      createVapidAuthorization("https://fcm.googleapis.com/x", keys.publicKey, keys.privateKey, "sem-arroba"),
    ).rejects.toThrow("Invalid VAPID subject");
    await expect(
      createVapidAuthorization("https://fcm.googleapis.com/x", other.publicKey, keys.privateKey, "mailto:a@b.com"),
    ).rejects.toThrow("VAPID key pair does not match");
  });

  it("criptografa o payload Web Push no formato aes128gcm com salt, nonce e chave efêmera", async () => {
    const keys = subscriptionKeys();
    const encrypted = await encryptWebPushPayload("Olá, Radar!", await clientPublicKey(), keys.auth_key);
    // Cabeçalho: salt (16) + tamanho do registro (4) + tamanho da chave (1) + chave pública (65).
    expect(encrypted.length).toBeGreaterThan(16 + 4 + 1 + 65);
    expect([...encrypted.slice(16, 20)]).toEqual([0, 0, 16, 0]);
    expect(encrypted[20]).toBe(65);
    expect(encrypted[21]).toBe(4);
  });

  it("rejeita chaves de inscrição inválidas e payload acima de 2 KB", async () => {
    const keys = subscriptionKeys();
    await expect(
      encryptWebPushPayload("oi", base64Url(new Uint8Array(64)), keys.auth_key),
    ).rejects.toThrow("Invalid Web Push subscription keys");
    await expect(
      encryptWebPushPayload("x".repeat(2049), await clientPublicKey(), keys.auth_key),
    ).rejects.toThrow("Push payload exceeds 2 KB");
  });
});
