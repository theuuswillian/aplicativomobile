-- "Apagar todos os dados" (public.reset_my_data) e regressão de
-- public.delete_user_financial_data com diários contabilizados.
--
-- Cria dados ricos para dois usuários (inserções diretas + RPCs existentes),
-- apaga os dados de A e verifica que: as tabelas financeiras de A ficam vazias,
-- perfil/ajustes/vínculos/push/IA/rate limit/jobs de A continuam, B fica
-- intacto, a segunda chamada remove 0 linhas, anon não executa e authenticated
-- sem auth.uid() recebe 42501. Depois exclui os dados de B pela rotina de
-- excluir-conta e remove as identidades de fixture.
\set ON_ERROR_STOP on

create or replace function pg_temp.financial_tables()
returns text[]
language sql
immutable
as $$
  select array[
    'private.ledger_source_state','public.income_events','public.investment_operations',
    'public.overtime_entries','public.overtime_conversion_batches','public.receivable_repayments',
    'public.card_invoice_payments','public.card_invoice_installments','private.journal_lines',
    'private.journal_entries','private.ledger_accounts','public.goal_contributions',
    'public.import_items','public.receipt_files','public.transactions','public.recurrence_rules',
    'public.budgets','public.receivable_loans','public.receivables','public.cards',
    'public.accounts','public.categories','public.goals','public.income_goals',
    'public.import_batches','public.investment_assets','public.radar_fires','public.radar_alerts',
    'public.liabilities','public.tangible_assets','public.net_worth_snapshots',
    'public.whatsapp_pending_transactions'
  ]
$$;

create or replace function pg_temp.kept_tables()
returns text[]
language sql
immutable
as $$
  select array[
    'public.settings','public.whatsapp_links','public.whatsapp_link_codes',
    'public.push_subscriptions','public.push_deliveries','public.ai_usage',
    'public.rate_limit_buckets','public.whatsapp_weekly_summary_jobs'
  ]
$$;

create or replace function pg_temp.row_counts(p_user uuid, p_tables text[])
returns jsonb
language plpgsql
as $$
declare
  v_table text;
  v_count bigint;
  v_result jsonb := '{}'::jsonb;
begin
  foreach v_table in array p_tables loop
    execute format('select count(*) from %s where user_id = $1', v_table) into v_count using p_user;
    v_result := v_result || jsonb_build_object(v_table, v_count);
  end loop;
  return v_result;
end;
$$;

create or replace function pg_temp.total(p_counts jsonb)
returns bigint
language sql
immutable
as $$
  select coalesce(sum(value::bigint), 0) from jsonb_each_text(p_counts)
$$;

-- Popula um usuário com dados em todas as áreas financeiras e não financeiras.
create or replace function pg_temp.seed_user(p_user uuid, p_tag text, p_phone text)
returns void
language plpgsql
as $$
declare
  v_checking uuid := gen_random_uuid();
  v_investment uuid := gen_random_uuid();
  v_card uuid := gen_random_uuid();
  v_category uuid := gen_random_uuid();
  v_rule uuid := gen_random_uuid();
  v_batch uuid := gen_random_uuid();
  v_goal uuid := gen_random_uuid();
  v_asset uuid := gen_random_uuid();
  v_expense uuid := gen_random_uuid();
  v_imported uuid := gen_random_uuid();
  v_card_tx uuid := gen_random_uuid();
  v_loan uuid;
  v_overtime uuid;
