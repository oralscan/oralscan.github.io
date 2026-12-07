-- Aviso por e-mail quando o dentista anexa (ou troca) o comprovante de pagamento.
-- Manda para o mesmo Apps Script da planilha, com tipo = 'comprovante' (não grava linha na planilha).
create or replace function public.avisar_comprovante() returns trigger
language plpgsql security definer set search_path = public, extensions as $fn$
declare i integracoes%rowtype; p perfis%rowtype;
begin
  select * into i from integracoes where id = 1;
  if i.planilha_url is null or i.planilha_url = '' then return new; end if;
  select * into p from perfis where id = new.dentista_id;
  perform net.http_post(
    url := i.planilha_url,
    body := jsonb_build_object(
      'token', i.planilha_token, 'tipo', 'comprovante', 'troca', old.comprovante_path is not null,
      'compra_id', new.id, 'nome', p.nome, 'email', p.email, 'whatsapp', p.whatsapp,
      'cro', p.cro || '/' || p.cro_uf, 'clinica', p.clinica, 'combo', new.combo_nome,
      'valor', new.valor, 'gateway', new.gateway),
    headers := '{"Content-Type": "application/json"}'::jsonb,
    timeout_milliseconds := 10000
  );
  return new;
exception when others then
  return new; -- nunca bloquear o envio do comprovante por falha no aviso
end $fn$;

drop trigger if exists comprovante_aviso on public.compras;
create trigger comprovante_aviso after update of comprovante_em on public.compras
  for each row when (new.comprovante_path is not null and new.comprovante_em is distinct from old.comprovante_em)
  execute function public.avisar_comprovante();
