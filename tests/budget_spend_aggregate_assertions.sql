-- Agregado de gasto por categoria no servidor (get_budget_spend): soma no
-- banco só as despesas pagas do mês, por categoria, do usuário autenticado.
\set ON_ERROR_STOP on

insert into auth.users(id,email) values
  ('62000000-0000-4000-8000-0000000000a1','gv-budget-spend-a@example.invalid'),
  ('62000000-0000-4000-8000-0000000000a2','gv-budget-spend-b@example.invalid')
on conflict (id) do nothing;

insert into public.categories(id,user_id,name,kind) values
  ('62000000-0000-4000-8000-0000000000c1','62000000-0000-4000-8000-0000000000a1','Mercado','expense'),
  ('62000000-0000-4000-8000-0000000000c2','62000000-0000-4000-8000-0000000000a1','Transporte','expense'),
  ('62000000-0000-4000-8000-0000000000c3','62000000-0000-4000-8000-0000000000a2','Mercado','expense')
on conflict (id) do nothing;

-- Conta de destino: o gatilho transactions_sync_ledger exige conta para
-- receitas e despesas pagas (sem cartão).
insert into public.accounts(id,user_id,name,account_type,opening_balance,opening_balance_date) values
  ('62000000-0000-4000-8000-0000000000e1','62000000-0000-4000-8000-0000000000a1','Conta principal','checking',0,'2026-01-01'),
  ('62000000-0000-4000-8000-0000000000e2','62000000-0000-4000-8000-0000000000a2','Conta principal','checking',0,'2026-01-01')
on conflict (id) do nothing;

insert into public.transactions(id,user_id,kind,status,amount,settled_amount,transaction_date,description,category_id,account_id) values
  ('62000000-0000-4000-8000-0000000000d1','62000000-0000-4000-8000-0000000000a1','expense','paid',100.00,100.00,'2026-12-10','Mercado 1','62000000-0000-4000-8000-0000000000c1','62000000-0000-4000-8000-0000000000e1'),
  ('62000000-0000-4000-8000-0000000000d2','62000000-0000-4000-8000-0000000000a1','expense','paid',50.50,50.50,'2026-12-20','Mercado 2','62000000-0000-4000-8000-0000000000c1','62000000-0000-4000-8000-0000000000e1'),
  ('62000000-0000-4000-8000-0000000000d3','62000000-0000-4000-8000-0000000000a1','expense','paid',20.00,20.00,'2026-12-05','Uber','62000000-0000-4000-8000-0000000000c2','62000000-0000-4000-8000-0000000000e1'),
  ('62000000-0000-4000-8000-0000000000d4','62000000-0000-4000-8000-0000000000a1','expense','paid',10.00,10.00,'2026-12-15','Sem categoria',null,'62000000-0000-4000-8000-0000000000e1'),
  ('62000000-0000-4000-8000-0000000000d5','62000000-0000-4000-8000-0000000000a1','expense','paid',999.00,999.00,'2026-11-28','Mês anterior','62000000-0000-4000-8000-0000000000c1','62000000-0000-4000-8000-0000000000e1'),
  ('62000000-0000-4000-8000-0000000000d6','62000000-0000-4000-8000-0000000000a1','expense','planned',70.00,0,'2026-12-12','Planejada','62000000-0000-4000-8000-0000000000c1','62000000-0000-4000-8000-0000000000e1'),
  ('62000000-0000-4000-8000-0000000000d7','62000000-0000-4000-8000-0000000000a1','income','paid',5000.00,5000.00,'2026-12-01','Salário',null,'62000000-0000-4000-8000-0000000000e1'),
  ('62000000-0000-4000-8000-0000000000d8','62000000-0000-4000-8000-0000000000a2','expense','paid',777.00,777.00,'2026-12-10','Outro usuário','62000000-0000-4000-8000-0000000000c3','62000000-0000-4000-8000-0000000000e2')
on conflict (id) do nothing;

