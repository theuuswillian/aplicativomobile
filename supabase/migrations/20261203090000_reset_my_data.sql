-- "Apagar todos os dados": remove os registros financeiros do usuário
-- autenticado sem encerrar a conta. Perfil, ajustes, vínculos do WhatsApp,
-- inscrições/entregas de push, uso de IA, rate limits e jobs de resumo
-- continuam intactos.
--
-- Também corrige public.delete_user_financial_data (usada por excluir-conta):
-- ela apagava diários contabilizados sem sinalizar a limpeza ao gatilho de
-- imutabilidade e falhava para qualquer usuário com lançamentos contabilizados.

create or replace function private.purge_user_financial_data(p_user_id uuid)
returns bigint
language plpgsql
security definer
set search_path = pg_catalog, public
as $purge$
declare
  v_total bigint := 0;
  v_count bigint;
begin
  if p_user_id is null then
    raise exception 'user_id obrigatório' using errcode = '22004';
  end if;

  -- Serializa limpezas concorrentes do mesmo usuário dentro da transação.
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || ':purge-financial-data', 0));

  -- Mesmo sinal usado pelo gatilho de exclusão de auth.users: libera a remoção
  -- de diários contabilizados e proventos recebidos apenas deste usuário e
  -- apenas nesta transação.
  perform set_config('app.cleanup_financial_ledger_user', p_user_id::text, true);

  -- Remove o ponteiro de diário ativo primeiro para que as exclusões abaixo
  -- não gerem estornos.
  delete from private.ledger_source_state where user_id = p_user_id;
  get diagnostics v_count = row_count; v_total := v_total + v_count;
  delete from public.income_events where user_id = p_user_id;
  get diagnostics v_count = row_count; v_total := v_total + v_count;
  delete from public.investment_operations where user_id = p_user_id;
  get diagnostics v_count = row_count; v_total := v_total + v_count;
  delete from public.overtime_entries where user_id = p_user_id;
  get diagnostics v_count = row_count; v_total := v_total + v_count;
  delete from public.overtime_conversion_batches where user_id = p_user_id;
  get diagnostics v_count = row_count; v_total := v_total + v_count;
  delete from public.receivable_repayments where user_id = p_user_id;
  get diagnostics v_count = row_count; v_total := v_total + v_count;
  delete from public.card_invoice_payments where user_id = p_user_id;
  get diagnostics v_count = row_count; v_total := v_total + v_count;
  delete from public.card_invoice_installments where user_id = p_user_id;
  get diagnostics v_count = row_count; v_total := v_total + v_count;
  delete from private.journal_lines where user_id = p_user_id;
  get diagnostics v_count = row_count; v_total := v_total + v_count;
  delete from private.journal_entries where user_id = p_user_id;
  get diagnostics v_count = row_count; v_total := v_total + v_count;
  delete from private.ledger_accounts where user_id = p_user_id;
  get diagnostics v_count = row_count; v_total := v_total + v_count;

  delete from public.goal_contributions where user_id = p_user_id;
  get diagnostics v_count = row_count; v_total := v_total + v_count;
  delete from public.import_items where user_id = p_user_id;
  get diagnostics v_count = row_count; v_total := v_total + v_count;
  delete from public.receipt_files where user_id = p_user_id;
  get diagnostics v_count = row_count; v_total := v_total + v_count;
  delete from public.transactions where user_id = p_user_id;
  get diagnostics v_count = row_count; v_total := v_total + v_count;
  delete from public.recurrence_rules where user_id = p_user_id;
  get diagnostics v_count = row_count; v_total := v_total + v_count;
  delete from public.budgets where user_id = p_user_id;
  get diagnostics v_count = row_count; v_total := v_total + v_count;

  -- Registros-pai depois dos filhos com ON DELETE RESTRICT.
  delete from public.receivable_loans where user_id = p_user_id;
  get diagnostics v_count = row_count; v_total := v_total + v_count;
  delete from public.receivables where user_id = p_user_id;
  get diagnostics v_count = row_count; v_total := v_total + v_count;
  delete from public.cards where user_id = p_user_id;
  get diagnostics v_count = row_count; v_total := v_total + v_count;
  delete from public.accounts where user_id = p_user_id;
  get diagnostics v_count = row_count; v_total := v_total + v_count;
  delete from public.categories where user_id = p_user_id;
  get diagnostics v_count = row_count; v_total := v_total + v_count;
  delete from public.goals where user_id = p_user_id;
  get diagnostics v_count = row_count; v_total := v_total + v_count;
  delete from public.income_goals where user_id = p_user_id;
  get diagnostics v_count = row_count; v_total := v_total + v_count;
  delete from public.import_batches where user_id = p_user_id;
  get diagnostics v_count = row_count; v_total := v_total + v_count;
  delete from public.investment_assets where user_id = p_user_id;
  get diagnostics v_count = row_count; v_total := v_total + v_count;
  delete from public.radar_fires where user_id = p_user_id;
  get diagnostics v_count = row_count; v_total := v_total + v_count;
  delete from public.radar_alerts where user_id = p_user_id;
  get diagnostics v_count = row_count; v_total := v_total + v_count;
  delete from public.liabilities where user_id = p_user_id;
  get diagnostics v_count = row_count; v_total := v_total + v_count;
  delete from public.tangible_assets where user_id = p_user_id;
  get diagnostics v_count = row_count; v_total := v_total + v_count;
  delete from public.net_worth_snapshots where user_id = p_user_id;
  get diagnostics v_count = row_count; v_total := v_total + v_count;
  delete from public.whatsapp_pending_transactions where user_id = p_user_id;
  get diagnostics v_count = row_count; v_total := v_total + v_count;

  perform set_config('app.cleanup_financial_ledger_user', '', true);
  return v_total;
end;
$purge$;

revoke all on function private.purge_user_financial_data(uuid) from public, anon, authenticated;

create or replace function public.reset_my_data()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $reset$
declare
  v_user uuid := auth.uid();
  v_removed bigint;
begin
  if v_user is null then
    raise exception 'Autenticação obrigatória' using errcode = '42501';
  end if;

  v_removed := private.purge_user_financial_data(v_user);
  return jsonb_build_object('removed_rows', v_removed);
end;
$reset$;

revoke all on function public.reset_my_data() from public;
revoke all on function public.reset_my_data() from anon;
grant execute on function public.reset_my_data() to authenticated;

create or replace function public.delete_user_financial_data(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if p_user_id is null then
    raise exception 'user_id obrigatório' using errcode = '22004';
  end if;

  -- Transacional: qualquer falha reverte o conjunto inteiro.
  perform private.purge_user_financial_data(p_user_id);
end;
$$;

revoke all on function public.delete_user_financial_data(uuid) from public;
revoke all on function public.delete_user_financial_data(uuid) from anon, authenticated;
grant execute on function public.delete_user_financial_data(uuid) to service_role;
