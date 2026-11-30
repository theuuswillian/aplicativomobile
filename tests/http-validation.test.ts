import { describe, expect, it } from "vitest";
import { isJsonRequest, normalizeOrigin, parseAllowedOrigins, readJsonObject } from "../supabase/functions/_shared/http";

describe("readJsonObject", () => {
  it("parses a bounded JSON object", async () => {
    const request = new Request("https://example.test", {
      method: "POST",
      body: JSON.stringify({ display_name: "Ana" }),
    });
    await expect(readJsonObject(request)).resolves.toEqual({ display_name: "Ana" });
  });

  it("rejects arrays, primitives and malformed JSON", async () => {
    for (const body of ["[]", "true", "{invalid"]) {
      const request = new Request("https://example.test", { method: "POST", body });
      await expect(readJsonObject(request)).resolves.toBeNull();
    }
  });

  it("rejects oversized bodies even without content-length", async () => {
    const request = new Request("https://example.test", {
      method: "POST",
      body: "x".repeat(100),
    });
    await expect(readJsonObject(request, 16)).resolves.toBeNull();
  });

  it("rejects invalid UTF-8", async () => {
    const request = new Request("https://example.test", {
      method: "POST",
      body: new Uint8Array([0xc3, 0x28]),
    });
    await expect(readJsonObject(request)).resolves.toBeNull();
  });
});

describe("isJsonRequest", () => {
  it("accepts application/json with parameters and rejects lookalike media types", () => {
    expect(isJsonRequest(new Request("https://example.test", {
      headers: { "Content-Type": "application/json; charset=utf-8" },
    }))).toBe(true);
    expect(isJsonRequest(new Request("https://example.test", {
      headers: { "Content-Type": "application/jsonp" },
    }))).toBe(false);
    expect(isJsonRequest(new Request("https://example.test"))).toBe(false);
  });
});

describe("APP_ORIGIN", () => {
  it("normaliza barra final, espaços, aspas e maiúsculas sem aceitar caminhos", () => {
    expect(normalizeOrigin(" https://GranaViva-rust.vercel.app/ ")).toBe("https://granaviva-rust.vercel.app");
    expect(normalizeOrigin('"https://granaviva-rust.vercel.app"')).toBe("https://granaviva-rust.vercel.app");
    expect(normalizeOrigin("https://granaviva-rust.vercel.app/app")).toBeNull();
    expect(normalizeOrigin("*")).toBeNull();
    expect(normalizeOrigin("ftp://granaviva.example")).toBeNull();
  });

  it("aceita uma origem ou lista separada por vírgulas e ignora valores inválidos", () => {
    expect(parseAllowedOrigins("https://granaviva-rust.vercel.app")).toEqual(["https://granaviva-rust.vercel.app"]);
    expect(parseAllowedOrigins("https://granaviva-rust.vercel.app/, http://localhost:5173 ,*")).toEqual(["https://granaviva-rust.vercel.app", "http://localhost:5173"]);
    expect(parseAllowedOrigins(undefined)).toEqual([]);
    expect(parseAllowedOrigins("")).toEqual([]);
  });
});
