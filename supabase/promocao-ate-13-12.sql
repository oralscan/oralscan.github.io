-- Promoção de lançamento prorrogada: de hoje até domingo 13/12/2026 (horário de Brasília).
-- 14/12 00:00 (03:00 UTC) volta sozinha aos preços publicados.

update public.combos c set preco = v.preco, preco_promocional = v.promo, brinde_creditos = v.brinde,
       promocao_de = '2026-12-05', promocao_ate = '2026-12-13', descricao = ''
from (values ('Combo 5 escaneamentos', 750, 600, 0),
             ('Combo 10 escaneamentos', 1500, 1200, 0),
             ('Combo 5 escaneamentos + relatório', 1125, 900, 1),
             ('Combo 10 escaneamentos + relatório', 2250, 1800, 2)) v(nome, preco, promo, brinde)
where c.nome = v.nome;

update public.combos set promocao_ate = '2026-12-13', venda_ate = '2026-12-13'
where nome in ('Combo 5 relatórios', 'Combo 10 relatórios');

select cron.schedule('promocao-fim', '0 3 14 12 *', $p$
  update public.combos c set preco = v.preco, preco_promocional = null, brinde_creditos = 0,
         promocao_de = null, promocao_ate = null, descricao = v.descr
  from (values ('Combo 5 escaneamentos', 600, '20% de desconto: R$ 120 cada'),
               ('Combo 10 escaneamentos', 1200, '20% de desconto: R$ 120 cada'),
               ('Combo 5 escaneamentos + relatório', 900, '20% de desconto: R$ 180 cada'),
               ('Combo 10 escaneamentos + relatório', 1800, '20% de desconto: R$ 180 cada')) v(nome, preco, descr)
  where c.nome = v.nome;
  select cron.unschedule('promocao-fim');
$p$);

select jobname, schedule, active from cron.job;
select nome, preco, preco_promocional, promocao_ate, brinde_creditos, venda_ate from public.combos where tipo <> 'adicional' order by tipo, preco;
