-- Exclusão de conta fim a fim (LGPD): resíduos de WhatsApp chaveados pelo telefone.
--
-- Ao excluir a conta, public.delete_user_financial_data já apagava os dados
-- financeiros via purge, e o deleteUser do Auth removia por cascata tudo o que
-- referencia auth.users. Ficavam para trás os resíduos chaveados só pelo
-- telefone, sem FK para o usuário:
--   - whatsapp_link_attempts (PK = phone)
--   - whatsapp_outbox (phone)
--   - whatsapp_inbox (telefone dentro de payload.message.from, sem coluna)
-- Esta migration estende delete_user_financial_data para apagar esses
-- resíduos do(s) telefone(s) vinculado(s) em whatsapp_links, antes do
-- deleteUser. O reset de dados (reset_my_data / purge) NÃO apaga esses
-- resíduos de propósito: ao apagar os dados mantendo a conta, o vínculo de
-- WhatsApp continua, como a própria interface informa.
begin;

create or replace function public.delete_user_financial_data(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_phones text[];
begin
  if p_user_id is null then
    raise exception 'user_id obrigatório' using errcode = '22004';
  end if;

  -- Transacional: qualquer falha reverte o conjunto inteiro.
  perform private.purge_user_financial_data(p_user_id);

  -- Telefones vinculados a esta conta (whatsapp_links some por cascata só
  -- quando o usuário do Auth é excluído, depois desta rotina).
  select coalesce(array_agg(phone), '{}')
    into v_phones
    from public.whatsapp_links
   where user_id = p_user_id;

  if cardinality(v_phones) > 0 then
    -- Tentativas de vínculo e mensagens na fila, chaveadas só pelo telefone.
    delete from public.whatsapp_link_attempts where phone = any (v_phones);
    delete from public.whatsapp_outbox where phone = any (v_phones);
    -- Caixa de entrada: o telefone vem em payload.message.from (só dígitos,
    -- sem '+'); normaliza para E.164 antes de comparar.
    delete from public.whatsapp_inbox
     where ('+' || (payload -> 'message' ->> 'from')) = any (v_phones);
  end if;
end;
$$;

revoke all on function public.delete_user_financial_data(uuid) from public;
revoke all on function public.delete_user_financial_data(uuid) from anon, authenticated;
grant execute on function public.delete_user_financial_data(uuid) to service_role;

commit;
