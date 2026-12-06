-- Exclusão de conta (LGPD): resíduos de WhatsApp chaveados só pelo telefone
-- são apagados junto com os dados financeiros; o reset de dados mantém o
-- vínculo (a conta continua) e não os apaga. Resíduos de outro usuário ficam
-- intactos.
\set ON_ERROR_STOP on

insert into auth.users(id,email) values
  ('61000000-0000-4000-8000-0000000000a1','gv-lgpd-a@example.invalid'),
  ('61000000-0000-4000-8000-0000000000a2','gv-lgpd-b@example.invalid')
on conflict (id) do nothing;

-- A conta A tem vínculo de WhatsApp; a B tem outro telefone (isolamento).
insert into public.whatsapp_links(user_id,phone) values
  ('61000000-0000-4000-8000-0000000000a1','+5511999990001'),
  ('61000000-0000-4000-8000-0000000000a2','+5511999990002')
on conflict (user_id) do nothing;

insert into public.whatsapp_link_attempts(phone,window_started_at,attempts) values
  ('+5511999990001',now(),3),
  ('+5511999990002',now(),1)
on conflict (phone) do nothing;

insert into public.whatsapp_outbox(idempotency_key,phone,payload,status,lease_token,lease_until) values
  ('gv-lgpd-a-1','+5511999990001','{"text":"oi"}','failed',null,null),
  ('gv-lgpd-b-1','+5511999990002','{"text":"oi"}','failed',null,null)
on conflict (idempotency_key) do nothing;

insert into public.whatsapp_inbox(message_id,payload,status) values
  ('gv-lgpd-a-msg-1','{"provider":"meta_whatsapp_cloud","message":{"id":"wamid.a","from":"5511999990001","timestamp":"1796560000","type":"text"}}','queued'),
  ('gv-lgpd-b-msg-1','{"provider":"meta_whatsapp_cloud","message":{"id":"wamid.b","from":"5511999990002","timestamp":"1796560000","type":"text"}}','queued')
on conflict (message_id) do nothing;

-- Reset de dados NÃO apaga os resíduos de WhatsApp (a conta e o vínculo continuam).
select set_config('request.jwt.claim.sub','61000000-0000-4000-8000-0000000000a1',false);
select public.reset_my_data();
select set_config('request.jwt.claim.sub','',false);

do $$
begin
  if not exists (select 1 from public.whatsapp_link_attempts where phone = '+5511999990001') then
    raise exception 'reset de dados não deveria apagar tentativas de vínculo';
  end if;
  if not exists (select 1 from public.whatsapp_outbox where phone = '+5511999990001') then
    raise exception 'reset de dados não deveria apagar o outbox';
  end if;
  if not exists (select 1 from public.whatsapp_inbox where message_id = 'gv-lgpd-a-msg-1') then
    raise exception 'reset de dados não deveria apagar o inbox';
  end if;
end $$;

-- Exclusão de conta apaga os resíduos do telefone de A e preserva os de B.
select public.delete_user_financial_data('61000000-0000-4000-8000-0000000000a1');

do $$
begin
  if exists (select 1 from public.whatsapp_link_attempts where phone = '+5511999990001') then
    raise exception 'tentativas de vínculo deveriam ser apagadas na exclusão da conta';
  end if;
  if exists (select 1 from public.whatsapp_outbox where phone = '+5511999990001') then
    raise exception 'outbox deveria ser apagado na exclusão da conta';
  end if;
  if exists (select 1 from public.whatsapp_inbox where message_id = 'gv-lgpd-a-msg-1') then
    raise exception 'inbox deveria ser apagado na exclusão da conta';
  end if;
  if not exists (select 1 from public.whatsapp_link_attempts where phone = '+5511999990002') then
    raise exception 'resíduos de outro usuário não devem ser apagados';
  end if;
  if not exists (select 1 from public.whatsapp_outbox where phone = '+5511999990002') then
    raise exception 'outbox de outro usuário não deve ser apagado';
  end if;
  if not exists (select 1 from public.whatsapp_inbox where message_id = 'gv-lgpd-b-msg-1') then
    raise exception 'inbox de outro usuário não deve ser apagado';
  end if;
end $$;

-- Limpeza do fixture.
delete from public.whatsapp_inbox where message_id in ('gv-lgpd-a-msg-1','gv-lgpd-b-msg-1');
delete from public.whatsapp_outbox where idempotency_key in ('gv-lgpd-a-1','gv-lgpd-b-1');
delete from public.whatsapp_link_attempts where phone in ('+5511999990001','+5511999990002');
delete from public.whatsapp_links where user_id in ('61000000-0000-4000-8000-0000000000a1','61000000-0000-4000-8000-0000000000a2');
delete from auth.users where id in ('61000000-0000-4000-8000-0000000000a1','61000000-0000-4000-8000-0000000000a2');
select set_config('request.jwt.claim.sub','',false);