begin
  perform set_config('request.jwt.claim.sub', p_user::text, false);

  insert into public.accounts(id,user_id,name,account_type,opening_balance,opening_balance_date) values
    (v_checking,p_user,'Conta corrente '||p_tag,'checking',1000,'2026-01-01'),
    (v_investment,p_user,'Corretora '||p_tag,'investment',500,'2026-01-01');
  insert into public.categories(id,user_id,name,kind) values (v_category,p_user,'Mercado '||p_tag,'expense');
  insert into public.budgets(user_id,category_id,year,month,limit_amount) values (p_user,v_category,2026,11,800);
  insert into public.cards(id,user_id,account_id,name,institution_name,last_four,credit_limit,closing_day,due_day)
    values (v_card,p_user,v_checking,'Cartão '||p_tag,'Fixture','4321',2000,10,20);

  insert into public.recurrence_rules(id,user_id,name,kind,amount,category_id,frequency,month_day,starts_on,next_occurrence_on,account_id)
    values (v_rule,p_user,'Aluguel '||p_tag,'expense',900,v_category,'monthly',5,'2026-01-05','2026-12-05',v_checking);
  insert into public.import_batches(id,user_id,format,destination_type,destination_id,file_name,imported_count,status)
    values (v_batch,p_user,'CSV','account',v_checking,'extrato.csv',1,'committed');

  insert into public.transactions(id,user_id,kind,status,amount,transaction_date,description,account_id,category_id,settled_amount,settled_at,source,recurrence_id)
    values (v_expense,p_user,'expense','paid',45.90,'2026-11-03','Mercado '||p_tag,v_checking,v_category,45.90,'2026-11-03','manual',v_rule);
  insert into public.transactions(id,user_id,kind,status,amount,transaction_date,description,account_id,settled_amount,settled_at,source,import_batch_id)
    values (v_imported,p_user,'income','paid',3200,'2026-11-01','Salário '||p_tag,v_checking,3200,'2026-11-01','import',v_batch);
  insert into public.transactions(id,user_id,kind,status,amount,transaction_date,description,card_id,settled_amount,settled_at,source,
    installment_group_id,installment_number,installment_count)
    values (v_card_tx,p_user,'expense','paid',120.00,'2026-11-05','Compra parcelada '||p_tag,v_card,120.00,'2026-11-05','manual',
    gen_random_uuid(),1,2);
  insert into public.transactions(user_id,kind,status,amount,transaction_date,description,transfer_from_account_id,transfer_to_account_id)
    values (p_user,'transfer','paid',100,'2026-11-06','Aporte '||p_tag,v_checking,v_investment);
  insert into public.card_invoice_payments(user_id,card_id,account_id,invoice_closing_date,amount,payment_date)
    values (p_user,v_card,v_checking,'2026-11-10',30.00,current_date);

  insert into public.import_items(user_id,batch_id,transaction_id,destination_type,destination_id,dedupe_key,snapshot,result)
    values (p_user,v_batch,v_imported,'account',v_checking,'dedupe-'||p_tag,'{}'::jsonb,'created');
  insert into public.receipt_files(user_id,transaction_id,storage_path,mime_type,byte_size,sha256)
    values (p_user,v_expense,p_user::text||'/'||v_expense::text||'/nota.pdf','application/pdf',2048,repeat('a',64));

  insert into public.goals(id,user_id,name,target_amount) values (v_goal,p_user,'Reserva '||p_tag,10000);
  perform public.add_goal_contribution(v_goal,150,'2026-11-07');
  insert into public.goal_contributions(user_id,goal_id,transaction_id,amount,contribution_date,source)
    values (p_user,v_goal,v_expense,10,'2026-11-07','manual');
  insert into public.income_goals(user_id,name,target_monthly_amount) values (p_user,'Renda '||p_tag,500);

  insert into public.investment_assets(id,user_id,symbol,name,asset_class,currency,quantity,average_cost)
    values (v_asset,p_user,'GVT3','Ativo '||p_tag,'stock','BRL',10,20);
  insert into public.investment_operations(user_id,asset_id,operation_type,operation_date,quantity,unit_price,gross_amount,net_amount)
    values (p_user,v_asset,'opening','2026-01-02',10,20,200,200);
  insert into public.income_events(user_id,asset_id,event_type,reference_date,payment_date,announced_amount,received_amount,status,account_id,settlement_idempotency_key)
    values (p_user,v_asset,'dividend','2026-11-08','2026-11-08',12.50,12.50,'received',v_checking,'reset-income-'||p_tag);

  select id into v_loan from public.create_receivable_loan('Pessoa '||p_tag,40.00,'2026-11-02',null,v_checking,null,'reset-loan-'||p_tag);
  perform public.register_receivable_repayment(v_loan,v_checking,15.00,'2026-11-04','reset-repay-'||p_tag);
  insert into public.receivables(user_id,person_name) values (p_user,'Contato '||p_tag);
  select id into v_overtime from public.record_overtime_entry('2026-11-02',2.00,30.00,50.00,'Plantão '||p_tag,'reset-ot-'||p_tag);
  perform public.convert_overtime_to_receipt(array[v_overtime],v_checking,'2026-11-09','reset-otb-'||p_tag);

  insert into public.radar_alerts(user_id,asset_class,symbol,condition_type,threshold)
    values (p_user,'stock','GVT3','above',25);
  insert into public.radar_fires(user_id,alert_key,observed_price) values (p_user,'radar-'||p_tag,26);
  insert into public.liabilities(user_id,name,liability_type,outstanding_amount,installment_amount)
    values (p_user,'Financiamento '||p_tag,'financing',15000,500);
  insert into public.tangible_assets(user_id,name,asset_type,current_value) values (p_user,'Carro '||p_tag,'vehicle',40000);
  insert into public.net_worth_snapshots(user_id,reference_month,assets_total,liabilities_total,net_worth,details)
    values (p_user,'2026-11-01',45000,15000,30000,'{}'::jsonb);

  -- Dados que não são financeiros e devem sobreviver ao reset.
  insert into public.whatsapp_links(user_id,phone,weekly_summary_enabled) values (p_user,p_phone,true);
  insert into public.whatsapp_link_codes(code_hash,user_id,expires_at)
    values (encode(sha256(convert_to('code-'||p_tag,'UTF8')),'hex'),p_user,now()+interval '10 minutes');
  insert into public.whatsapp_pending_transactions(id,user_id,phone,payload,source_message_id,expires_at)
    values ('reset-pending-'||p_tag,p_user,p_phone,jsonb_build_object('kind','expense','amount','9.90'),'reset-msg-'||p_tag,now()+interval '10 minutes');
  insert into public.push_subscriptions(user_id,endpoint,p256dh,auth_key)
    values (p_user,'https://push.example.invalid/'||p_tag,'p256dh-'||p_tag,'auth-'||p_tag);
  insert into public.push_deliveries(user_id,delivery_key) values (p_user,'reset:'||p_tag);
  insert into public.ai_usage(user_id,usage_date,usage_kind,count) values (p_user,current_date,'phrase',3);
  perform public.rate_limit_allow(p_user,'reset-test',20261203,5);
  insert into public.whatsapp_weekly_summary_jobs(user_id,week_start,phone,message)
    values (p_user,'2026-11-30',p_phone,'Resumo '||p_tag);
  update public.profiles set display_name='Pessoa '||p_tag where id=p_user;
  update public.settings set theme='light' where user_id=p_user;

  perform set_config('request.jwt.claim.sub', '', false);