-- Agregado de dezembro/2026 do usuário A: Mercado 150.50, Transporte 20.00,
-- sem categoria 10.00. Fora ficam novembro, planejada, receita e o usuário B.
select set_config('request.jwt.claim.sub','62000000-0000-4000-8000-0000000000a1',false);
create temp table spend_result as
  select * from public.get_budget_spend('2026-12-01','2027-01-01');
select set_config('request.jwt.claim.sub','',false);

do $$
begin
  if (select count(*) from spend_result) <> 3 then
    raise exception 'esperadas 3 linhas de agregado, recebidas %', (select count(*) from spend_result);
  end if;
  if (select settled_amount from spend_result where category_id = '62000000-0000-4000-8000-0000000000c1') <> 150.50 then
    raise exception 'Mercado deveria somar 150.50';
  end if;
  if (select settled_amount from spend_result where category_id = '62000000-0000-4000-8000-0000000000c2') <> 20.00 then
    raise exception 'Transporte deveria somar 20.00';
  end if;
  if (select settled_amount from spend_result where category_id is null) <> 10.00 then
    raise exception 'gastos sem categoria deveriam somar 10.00';
  end if;
end $$;

-- Sem autenticação, o RPC é rejeitado.
do $no_auth$
begin
  perform public.get_budget_spend('2026-12-01','2027-01-01');
  raise exception 'get_budget_spend deveria exigir autenticação';
exception when sqlstate '28000' then
  -- esperado
end $no_auth$;

-- Período inválido é rejeitado (com autenticação, para chegar na validação).
select set_config('request.jwt.claim.sub','62000000-0000-4000-8000-0000000000a1',false);
do $bad_period$
begin
  perform public.get_budget_spend('2027-01-01','2026-12-01');
  raise exception 'get_budget_spend deveria rejeitar período inválido';
exception when sqlstate '22023' then
  -- esperado
end $bad_period$;
select set_config('request.jwt.claim.sub','',false);

-- Limpeza do fixture.
drop table spend_result;
delete from public.transactions where user_id in ('62000000-0000-4000-8000-0000000000a1','62000000-0000-4000-8000-0000000000a2');
-- Limpeza do razão: o gatilho transactions_sync_ledger cria lançamentos e
-- contas contábeis no schema private para as transações do fixture. As FKs
-- de ledger_accounts para public.accounts e de journal_lines para
-- ledger_accounts/categories (todas on delete restrict) impedem apagar as
-- contas antes de remover esses registros. Apagar journal_entries remove em
-- cascata journal_lines e ledger_source_state; o restante é removido
-- explicitamente abaixo. Diários contabilizados são imutáveis, mas o gatilho
-- protect_posted_journal permite apagar quando a sessão marca o usuário em
-- app.cleanup_financial_ledger_user (mesmo mecanismo do trigger de limpeza
-- de auth.users) — por isso o set_config por usuário antes de cada bloco.
select set_config('app.cleanup_financial_ledger_user','62000000-0000-4000-8000-0000000000a1',false);
delete from private.journal_entries where user_id = '62000000-0000-4000-8000-0000000000a1';
delete from private.ledger_source_state where user_id = '62000000-0000-4000-8000-0000000000a1';
delete from private.ledger_accounts where user_id = '62000000-0000-4000-8000-0000000000a1';
select set_config('app.cleanup_financial_ledger_user','62000000-0000-4000-8000-0000000000a2',false);
delete from private.journal_entries where user_id = '62000000-0000-4000-8000-0000000000a2';
delete from private.ledger_source_state where user_id = '62000000-0000-4000-8000-0000000000a2';
delete from private.ledger_accounts where user_id = '62000000-0000-4000-8000-0000000000a2';
select set_config('app.cleanup_financial_ledger_user','',false);
delete from public.accounts where user_id in ('62000000-0000-4000-8000-0000000000a1','62000000-0000-4000-8000-0000000000a2');
delete from public.categories where user_id in ('62000000-0000-4000-8000-0000000000a1','62000000-0000-4000-8000-0000000000a2');
delete from auth.users where id in ('62000000-0000-4000-8000-0000000000a1','62000000-0000-4000-8000-0000000000a2');
select set_config('request.jwt.claim.sub','',false);
