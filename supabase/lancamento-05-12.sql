-- Lançamento 05/12/2026: preços valem SÓ no dia 05 (horário de Brasília).
-- Agendado com pg_cron (o cron do Supabase roda em UTC: 03:00 UTC = 00:00 em Brasília).
-- Fora do dia 05 tudo fica exatamente como estava publicado.

create extension if not exists pg_cron;

-- Combos de relatório: já cadastrados, mas só aparecem (e só vendem) no dia 05.
insert into public.combos (tipo, nome, descricao, qtd_creditos, preco, preco_promocional, promocao_de, promocao_ate, venda_de, venda_ate, validade_dias, modalidade, ativo)
select 'relatorio', v.nome, '', v.qtd, v.preco, v.promo, '2026-12-05', '2026-12-05', '2026-12-05', '2026-12-05', 180, 'ambos', true
from (values ('Combo 5 relatórios', 5, 750, 600), ('Combo 10 relatórios', 10, 1500, 1200)) v(nome, qtd, preco, promo)
where not exists (select 1 from public.combos c where c.nome = v.nome);

-- 05/12 00:00 (Brasília): preço cheio riscado, preço de lançamento e brinde
select cron.schedule('lancamento-inicio', '0 3 5 12 *', $j1$
  update public.combos c set preco = v.preco, preco_promocional = v.promo, brinde_creditos = v.brinde,
         promocao_de = '2026-12-05', promocao_ate = '2026-12-05', descricao = ''
  from (values ('Combo 5 escaneamentos', 750, 600, 0),
               ('Combo 10 escaneamentos', 1500, 1200, 0),
               ('Combo 5 escaneamentos + relatório', 1125, 900, 1),
               ('Combo 10 escaneamentos + relatório', 2250, 1800, 2)) v(nome, preco, promo, brinde)
  where c.nome = v.nome;
$j1$);

-- 06/12 00:00 (Brasília): volta exatamente ao que estava publicado e apaga os agendamentos
select cron.schedule('lancamento-fim', '0 3 6 12 *', $j2$
  update public.combos c set preco = v.preco, preco_promocional = null, brinde_creditos = 0,
         promocao_de = null, promocao_ate = null, descricao = v.descr
  from (values ('Combo 5 escaneamentos', 600, '20% de desconto: R$ 120 cada'),
               ('Combo 10 escaneamentos', 1200, '20% de desconto: R$ 120 cada'),
               ('Combo 5 escaneamentos + relatório', 900, '20% de desconto: R$ 180 cada'),
               ('Combo 10 escaneamentos + relatório', 1800, '20% de desconto: R$ 180 cada')) v(nome, preco, descr)
  where c.nome = v.nome;
  select cron.unschedule('lancamento-inicio');
  select cron.unschedule('lancamento-fim');
$j2$);

select jobname, schedule, active from cron.job where jobname like 'lancamento-%';