end;
$$;

insert into auth.users(id,email) values
  ('70000000-0000-4000-8000-0000000000a1','gv-reset-a@example.invalid'),
  ('70000000-0000-4000-8000-0000000000b2','gv-reset-b@example.invalid');

select pg_temp.seed_user('70000000-0000-4000-8000-0000000000a1','A','+5511988887771');
select pg_temp.seed_user('70000000-0000-4000-8000-0000000000b2','B','+5511988887772');

create temp table reset_snapshot as
select
  pg_temp.row_counts('70000000-0000-4000-8000-0000000000a1', pg_temp.financial_tables()) as a_financial,
  pg_temp.row_counts('70000000-0000-4000-8000-0000000000b2', pg_temp.financial_tables()) as b_financial,
  pg_temp.row_counts('70000000-0000-4000-8000-0000000000b2', pg_temp.kept_tables()) as b_kept,
  (select count(*) from private.journal_entries
     where user_id='70000000-0000-4000-8000-0000000000a1' and status='posted') as a_posted;
grant select on reset_snapshot to authenticated;

do $assert_seed$
declare
  v_snapshot record;
  v_table text;
begin
  select * into v_snapshot from reset_snapshot;
  if v_snapshot.a_posted < 5 then
    raise exception 'Fixture deveria ter diários contabilizados; encontrado %', v_snapshot.a_posted;
  end if;
  foreach v_table in array pg_temp.financial_tables() loop
    if (v_snapshot.a_financial->>v_table)::bigint < 1 then
      raise exception 'Fixture sem dados em %', v_table;
    end if;
  end loop;
end
$assert_seed$;

-- anon não pode executar o reset.
set role anon;
do $assert_anon$
begin
  perform public.reset_my_data();
  raise exception 'anon executou reset_my_data';
exception when insufficient_privilege then
  null;
end
$assert_anon$;
reset role;

-- authenticated sem auth.uid() recebe 42501.
set role authenticated;
select set_config('request.jwt.claim.sub', '', false);
do $assert_no_uid$
begin
  perform public.reset_my_data();
  raise exception 'reset_my_data executou sem auth.uid()';
exception when sqlstate '42501' then
  null;
end
$assert_no_uid$;

-- A apaga os próprios dados (transação própria para os gatilhos adiados rodarem no commit).
select set_config('request.jwt.claim.sub', '70000000-0000-4000-8000-0000000000a1', false);
create temp table reset_first_call as select public.reset_my_data() as result;
create temp table reset_second_call as select public.reset_my_data() as result;
select set_config('request.jwt.claim.sub', '', false);
reset role;

