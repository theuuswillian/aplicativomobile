-- Cover the ten foreign keys reported by Supabase Performance Advisor.
-- Additive indexes only: no data, RLS, grants, or application semantics are changed.
create index if not exists journal_lines_user_category_fk_idx
  on private.journal_lines (user_id, category_id);
create index if not exists journal_lines_user_journal_entry_fk_idx
  on private.journal_lines (user_id, journal_entry_id);
create index if not exists ledger_source_state_user_active_journal_fk_idx
  on private.ledger_source_state (user_id, active_journal_id);
create index if not exists card_invoice_payments_user_account_fk_idx
  on public.card_invoice_payments (user_id, account_id);
create index if not exists income_events_user_account_fk_idx
  on public.income_events (user_id, account_id);
create index if not exists overtime_conversion_batches_user_destination_account_fk_idx
  on public.overtime_conversion_batches (user_id, destination_account_id);
create index if not exists overtime_conversion_batches_user_journal_entry_fk_idx
  on public.overtime_conversion_batches (user_id, journal_entry_id);
create index if not exists overtime_entries_user_conversion_batch_fk_idx
  on public.overtime_entries (user_id, conversion_batch_id);
create index if not exists receivable_loans_user_source_account_fk_idx
  on public.receivable_loans (user_id, source_account_id);
create index if not exists receivable_repayments_user_destination_account_fk_idx
  on public.receivable_repayments (user_id, destination_account_id);
