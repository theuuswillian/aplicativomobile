# Ativação dos workers — preparação e checklist

> **Estado atual: workers DESATIVADOS.** Nada aqui ativa nenhum worker.
> A ativação é uma decisão manual, fora desta PR, e só deve acontecer depois
> que todos os itens do checklist abaixo estiverem confirmados.
> Detalhes de cada worker e das migrations estão em
> `docs/CONFIGURACAO-REMOTA-FASE-3.md` e `docs/FASE-3-PLANO-E-STATUS.md`.

## Como os workers são disparados hoje

- Workflow `.github/workflows/scheduled-workers.yml`, a cada 15 minutos
  (`*/15 * * * *`), ou manualmente via `workflow_dispatch`.
- O workflow é **opt-in**: o job só roda quando a variável de repositório
  `WORKERS_ENABLED` é `'true'` **ou** quando o disparo manual é feito com
  `run_workers=true`. Sem isso, o cron não faz nada.
- Cada chamada vai para `SUPABASE_URL/functions/v1/<worker>` com JWT de
  serviço (`Authorization: Bearer`) e um segredo interno próprio por worker
  (cabeçalho `x-<worker>-secret`). O segredo precisa ter no mínimo 32
  caracteres e ser **diferente** dos demais; o workflow aborta se dois
  segredos forem iguais.
- Os testes em `tests/scheduled-workers.test.ts` travam essa trava de
  segurança: gatilho, segredos exigidos e workers chamados.

## O que cada worker faz

| Worker | O que faz | Segredo interno (GitHub = Supabase) | Limites |
| --- | --- | --- | --- |
| `recurrence-worker` | Gera lançamentos `planned` de recorrências vencidas (RPC `recurrence_generate_due`, até 30 dias à frente, máx. 500 ocorrências). Materializa apenas `planned`; não liquida nem altera saldos realizados. | `RECURRENCE_WORKER_SECRET` | 1 chamada por execução do workflow |
| `radar-worker` | Avalia alertas de preço em páginas de 20 (até 3 páginas por execução), usa só `quote_cache` recente com fonte declarada, grava disparos idempotentes por geração (`radar_fires`) e chama o `push-worker` para notificar. | `RADAR_WORKER_SECRET` | 20 alertas/página, lease de 180s, checkpoint com cursor |
| `whatsapp-worker` | Processa a inbox do WhatsApp (comandos, pendências) e tenta o resumo semanal às segundas-feiras (a RPC impede repetir a mesma semana). | `WHATSAPP_WORKER_SECRET` | Máx. 500 vínculos por execução do resumo semanal |
| `push-worker` | **Não está no cron.** Só é chamado server-to-server pelo `radar-worker`, com `x-worker-secret`. Envia Web Push (VAPID + `aes128gcm`) apenas para inscrições confiáveis, respeita `push_enabled` do usuário e deduz entregas por `delivery_key`. | `PUSH_WORKER_SECRET` | Máx. 100 inscrições por usuário, lotes de 10 |
| `quote-feed-worker` | Atualiza o cache de cotações B3 via Brapi. **BLOQUEADO por licença: não ativar.** Só roda quando `BRAPI_PUBLIC_DISPLAY_APPROVED` é `'true'`, o que não é o caso. Sem ele, o Radar só avalia cotações já presentes no `quote_cache` (preço manual). | `QUOTE_WORKER_SECRET` | Máx. 4 tickers/execução, cache de 30 min, teto próprio de 12.000 chamadas/30 dias |

## Checklist de ativação (nesta ordem)

1. **Banco e funções:** migrations 001–013 aplicadas no Supabase (inclui
   `radar_worker_state`, `whatsapp_weekly_summary_jobs`,
   `push_delivery_attempts` e as RPCs de worker, executáveis só por
   `service_role`) e Edge Functions publicadas.
2. **Segredos no Supabase** (painel do projeto, nunca em commit/chat):
   `RECURRENCE_WORKER_SECRET`, `RADAR_WORKER_SECRET`,
   `WHATSAPP_WORKER_SECRET`, `PUSH_WORKER_SECRET` (cada um com no mínimo
   32 caracteres e diferente dos demais), além de `PUSH_VAPID_PUBLIC_KEY`,
   `PUSH_VAPID_PRIVATE_KEY` (PKCS#8 em base64url) e `PUSH_VAPID_SUBJECT`
   para o Push. O frontend recebe somente a chave pública, via variável
   pública `VITE_PUSH_VAPID_PUBLIC_KEY`.
3. **Segredos e variáveis no GitHub** (mesmos valores do Supabase para os
   segredos de worker): secrets `SUPABASE_URL`,
   `SUPABASE_SERVICE_ROLE_KEY`, `RECURRENCE_WORKER_SECRET`,
   `RADAR_WORKER_SECRET`, `WHATSAPP_WORKER_SECRET` e variável
   `WORKERS_ENABLED`. O `QUOTE_WORKER_SECRET` só entra se/quando a licença
   Brapi for aprovada.
4. **Teste controlado:** disparar manualmente o workflow com
   `run_workers=true` (sem ligar o cron) e conferir os logs: recorrências
   geradas como `planned`, Radar avaliando sem disparos falsos e WhatsApp
   sem envios inesperados.
5. **Ligar o cron:** definir a variável `WORKERS_ENABLED` como `'true'`.
6. **Observar:** acompanhar as primeiras execuções de 15 minutos e os
   contadores (`checked`, `fired`, `notifications`) antes de considerar a
   ativação concluída.

## O que ainda falta (não feito nesta PR)

- Confirmar no painel do Supabase que os segredos dos workers e as chaves
  VAPID existem com os valores corretos (esta PR não lê nem altera segredos).
- Confirmar no GitHub que os secrets/variáveis do item 3 existem.
- Publicar as Edge Functions e aplicar as migrations no projeto remoto
  (nada foi publicado nem implantado aqui).
- Decisão de licença do feed Brapi (`BRAPI_PUBLIC_DISPLAY_APPROVED`):
  enquanto não houver confirmação escrita, o `quote-feed-worker` continua
  desligado e o Radar trabalha só com o cache existente.

## Rollback

- Para desligar tudo imediatamente: definir `WORKERS_ENABLED` como
  `'false'` (ou remover a variável) no GitHub. O cron volta a não fazer
  nada; disparos manuais continuam exigindo `run_workers=true`.
- Para desligar só as cotações: manter `BRAPI_PUBLIC_DISPLAY_APPROVED`
  diferente de `'true'`.
- Para desligar só as notificações push: o usuário desativa em
  Configurações (`push_enabled`); o `push-worker` responde `suppressed`
  sem enviar nada.

## O que NÃO fazer

- Não commitar valores de segredos, chaves privadas VAPID, tokens Meta ou
  chaves de API — só os nomes aparecem neste documento e no workflow.
- Não colocar segredos em variáveis `VITE_*` (só a chave pública VAPID
  vai para o frontend).
- Não ativar o `quote-feed-worker` sem a licença Brapi.
- Não remover a trava `WORKERS_ENABLED` do workflow para "simplificar":
  ela é o único interruptor do cron e é guardada por teste.
