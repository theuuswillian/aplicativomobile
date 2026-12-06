-- Trava de integridade do saldo de metas (goals.current_amount).
--
-- O saldo de uma meta só pode mudar pelo RPC public.add_goal_contribution,
-- que registra a contribuição em goal_contributions e atualiza o saldo na
-- mesma transação. Antes desta migration, uma escrita direta pela Data API
-- (update/insert com current_amount) passava pelo RLS — a política de update
-- do dono permite qualquer coluna — e deixava o saldo divergir do histórico
-- de contribuições, sem deixar rastro.
--
-- Como o RPC roda como invoker (mesmo papel `authenticated` do usuário), a
-- distinção não é por papel: o RPC marca a transação com o sinal
-- `app.goal_contribution_internal = '1'` (local à transação, some no commit)
-- antes do update interno, e o gatilho abaixo só aceita a mudança de saldo
-- quando esse sinal está presente. `service_role` continua podendo escrever
-- (restauros/administração), pois não passa pela Data API do usuário.
-- O padrão do sinal transacional é o mesmo já usado em
-- `app.cleanup_financial_ledger_user` (purge_user_financial_data).
begin;

create or replace function public.guard_goal_current_amount()
returns trigger
language plpgsql
as $$
begin
  if current_user = 'service_role' then
    return new;
  end if;
  if current_setting('app.goal_contribution_internal', true) = '1' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.current_amount is distinct from 0 then
      raise exception 'direct goal balance write is not allowed' using errcode = '42501';
    end if;
  elsif tg_op = 'UPDATE' then
    if old.current_amount is distinct from new.current_amount then
      raise exception 'direct goal balance write is not allowed' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists goals_guard_current_amount on public.goals;
create trigger goals_guard_current_amount
  before insert or update on public.goals
  for each row execute function public.guard_goal_current_amount();

-- Mesma função de 007_goal_contribution_atomic.sql, com a única mudança de
-- marcar a transação antes do update interno do saldo (ver comentário acima).
-- Redefinida aqui em vez de editar a migration 007, já aplicada em produção.
create or replace function public.add_goal_contribution(
  p_goal_id uuid,
  p_amount numeric,
  p_contribution_date date default current_date
)
returns table (
  contribution_id uuid,
  goal_id uuid,
  current_amount numeric,
  target_amount numeric
)
language plpgsql
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_current numeric(14,2);
  v_target numeric(14,2);
  v_contribution_id uuid;
begin
  if v_user_id is null then
    raise exception 'authentication required' using errcode = '28000';
  end if;
  if p_goal_id is null or p_amount is null or p_amount <= 0 or p_amount > 10000000 then
    raise exception 'invalid contribution' using errcode = '22023';
  end if;
  if p_contribution_date is null or p_contribution_date > current_date + 1 then
    raise exception 'invalid contribution date' using errcode = '22023';
  end if;

  select g.current_amount, g.target_amount
    into v_current, v_target
    from public.goals g
   where g.id = p_goal_id and g.user_id = v_user_id
   for update;

  if not found then
    raise exception 'goal not found' using errcode = 'P0002';
  end if;

  insert into public.goal_contributions (
    user_id, goal_id, amount, contribution_date, source
  ) values (
    v_user_id, p_goal_id, p_amount, p_contribution_date, 'manual'
  ) returning id into v_contribution_id;

  -- Sinal transacional (local, some no commit) que autoriza o gatilho
  -- goals_guard_current_amount a aceitar este update interno do saldo.
  perform set_config('app.goal_contribution_internal', '1', true);

  update public.goals g
     set current_amount = g.current_amount + p_amount
   where g.id = p_goal_id and g.user_id = v_user_id
   returning g.current_amount, g.target_amount
        into v_current, v_target;

  return query select v_contribution_id, p_goal_id, v_current, v_target;
end;
$$;

revoke all on function public.add_goal_contribution(uuid, numeric, date) from public, anon;
grant execute on function public.add_goal_contribution(uuid, numeric, date) to authenticated;

commit;
