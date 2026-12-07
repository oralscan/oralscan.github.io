-- Créditos sem validade: ficam com o dentista até serem usados.
-- Mantém a coluna validade (not null) e usa 9999-12-31 como "sem validade";
-- agendar/pedir_relatorio continuam funcionando sem mudança (validade >= hoje).

-- créditos já comprados e ainda não usados também deixam de vencer
update public.creditos set validade = '9999-12-31' where status = 'disponivel';

create or replace function public.liberar_compra(p_compra uuid, p_transacao text default null)
returns void language plpgsql security definer set search_path = public as $$
declare c compras%rowtype; val date := '9999-12-31';
begin
  if auth.uid() is not null and not eh_admin() then
    raise exception 'Apenas o administrador ou o intermediador de pagamento podem liberar compras.';
  end if;
  select * into c from compras where id = p_compra for update;
  if not found then raise exception 'Compra não encontrada'; end if;
  if c.status = 'pago' then return; end if;
  if c.status <> 'pendente' then raise exception 'Compra está %', c.status; end if;
  update compras set status = 'pago', pago_em = now(),
         transacao_id = coalesce(p_transacao, transacao_id) where id = p_compra;
  insert into creditos (compra_id, dentista_id, modalidade, validade, tipo)
  select c.id, c.dentista_id, c.modalidade, val, c.tipo from generate_series(1, c.qtd_creditos);
  insert into creditos (compra_id, dentista_id, modalidade, validade, tipo)
  select c.id, c.dentista_id, c.modalidade, val, 'scanner' from generate_series(1, c.brinde_creditos);
end $$;
