-- =====================================================================
-- ITENS DA TABELA DE PREÇOS (planilha "Balanço de custo")
-- * Cada combo tem um TIPO e os créditos só valem para aquele tipo:
--     scanner            -> agenda escaneamento
--     scanner_relatorio  -> agenda escaneamento já com relatório (laudo)
--     relatorio          -> relatório avulso, pedido sobre um escaneamento já agendado/feito
--     adicional          -> produto impresso (placa, faceta, modelo): escolhido no
--                           agendamento e pago à parte (gera uma compra própria)
-- Rode uma vez no SQL Editor. Também está no fim do schema.sql.
-- =====================================================================
alter table public.combos add column if not exists tipo text not null default 'scanner';
alter table public.combos drop constraint if exists combos_tipo_check;
alter table public.combos add constraint combos_tipo_check check (tipo in ('scanner','scanner_relatorio','relatorio','adicional'));

alter table public.compras add column if not exists tipo text not null default 'scanner';
alter table public.compras add column if not exists agendamento_id uuid references public.agendamentos(id);
alter table public.compras alter column combo_id drop not null;

alter table public.creditos add column if not exists tipo text not null default 'scanner';

alter table public.agendamentos add column if not exists com_relatorio boolean not null default false;
alter table public.agendamentos add column if not exists relatorio_pedido_em timestamptz;
alter table public.agendamentos add column if not exists adicionais jsonb not null default '[]'::jsonb;
alter table public.agendamentos add column if not exists adicionais_compra_id uuid references public.compras(id);

-- compra de combo (adicionais não são vendidos sozinhos)
create or replace function public.criar_compra(p_combo uuid)
returns compras language plpgsql security definer set search_path = public as $$
declare cb combos%rowtype; v numeric; r compras%rowtype;
begin
  if auth.uid() is null then raise exception 'Faça login.'; end if;
  select * into cb from combos where id = p_combo and ativo and tipo <> 'adicional';
  if not found then raise exception 'Combo indisponível.'; end if;
  v := case when cb.preco_promocional is not null
             and (cb.promocao_ate is null or cb.promocao_ate >= (now() at time zone 'America/Sao_Paulo')::date)
            then cb.preco_promocional else cb.preco end;
  insert into compras (dentista_id, combo_id, combo_nome, qtd_creditos, modalidade, validade_dias, valor, tipo)
  values (auth.uid(), cb.id, cb.nome, cb.qtd_creditos, cb.modalidade, cb.validade_dias, v, cb.tipo)
  returning * into r;
  return r;
end $$;

-- libera os créditos do tipo comprado (compras de adicionais têm 0 créditos)
create or replace function public.liberar_compra(p_compra uuid, p_transacao text default null)
returns void language plpgsql security definer set search_path = public as $$
declare c compras%rowtype;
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
  select c.id, c.dentista_id, c.modalidade, (now() at time zone 'America/Sao_Paulo')::date + c.validade_dias, c.tipo
    from generate_series(1, c.qtd_creditos);
end $$;

