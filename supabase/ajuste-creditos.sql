-- Ajuste manual de créditos pela clínica (ficha do dentista):
-- adicionar (cortesia/correção), remover ou transferir para outro dentista.
-- Créditos adicionados à mão não têm compra de origem (compra_id vazio) e não entram no faturamento.

alter table public.creditos alter column compra_id drop not null;
alter table public.creditos add column if not exists obs text;

create or replace function public.ajustar_creditos(
  p_dentista uuid, p_acao text, p_tipo text, p_qtd int,
  p_destino uuid default null, p_motivo text default ''
) returns int language plpgsql security definer set search_path = public as $$
declare n int; nota text;
begin
  if not eh_admin() then raise exception 'Apenas a clínica pode ajustar créditos.'; end if;
  if p_qtd is null or p_qtd < 1 or p_qtd > 100 then raise exception 'Quantidade inválida.'; end if;
  if p_tipo not in ('scanner','scanner_relatorio','relatorio') then raise exception 'Tipo de crédito inválido.'; end if;
  if not exists (select 1 from perfis where id = p_dentista) then raise exception 'Dentista não encontrado.'; end if;
  nota := to_char(now() at time zone 'America/Sao_Paulo', 'DD/MM/YYYY') || ' · ' ||
          coalesce(nullif(trim(p_motivo), ''), 'ajuste manual');

  if p_acao = 'adicionar' then
    insert into creditos (compra_id, dentista_id, modalidade, validade, tipo, obs)
    select null, p_dentista, 'ambos', '9999-12-31', p_tipo, 'Adicionado: ' || nota
      from generate_series(1, p_qtd);
    return p_qtd;
  end if;

  if p_acao = 'transferir' then
    if p_destino is null or p_destino = p_dentista then raise exception 'Escolha outro dentista para receber.'; end if;
    if not exists (select 1 from perfis where id = p_destino) then raise exception 'Dentista de destino não encontrado.'; end if;
  elsif p_acao <> 'remover' then
    raise exception 'Ação inválida.';
  end if;

  select count(*) into n from creditos
   where dentista_id = p_dentista and status = 'disponivel' and tipo = p_tipo;
  if n < p_qtd then raise exception 'O dentista só tem % crédito(s) disponível(is) deste tipo.', n; end if;

  with alvo as (
    select id from creditos
     where dentista_id = p_dentista and status = 'disponivel' and tipo = p_tipo
     order by validade desc, criado_em desc
     limit p_qtd for update
  )
  update creditos c set
    status      = case when p_acao = 'remover' then 'estornado' else c.status end,
    dentista_id = case when p_acao = 'transferir' then p_destino else c.dentista_id end,
    obs = case when p_acao = 'remover' then 'Removido: ' else 'Transferido: ' end || nota
   from alvo where c.id = alvo.id;
  return p_qtd;
end $$;

revoke execute on function public.ajustar_creditos(uuid, text, text, int, uuid, text) from anon, public;
grant execute on function public.ajustar_creditos(uuid, text, text, int, uuid, text) to authenticated;
