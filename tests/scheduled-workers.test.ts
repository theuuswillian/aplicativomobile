import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Guarda de ativação dos workers: o workflow .github/workflows/scheduled-workers.yml
// é opt-in e nunca dispara sozinho. Estes testes travam a trava de segurança —
// qualquer mudança no gatilho, nos segredos exigidos ou nos workers chamados
// precisa ser intencional e passar por aqui. Veja docs/WORKERS-ATIVACAO.md.

const workflow = readFileSync(
  new URL("../.github/workflows/scheduled-workers.yml", import.meta.url),
  "utf8",
);

describe("scheduled-workers — trava de ativação", () => {
  it("só executa no cron quando a variável WORKERS_ENABLED é 'true'", () => {
    expect(workflow).toContain('cron: "*/15 * * * *');
    expect(workflow).toContain("vars.WORKERS_ENABLED == 'true'");
  });

  it("exige execução manual explícita para o disparo por workflow_dispatch", () => {
    expect(workflow).toContain("workflow_dispatch");
    expect(workflow).toContain("run_workers");
    expect(workflow).toContain("inputs.run_workers == true");
  });

  it("chama recorrência, Radar e WhatsApp, e só chama cotações com licença aprovada", () => {
    expect(workflow).toContain("functions/v1/recurrence-worker");
    expect(workflow).toContain("functions/v1/radar-worker");
    expect(workflow).toContain("functions/v1/whatsapp-worker");
    expect(workflow).toContain("functions/v1/quote-feed-worker");
    expect(workflow).toContain("vars.BRAPI_PUBLIC_DISPLAY_APPROVED == 'true'");
  });

  it("não chama o push-worker diretamente: só o radar-worker o invoca server-to-server", () => {
    expect(workflow).not.toContain("functions/v1/push-worker");
  });

  it("valida os segredos dos workers e exige que sejam diferentes entre si", () => {
    for (const secret of [
      "SUPABASE_URL",
      "SUPABASE_SERVICE_ROLE_KEY",
      "RECURRENCE_WORKER_SECRET",
      "RADAR_WORKER_SECRET",
      "WHATSAPP_WORKER_SECRET",
    ]) {
      expect(workflow).toContain(`secrets.${secret}`);
    }
    expect(workflow).toContain("Worker secrets must be different.");
  });
});
