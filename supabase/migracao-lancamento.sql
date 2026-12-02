-- Lançamento (05/12/2026): promoção com data de início, combos vendidos só num período
-- e créditos de brinde (escaneamento simples) para quem compra durante a promoção.

alter table public.combos add column if not exists promocao_de date;            -- início da promoção (vazio = já vale)
alter table public.combos add column if not exists brinde_creditos int not null default 0 check (brinde_creditos >= 0); -- escaneamentos de brinde na promoção
alter table public.combos add column if not exists venda_de date;               -- combo só aparece a partir de (vazio = sempre)
alter table public.combos add column if not exists venda_ate date;              -- combo só aparece até (vazio = sempre)
alter table public.compras add column if not exists brinde_creditos int not null default 0;

create or replace function public.criar_compra(p_combo uuid)
returns compras language plpgsql security definer set search_path = public as $$
declare cb combos%rowtype; v numeric; r compras%rowtype; promo boolean;
        hj date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if auth.uid() is null then raise exception 'Faça login.'; end if;
  select * into cb from combos where id = p_combo and ativo and tipo <> 'adicional'
     and (venda_de is null or venda_de <= hj) and (venda_ate is null or venda_ate >= hj);
  if not found then raise exception 'Combo indisponível.'; end if;
  promo := cb.preco_promocional is not null
           and (cb.promocao_de is null or cb.promocao_de <= hj)
           and (cb.promocao_ate is null or cb.promocao_ate >= hj);
  v := case when promo then cb.preco_promocional else cb.preco end;
  insert into compras (dentista_id, combo_id, combo_nome, qtd_creditos, modalidade, validade_dias, valor, tipo, brinde_creditos)
  values (auth.uid(), cb.id, cb.nome, cb.qtd_creditos, cb.modalidade, cb.validade_dias, v, cb.tipo,
          case when promo then cb.brinde_creditos else 0 end)
  returning * into r;
  return r;
end $$;

-- libera os créditos comprados + os de brinde (escaneamento simples)
create or replace function public.liberar_compra(p_compra uuid, p_transacao text default null)
returns void language plpgsql security definer set search_path = public as $$
declare c compras%rowtype; val date;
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
  val := (now() at time zone 'America/Sao_Paulo')::date + c.validade_dias;
  insert into creditos (compra_id, dentista_id, modalidade, validade, tipo)
  select c.id, c.dentista_id, c.modalidade, val, c.tipo from generate_series(1, c.qtd_creditos);
  insert into creditos (compra_id, dentista_id, modalidade, validade, tipo)
  select c.id, c.dentista_id, c.modalidade, val, 'scanner' from generate_series(1, c.brinde_creditos);
end $$;