do $assert_reset$
declare
  v_a uuid := '70000000-0000-4000-8000-0000000000a1';
  v_b uuid := '70000000-0000-4000-8000-0000000000b2';
  v_snapshot record;
  v_first jsonb;
  v_second jsonb;
  v_after jsonb;
  v_table text;
begin
  select * into v_snapshot from reset_snapshot;
  select result into v_first from reset_first_call;
  select result into v_second from reset_second_call;

  if (v_first->>'removed_rows')::bigint <> pg_temp.total(v_snapshot.a_financial) then
    raise exception 'removed_rows (%) deveria somar todas as linhas financeiras de A (%)',
      v_first->>'removed_rows', pg_temp.total(v_snapshot.a_financial);
  end if;
  if (v_second->>'removed_rows')::bigint <> 0 then
    raise exception 'Segunda chamada deveria remover 0 linhas; removeu %', v_second->>'removed_rows';
  end if;

  v_after := pg_temp.row_counts(v_a, pg_temp.financial_tables());
  if pg_temp.total(v_after) <> 0 then
    raise exception 'Tabelas financeiras de A não ficaram vazias: %', v_after;
  end if;

  foreach v_table in array pg_temp.kept_tables() loop
    if (pg_temp.row_counts(v_a, array[v_table])->>v_table)::bigint < 1 then
      raise exception 'Reset apagou dado que deveria ser mantido: %', v_table;
    end if;
  end loop;
  if not exists(select 1 from auth.users where id=v_a) then
    raise exception 'Reset removeu a identidade do usuário';
  end if;
  if not exists(select 1 from public.profiles where id=v_a and display_name='Pessoa A') then
    raise exception 'Reset alterou ou removeu o perfil';
  end if;
  if not exists(select 1 from public.settings where user_id=v_a and theme='light') then
    raise exception 'Reset alterou ou removeu os ajustes';
  end if;

  if pg_temp.row_counts(v_b, pg_temp.financial_tables()) <> v_snapshot.b_financial then
    raise exception 'Reset de A alterou dados financeiros de B';
  end if;
  if pg_temp.row_counts(v_b, pg_temp.kept_tables()) <> v_snapshot.b_kept then
    raise exception 'Reset de A alterou dados não financeiros de B';
  end if;
  if current_setting('app.cleanup_financial_ledger_user', true) is not null
     and current_setting('app.cleanup_financial_ledger_user', true) <> '' then
    raise exception 'Sinal de limpeza do ledger vazou para fora da transação';
  end if;

  if has_function_privilege('anon','public.reset_my_data()','EXECUTE')
     or not has_function_privilege('authenticated','public.reset_my_data()','EXECUTE') then
    raise exception 'Grants incorretos para reset_my_data';
  end if;
  if has_function_privilege('authenticated','private.purge_user_financial_data(uuid)','EXECUTE')
     or has_function_privilege('anon','private.purge_user_financial_data(uuid)','EXECUTE') then
    raise exception 'Rotina interna de limpeza não pode ser executada por clientes';
  end if;
end
$assert_reset$;

-- Diários de B continuam contabilizados e imutáveis fora da limpeza.
do $assert_ledger_guard$
begin
  delete from private.journal_entries
   where user_id='70000000-0000-4000-8000-0000000000b2' and status='posted';
  raise exception 'Diário contabilizado foi apagado sem o sinal de limpeza';
exception when sqlstate '55000' then
  null;
end
$assert_ledger_guard$;

-- Regressão de excluir-conta: delete_user_financial_data precisa funcionar com
-- diários contabilizados e proventos recebidos.
set role service_role;
select public.delete_user_financial_data('70000000-0000-4000-8000-0000000000b2');
reset role;

do $assert_account_deletion$
declare
  v_after jsonb;
begin
  v_after := pg_temp.row_counts('70000000-0000-4000-8000-0000000000b2', pg_temp.financial_tables());
  if pg_temp.total(v_after) <> 0 then
    raise exception 'delete_user_financial_data deixou dados financeiros: %', v_after;
  end if;
end
$assert_account_deletion$;

delete from auth.users where id in (
  '70000000-0000-4000-8000-0000000000a1','70000000-0000-4000-8000-0000000000b2'
);
drop table reset_snapshot, reset_first_call, reset_second_call;

select 'GranaViva reset_my_data assertions passed.' as result;
