-- Trava do saldo de metas (goals.current_amount).
--
-- O saldo só pode mudar via public.add_goal_contribution (que registra a
-- contribuição no histórico na mesma transação). Escrita direta pela Data API
-- — insert com current_amount ou update do saldo — deve ser rejeitada com
-- 42501; update de outras colunas continua permitido; service_role mantém o
-- acesso (restauros/administração).
\set ON_ERROR_STOP on

insert into auth.users(id,email) values
  ('60000000-0000-4000-8000-0000000000a1','gv-goal-guard-a@example.invalid')
on conflict (id) do nothing;

-- A trava existe e está ligada à tabela goals.
do $$
begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'goals_guard_current_amount'
      and tgrelid = 'public.goals'::regclass
      and tgenabled = 'O'
  ) then
    raise exception 'gatilho goals_guard_current_amount ausente ou desativado';
  end if;
  if not exists (
    select 1 from pg_proc
    where proname = 'guard_goal_current_amount'
      and pronamespace = 'public'::regnamespace
  ) then
    raise exception 'função guard_goal_current_amount ausente';
  end if;
end $$;

-- Insert com saldo inicial 0 (o fluxo do app) é permitido.
insert into public.goals(id,user_id,name,target_amount)
values ('60000000-0000-4000-8000-0000000000c1','60000000-0000-4000-8000-0000000000a1','Reserva',10000);

-- Insert com saldo inicial diferente de 0 é rejeitado.
do $reject_insert$
begin
  insert into public.goals(id,user_id,name,target_amount,current_amount)
  values ('60000000-0000-4000-8000-0000000000b1','60000000-0000-4000-8000-0000000000a1','Meta inválida',1000,500);
  raise exception 'insert com current_amount deveria ter sido rejeitado';
exception when sqlstate '42501' then
  -- esperado: a trava rejeitou a escrita direta do saldo
end $reject_insert$;

-- Update direto do saldo é rejeitado e o saldo não muda.
do $reject_update$
begin
  update public.goals set current_amount = 999
  where id = '60000000-0000-4000-8000-0000000000c1';
  raise exception 'update direto do saldo deveria ter sido rejeitado';
exception when sqlstate '42501' then
  -- esperado: a trava rejeitou a escrita direta do saldo
end $reject_update$;

do $$
begin
  if (select current_amount from public.goals
      where id = '60000000-0000-4000-8000-0000000000c1') <> 0 then
    raise exception 'saldo mudou apesar da rejeição do update direto';
  end if;
end $$;

-- Update de outras colunas (sem tocar no saldo) continua permitido.
update public.goals set name = 'Reserva de emergência'
where id = '60000000-0000-4000-8000-0000000000c1';

do $$
begin
  if (select name from public.goals
      where id = '60000000-0000-4000-8000-0000000000c1') <> 'Reserva de emergência' then
    raise exception 'update de coluna sem saldo deveria ser permitido';
  end if;
end $$;

-- O RPC continua sendo o único caminho do usuário: soma o saldo e registra
-- a contribuição no histórico, na mesma transação.
select set_config('request.jwt.claim.sub','60000000-0000-4000-8000-0000000000a1',false);
do $rpc_contribution$
declare
  v_result record;
begin
  select * into v_result
    from public.add_goal_contribution('60000000-0000-4000-8000-0000000000c1',150,current_date);
  if v_result.current_amount <> 150 then
    raise exception 'RPC deveria devolver current_amount 150, devolveu %', v_result.current_amount;
  end if;
  if v_result.contribution_id is null then
    raise exception 'RPC deveria devolver o id da contribuição';
  end if;
end $rpc_contribution$;
select set_config('request.jwt.claim.sub','',false);

do $$
begin
  if (select current_amount from public.goals
      where id = '60000000-0000-4000-8000-0000000000c1') <> 150 then
    raise exception 'RPC deveria ter somado 150 ao saldo da meta';
  end if;
  if not exists (
    select 1 from public.goal_contributions
    where goal_id = '60000000-0000-4000-8000-0000000000c1' and amount = 150
  ) then
    raise exception 'RPC deveria ter registrado a contribuição no histórico';
  end if;
end $$;

-- service_role (restauros/administração) continua podendo escrever o saldo.
set role service_role;
update public.goals set current_amount = 200
where id = '60000000-0000-4000-8000-0000000000c1';
reset role;

do $$
begin
  if (select current_amount from public.goals
      where id = '60000000-0000-4000-8000-0000000000c1') <> 200 then
    raise exception 'service_role deveria poder escrever o saldo';
  end if;
end $$;

-- Limpeza do fixture.
delete from public.goal_contributions
where user_id = '60000000-0000-4000-8000-0000000000a1';
delete from public.goals
where user_id = '60000000-0000-4000-8000-0000000000a1';
delete from auth.users
where id = '60000000-0000-4000-8000-0000000000a1';
select set_config('request.jwt.claim.sub','',false);
