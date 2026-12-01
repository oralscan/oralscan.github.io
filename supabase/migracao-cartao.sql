-- =====================================================================
-- PAGAMENTO POR CARTÃO (Checkout Pro do Mercado Pago)
-- Rode uma vez no SQL Editor. Também está no fim do schema.sql.
-- Guarda como cada compra foi paga e manda isso para a planilha (coluna "Forma").
-- =====================================================================
alter table public.compras add column if not exists forma_pagamento text not null default 'pix';
alter table public.compras add column if not exists parcelas int not null default 1;

create or replace function public.enviar_venda_planilha() returns trigger
language plpgsql security definer set search_path = public, extensions as $fn$
declare i integracoes%rowtype; p perfis%rowtype;
begin
  select * into i from integracoes where id = 1;
  if i.planilha_url is null or i.planilha_url = '' then return new; end if;
  select * into p from perfis where id = new.dentista_id;
  perform net.http_post(
    url := i.planilha_url,
    body := jsonb_build_object(
      'token', i.planilha_token, 'compra_id', new.id, 'criado_em', new.criado_em, 'pago_em', new.pago_em,
      'status', new.status, 'nome', p.nome, 'email', p.email, 'whatsapp', p.whatsapp, 'cro', p.cro || '/' || p.cro_uf,
      'clinica', p.clinica, 'cpf_cnpj', p.cpf_cnpj, 'combo', new.combo_nome, 'creditos', new.qtd_creditos,
      'valor', new.valor, 'transacao_id', new.transacao_id, 'gateway', new.gateway,
      'forma', new.forma_pagamento, 'parcelas', new.parcelas),
    headers := '{"Content-Type": "application/json"}'::jsonb,
    timeout_milliseconds := 10000
  );
  return new;
exception when others then
  return new; -- nunca bloquear a venda por falha na planilha
end $fn$;
