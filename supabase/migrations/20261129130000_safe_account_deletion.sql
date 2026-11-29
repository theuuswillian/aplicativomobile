create or replace function public.delete_user_financial_data(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
begin
  if p_user_id is null then
    raise exception 'user_id obrigatório' using errcode = '22004';
  end if;

  -- Remove primeiro todas as relações com ON DELETE RESTRICT. A chamada é
  -- transacional: qualquer falha reverte o conjunto inteiro.
  delete from private.journal_lines where user_id = p_user_id;
  delete from private.ledger_source_state where user_id = p_user_id;
  delete from public.overtime_entries where user_id = p_user_id;
  delete from public.overtime_conversion_batches where user_id = p_user_id;
  delete from private.journal_entries where user_id = p_user_id;
  delete from private.ledger_accounts where user_id = p_user_id;

  delete from public.goal_contributions where user_id = p_user_id;
  delete from public.import_items where user_id = p_user_id;
  delete from public.income_events where user_id = p_user_id;
  delete from public.investment_operations where user_id = p_user_id;
  delete from public.receivable_repayments where user_id = p_user_id;
  delete from public.card_invoice_installments where user_id = p_user_id;
  delete from public.card_invoice_payments where user_id = p_user_id;
  delete from public.transactions where user_id = p_user_id;
  delete from public.recurrence_rules where user_id = p_user_id;
  delete from public.budgets where user_id = p_user_id;

  -- Agora os registros-pai podem ser removidos sem violar as FKs compostas.
  delete from public.cards where user_id = p_user_id;
  delete from public.accounts where user_id = p_user_id;
  delete from public.categories where user_id = p_user_id;
  delete from public.goals where user_id = p_user_id;
  delete from public.import_batches where user_id = p_user_id;
  delete from public.investment_assets where user_id = p_user_id;
  delete from public.receivable_loans where user_id = p_user_id;
end;
$$;

revoke all on function public.delete_user_financial_data(uuid) from public;
revoke all on function public.delete_user_financial_data(uuid) from anon, authenticated;
grant execute on function public.delete_user_financial_data(uuid) to service_role;