-- AGENDAR: agora escolhe se é com relatório e quais adicionais
drop function if exists public.agendar(uuid, text, timestamptz, text, text, text, text, text, uuid, uuid);
create or replace function public.agendar(
  p_servico uuid, p_modalidade text, p_inicio timestamptz,
  p_paciente_nome text, p_paciente_telefone text, p_dentes text, p_obs text,
  p_endereco text default '', p_regiao uuid default null, p_dentista uuid default null,
  p_com_relatorio boolean default false, p_adicionais jsonb default '[]'::jsonb
) returns agendamentos language plpgsql security definer set search_path = public as $$
declare
  cfg config%rowtype; s servicos%rowtype; rg regioes%rowtype; cb combos%rowtype;
  dent uuid := coalesce(p_dentista, auth.uid());
  v_fim timestamptz; pre int := 0; pos int; local_ini timestamp; local_fim timestamp;
  dow text; janela jsonb; dentro boolean := false; cred uuid; r agendamentos%rowtype;
  tipo_cred text := case when p_com_relatorio then 'scanner_relatorio' else 'scanner' end;
  item jsonb; qtd int; unit numeric; itens jsonb := '[]'::jsonb; total numeric := 0; nomes text[] := '{}'; compra_ad uuid;
  hj date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if auth.uid() is null then raise exception 'Faça login.'; end if;
  if p_dentista is not null and p_dentista <> auth.uid() and not eh_admin() then
    raise exception 'Sem permissão.';
  end if;
  if not exists (select 1 from perfis where id = dent and ativo) then
    raise exception 'Cadastro inativo. Fale com a clínica.';
  end if;
  select * into cfg from config where id = 1;
  select * into s from servicos where id = p_servico and ativo;
  if not found then raise exception 'Serviço indisponível.'; end if;
  if coalesce(trim(p_paciente_nome),'') = '' then raise exception 'Informe o nome do paciente.'; end if;

  v_fim := p_inicio + make_interval(mins => s.duracao_min);
  pos := cfg.intervalo_min;
  if p_modalidade = 'externo' then
    select * into rg from regioes where id = p_regiao and ativo;
    if not found then raise exception 'Região não atendida no atendimento externo.'; end if;
    if coalesce(trim(p_endereco),'') = '' then raise exception 'Informe o endereço do atendimento.'; end if;
    pre := rg.deslocamento_min;
    pos := greatest(rg.deslocamento_min, cfg.intervalo_externo_min);
  elsif p_modalidade <> 'sede' then
    raise exception 'Modalidade inválida.';
  end if;

  if not eh_admin() and p_inicio < now() + make_interval(hours => cfg.antecedencia_horas) then
    raise exception 'Agendamentos só com % horas de antecedência.', cfg.antecedencia_horas;
  end if;

  local_ini := p_inicio at time zone 'America/Sao_Paulo';
  local_fim := v_fim at time zone 'America/Sao_Paulo';
  dow := extract(dow from local_ini)::int::text;
  for janela in select * from jsonb_array_elements(coalesce(cfg.horarios->dow, '[]'::jsonb)) loop
    if local_ini::time >= (janela->>'ini')::time and local_fim::time <= (janela->>'fim')::time
       and local_ini::date = local_fim::date then
      dentro := true;
    end if;
  end loop;
  if not dentro then raise exception 'Horário fora do funcionamento.'; end if;

  if exists (select 1 from bloqueios
             where tstzrange(inicio, fim) && tstzrange(p_inicio - make_interval(mins => pre), v_fim)) then
    raise exception 'Horário bloqueado na agenda.';
  end if;

  -- adicionais (produtos impressos): preços sempre do banco
  for item in select * from jsonb_array_elements(coalesce(p_adicionais, '[]'::jsonb)) loop
    qtd := coalesce((item->>'qtd')::int, 1);
    if qtd < 1 or qtd > 32 then raise exception 'Quantidade inválida de adicional.'; end if;
    select * into cb from combos where id = (item->>'id')::uuid and tipo = 'adicional' and ativo;
    if not found then raise exception 'Produto adicional indisponível.'; end if;
    unit := case when cb.preco_promocional is not null and (cb.promocao_ate is null or cb.promocao_ate >= hj)
                 then cb.preco_promocional else cb.preco end;
    itens := itens || jsonb_build_object('id', cb.id, 'nome', cb.nome, 'qtd', qtd, 'preco', unit, 'total', unit * qtd);
    total := total + unit * qtd;
    nomes := nomes || (case when qtd > 1 then qtd || 'x ' else '' end || cb.nome);
  end loop;

  -- crédito do tipo certo, compatível com a modalidade, o que vence primeiro
  select id into cred from creditos
   where dentista_id = dent and status = 'disponivel' and tipo = tipo_cred
     and validade >= hj and modalidade in ('ambos', p_modalidade)
   order by validade, criado_em limit 1 for update skip locked;
  if cred is null then
    raise exception 'Você não tem créditos de % válidos para esta modalidade. Adquira um combo.',
      case when p_com_relatorio then 'escaneamento + relatório' else 'escaneamento' end;
  end if;

  begin
    insert into agendamentos (dentista_id, servico_id, servico_nome, modalidade, inicio, fim, ocupa,
                              endereco, regiao_id, paciente_nome, paciente_telefone, dentes_regiao, observacoes,
                              credito_id, com_relatorio, adicionais)
    values (dent, s.id, s.nome, p_modalidade, p_inicio, v_fim,
            tstzrange(p_inicio - make_interval(mins => pre), v_fim + make_interval(mins => pos)),
            case when p_modalidade = 'externo' then p_endereco else cfg.endereco_sede end,
            case when p_modalidade = 'externo' then p_regiao end,
            trim(p_paciente_nome), coalesce(p_paciente_telefone,''), coalesce(p_dentes,''), coalesce(p_obs,''),
            cred, p_com_relatorio, itens)
    returning * into r;
  exception when exclusion_violation then
    raise exception 'Este horário acabou de ser reservado. Escolha outro.';
  end;
  update creditos set status = 'usado', agendamento_id = r.id where id = cred;

  if total > 0 then
    insert into compras (dentista_id, combo_id, combo_nome, qtd_creditos, modalidade, validade_dias, valor, tipo, agendamento_id)
    values (dent, null, 'Adicionais: ' || array_to_string(nomes, ', '), 0, p_modalidade, 0, total, 'adicional', r.id)
    returning id into compra_ad;
    update agendamentos set adicionais_compra_id = compra_ad where id = r.id returning * into r;
  end if;
  return r;
