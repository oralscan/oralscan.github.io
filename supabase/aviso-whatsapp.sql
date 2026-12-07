-- Aviso no WhatsApp da clínica a cada venda (CallMeBot, grátis, uso pessoal).
-- Ativação: do WhatsApp que vai receber, mande "I allow callmebot to send me messages"
-- para +34 663 59 48 46; o bot responde com a APIKEY. Depois grave em integracoes:
--   update integracoes set whats_aviso_fone = '+5514...', whats_aviso_apikey = '...' where id = 1;

alter table public.integracoes add column if not exists whats_aviso_fone text;
alter table public.integracoes add column if not exists whats_aviso_apikey text;

create or replace function public.urlencode(t text) returns text
language plpgsql immutable as $$
declare b bytea := convert_to(coalesce(t, ''), 'UTF8'); r text := ''; c int;
begin
  for i in 0 .. length(b) - 1 loop
    c := get_byte(b, i);
    if (c between 48 and 57) or (c between 65 and 90) or (c between 97 and 122) or c in (45, 46, 95, 126) then
      r := r || chr(c);
    else
      r := r || '%' || upper(lpad(to_hex(c), 2, '0'));
    end if;
  end loop;
  return r;
end $$;

create or replace function public.avisar_venda_whatsapp() returns trigger
language plpgsql security definer set search_path = public, extensions as $fn$
declare i integracoes%rowtype; p perfis%rowtype; msg text; zap text;
begin
  select * into i from integracoes where id = 1;
  if coalesce(i.whats_aviso_fone, '') = '' or coalesce(i.whats_aviso_apikey, '') = '' then return new; end if;
  -- só compra nova (aguardando pagamento) ou PIX que caiu sozinho pelo Mercado Pago
  if tg_op = 'INSERT' and new.status <> 'pendente' then return new; end if;
  if tg_op = 'UPDATE' and not (new.status = 'pago' and old.status <> 'pago' and new.gateway = 'mercadopago') then return new; end if;
  select * into p from perfis where id = new.dentista_id;
  zap := regexp_replace(coalesce(p.whatsapp, ''), '\D', '', 'g');
  if zap <> '' and length(zap) <= 11 then zap := '55' || zap; end if;
  msg := case when tg_op = 'INSERT'
           then '🦷 *Nova compra no Oral Scan* (aguardando pagamento)'
           else '✅ *PIX recebido no Oral Scan* (créditos já liberados)' end
      || E'\n\n*Dentista:* ' || coalesce(p.nome, '—')
      || coalesce(E'\n*Clínica:* ' || nullif(p.clinica, ''), '')
      || E'\n*Combo:* ' || coalesce(new.combo_nome, '—')
      || E'\n*Valor:* R$ ' || replace(to_char(new.valor, 'FM9999990.00'), '.', ',')
      || coalesce(E'\n*WhatsApp:* https://wa.me/' || nullif(zap, ''), '')
      || case when tg_op = 'INSERT' then E'\n\nConfirme o pagamento em: https://oralscan.app.br/#/admin/vendas' else '' end;
  perform net.http_get(
    url := 'https://api.callmebot.com/whatsapp.php?phone=' || urlencode(i.whats_aviso_fone)
           || '&text=' || urlencode(msg) || '&apikey=' || urlencode(i.whats_aviso_apikey),
    timeout_milliseconds := 15000);
  return new;
exception when others then
  return new; -- nunca bloquear a venda por falha no aviso
end $fn$;

drop trigger if exists venda_aviso_whatsapp on public.compras;
create trigger venda_aviso_whatsapp after insert or update of status on public.compras
  for each row execute function public.avisar_venda_whatsapp();
