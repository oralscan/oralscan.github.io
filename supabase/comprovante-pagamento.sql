-- Comprovante de pagamento anexado pelo dentista (compra pendente).
-- Arquivo no Storage privado "comprovantes", caminho <dentista_id>/<compra_id>.<ext>

alter table public.compras
  add column if not exists comprovante_path text,
  add column if not exists comprovante_em timestamptz;

insert into storage.buckets (id, name, public) values ('comprovantes', 'comprovantes', false)
  on conflict (id) do nothing;

drop policy if exists comprovantes_ler on storage.objects;
create policy comprovantes_ler on storage.objects for select
  using (bucket_id = 'comprovantes' and (eh_admin() or (storage.foldername(name))[1] = auth.uid()::text));
drop policy if exists comprovantes_enviar on storage.objects;
create policy comprovantes_enviar on storage.objects for insert
  with check (bucket_id = 'comprovantes' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists comprovantes_trocar on storage.objects;
create policy comprovantes_trocar on storage.objects for update
  using (bucket_id = 'comprovantes' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists comprovantes_admin on storage.objects;
create policy comprovantes_admin on storage.objects for all
  using (bucket_id = 'comprovantes' and eh_admin()) with check (bucket_id = 'comprovantes' and eh_admin());

-- o dentista só registra o comprovante na própria compra pendente
create or replace function public.anexar_comprovante(p_compra uuid, p_path text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Faça login.'; end if;
  if split_part(p_path, '/', 1) <> auth.uid()::text then raise exception 'Arquivo inválido.'; end if;
  update compras set comprovante_path = p_path, comprovante_em = now()
   where id = p_compra and dentista_id = auth.uid() and status = 'pendente';
  if not found then raise exception 'Esta compra não aceita mais comprovante.'; end if;
end $$;
grant execute on function public.anexar_comprovante(uuid, text) to authenticated;
