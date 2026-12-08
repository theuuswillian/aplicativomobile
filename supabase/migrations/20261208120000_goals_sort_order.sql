-- Ordenação manual das metas de economia (tabela goals), espelhando income_goals.
alter table public.goals add column if not exists sort_order smallint not null default 0 check (sort_order >= 0);
create index if not exists goals_user_sort_order_idx on public.goals (user_id, sort_order, created_at);
