-- Aviso de compra nova: manda a compra para a planilha (e o Apps Script avisa a Tamires por e-mail)
-- assim que ela é criada, ainda "aguardando pagamento". Antes só ia quando mudava de status.
drop trigger if exists venda_nova_planilha on public.compras;
create trigger venda_nova_planilha after insert on public.compras
  for each row execute function public.enviar_venda_planilha();
