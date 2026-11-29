-- Verifica ACLs e executa a rotina com UUID sem registros para validar
-- referências/tabelas e o caminho transacional sem tocar em dados reais.
do $$
declare
  v_user_id uuid := '00000000-0000-4000-8000-000000000099';
begin
  if has_function_privilege('anon', 'public.delete_user_financial_data(uuid)', 'EXECUTE') then
    raise exception 'anon não deve executar delete_user_financial_data';
  end if;
  if has_function_privilege('authenticated', 'public.delete_user_financial_data(uuid)', 'EXECUTE') then
    raise exception 'authenticated não deve executar delete_user_financial_data';
  end if;
  if not has_function_privilege('service_role', 'public.delete_user_financial_data(uuid)', 'EXECUTE') then
    raise exception 'service_role deve executar delete_user_financial_data';
  end if;
  perform public.delete_user_financial_data(v_user_id);
end;
$$;
