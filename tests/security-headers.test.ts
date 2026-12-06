import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const vercel = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8")) as {
  headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
};
const headers = new Map(
  vercel.headers.flatMap((entry) => entry.headers.map((header) => [header.key, header.value])),
);

describe("security headers (vercel.json)", () => {
  it("sends HSTS with a one-year max-age", () => {
    const hsts = headers.get("Strict-Transport-Security") ?? "";
    expect(hsts).toContain("max-age=31536000");
    expect(hsts).toContain("includeSubDomains");
  });

  it("sends a Content-Security-Policy that allows only the app, Supabase and the DM issuer logo", () => {
    const csp = headers.get("Content-Security-Policy") ?? "";
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("connect-src 'self' https://*.supabase.co");
    expect(csp).toContain("https://www.vocedm.com.br");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    // Nenhum curinga solto como origem (só subdomínios com escopo, ex.: *.supabase.co).
    expect(csp).not.toMatch(/(?:^|[;\s])\*(?:[;\s]|$)/);
    expect(csp).not.toContain("unsafe-eval");
  });
});