end $$;

-- RELATÓRIO AVULSO: usa 1 crédito de relatório num escaneamento do próprio dentista
create or replace function public.pedir_relatorio(p_id uuid)
returns agendamentos language plpgsql security definer set search_path = public as $$
declare a agendamentos%rowtype; cred uuid;
begin
  if auth.uid() is null then raise exception 'Faça login.'; end if;
  select * into a from agendamentos where id = p_id and dentista_id = auth.uid() for update;
  if not found then raise exception 'Agendamento não encontrado.'; end if;
  if a.status not in ('agendado','concluido') then raise exception 'Este agendamento está %.', a.status; end if;
  if a.com_relatorio then raise exception 'Este escaneamento já tem relatório.'; end if;
  select id into cred from creditos
   where dentista_id = auth.uid() and status = 'disponivel' and tipo = 'relatorio'
     and validade >= (now() at time zone 'America/Sao_Paulo')::date
   order by validade, criado_em limit 1 for update skip locked;
  if cred is null then raise exception 'Você não tem crédito de relatório. Compre em Combos.'; end if;
  update creditos set status = 'usado', agendamento_id = p_id where id = cred;
  update agendamentos set com_relatorio = true, relatorio_pedido_em = now(), atualizado_em = now()
   where id = p_id returning * into a;
  return a;
end $$;

-- CANCELAR: devolve TODOS os créditos do agendamento (escaneamento e relatório) e
-- cancela a cobrança de adicionais ainda não paga
create or replace function public.cancelar_agendamento(p_id uuid, p_motivo text default '', p_devolver boolean default null)
returns text language plpgsql security definer set search_path = public as $$
declare a agendamentos%rowtype; cfg config%rowtype; devolve boolean;
begin
  select * into a from agendamentos where id = p_id for update;
  if not found then raise exception 'Agendamento não encontrado.'; end if;
  if a.dentista_id is distinct from auth.uid() and not eh_admin() then raise exception 'Sem permissão.'; end if;
  if a.status <> 'agendado' then raise exception 'Este agendamento já está %.', a.status; end if;
  select * into cfg from config where id = 1;
  if eh_admin() and p_devolver is not null then
    devolve := p_devolver;
  else
    devolve := a.inicio - now() >= make_interval(hours => cfg.cancelamento_horas);
  end if;
  update agendamentos set status = 'cancelado', motivo_cancelamento = p_motivo, atualizado_em = now() where id = p_id;
  if a.adicionais_compra_id is not null then
    update compras set status = 'cancelado' where id = a.adicionais_compra_id and status = 'pendente';
  end if;
  if devolve then
    update creditos set status = 'disponivel', agendamento_id = null where agendamento_id = p_id and status = 'usado';
    return 'Cancelado. Os créditos voltaram para o seu saldo.';
  end if;
  return 'Cancelado. Pela regra de cancelamento, o crédito não foi devolvido.';
end $$;

revoke execute on function public.agendar from anon, public;
grant execute on function public.agendar to authenticated;
revoke execute on function public.pedir_relatorio(uuid) from anon, public;
grant execute on function public.pedir_relatorio(uuid) to authenticated;
