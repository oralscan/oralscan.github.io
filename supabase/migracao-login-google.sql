-- =====================================================================
-- LOGIN COM GOOGLE (sem questionário de cadastro)
-- Rode uma vez no SQL Editor do Supabase. Também já está no fim do schema.sql.
--
-- O Google só fornece nome, e-mail e foto. O perfil nasce com isso e os dados
-- profissionais (WhatsApp, CRO, CPF/CNPJ, clínica) e o aceite LGPD são pedidos
-- na primeira compra. A planilha recebe o lead na hora (aba Dentistas) e a
-- linha é completada quando o dentista preenche os dados.
-- =====================================================================
create or replace function public.novo_usuario() returns trigger
language plpgsql security definer set search_path = public as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into perfis (id, nome, cro, cro_uf, cpf_cnpj, clinica, telefone, whatsapp, email,
                      endereco, bairro, cidade, cep, consentimento_lgpd, papel, aceita_contato, aceita_contato_em)
  values (new.id,
          -- cadastro por e-mail manda "nome"; o Google manda "full_name" / "name"
          coalesce(nullif(m->>'nome',''), nullif(m->>'full_name',''), nullif(m->>'name',''), ''),
          coalesce(m->>'cro',''), coalesce(m->>'cro_uf',''),
          coalesce(m->>'cpf_cnpj',''), coalesce(m->>'clinica',''), coalesce(m->>'telefone',''),
          coalesce(m->>'whatsapp',''), new.email, coalesce(m->>'endereco',''),
          coalesce(m->>'bairro',''), coalesce(m->>'cidade',''), coalesce(m->>'cep',''),
          case when (m->>'consentimento') = 'true' then now() end,
          case when exists (select 1 from admins_convidados where lower(email) = lower(new.email)) then 'admin' else 'dentista' end,
          coalesce((m->>'aceita_contato') = 'true', false),
          case when (m->>'aceita_contato') = 'true' then now() end)
  on conflict (id) do nothing;
  return new;
end $$;
