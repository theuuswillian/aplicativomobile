-- Agregado de gasto por categoria no servidor (orçamentos).
--
-- A tela de orçamentos somava no cliente todas as despesas pagas do mês
-- (select ... limit 10000): acima de 10.000 lançamentos no mês, o gasto
-- ficava silenciosamente menor que o real e o orçamento parecia folgado.
-- O agregado agora é calculado no banco e devolve uma linha por categoria —
-- sem limite sobre as linhas de origem. Roda como invoker: o RLS e o filtro
-- por auth.uid() continuam valendo, no mesmo padrão de add_goal_contribution.
begin;

create or replace function public.get_budget_spend(
  p_month_start date,
  p_month_end date
)
returns table (
  category_id uuid,
  settled_amount numeric
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'authentication required' using errcode = '28000';
  end if;
  if p_month_start is null or p_month_end is null or p_month_end <= p_month_start then
    raise exception 'invalid budget period' using errcode = '22023';
  end if;

  return query
    select t.category_id, coalesce(sum(t.settled_amount), 0)::numeric(14,2) as settled_amount
      from public.transactions t
     where t.user_id = auth.uid()
       and t.kind = 'expense'
       and t.status = 'paid'
       and t.transaction_date >= p_month_start
       and t.transaction_date < p_month_end
     group by t.category_id
     order by t.category_id;
end;
$$;

revoke all on function public.get_budget_spend(date, date) from public, anon;
grant execute on function public.get_budget_spend(date, date) to authenticated;

commit;
