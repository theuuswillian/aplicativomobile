begin;

-- Amplia as classes aceitas em investment_assets para fundos, previdência e outros investimentos.
-- Migration aditiva: apenas acrescenta valores ao CHECK existente; nenhuma linha muda.
-- Enquanto ela não for aplicada, o app grava esses tipos como 'fixed_income' com o tipo real em
-- metadata.investment_kind (sem cotação automática nem Radar), e continua lendo os dois formatos.
-- Radar (radar_alerts) e o feed de cotações continuam restritos às classes de mercado.

alter table public.investment_assets
  drop constraint if exists investment_assets_asset_class_check;

alter table public.investment_assets
  add constraint investment_assets_asset_class_check
  check (asset_class in ('stock','fii','etf','bdr','fixed_income','crypto','fund','pension','other'));

comment on column public.investment_assets.asset_class is
  'Classe do ativo. fund, pension e other não têm cotação automática; o tipo exibido pode vir de metadata.investment_kind.';

commit;
