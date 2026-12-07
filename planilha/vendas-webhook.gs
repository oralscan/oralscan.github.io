function autorizarEmail() { testarAviso(); } // rode esta para autorizar o envio de e-mail

/**
 * ORAL SCAN – recebe as vendas do app (webhook do Supabase) e grava na planilha.
 *
 * Como instalar (na conta app.oralscan@gmail.com):
 * 1. script.google.com > Novo projeto > cole este arquivo.
 * 2. Troque TOKEN pelo mesmo valor gravado no Supabase (tabela integracoes)
 *    e PLANILHA_ID pelo ID da planilha "Oral Scan - Vendas".
 * 3. Implantar > Nova implantação > Tipo "App da Web"
 *    Executar como: Eu · Quem pode acessar: Qualquer pessoa > Implantar > autorizar.
 * 4. Copie a URL do app da Web (termina em /exec) e grave no Supabase.
 *
 * Cada compra ocupa UMA linha (identificada pelo ID da compra): quando o status
 * muda (pago, estornado, cancelado) a mesma linha é atualizada.
 *
 * Aba "Dentistas" (captação de leads): cada dentista que se cadastra no app ocupa
 * uma linha, atualizada sempre que o cadastro muda (mensagens com tipo = "dentista").
 */
const TOKEN = 'COLE_AQUI_O_TOKEN';
const PLANILHA_ID = 'COLE_AQUI_O_ID_DA_PLANILHA'; // parte da URL entre /d/ e /edit
const ABA = 'Vendas';

// Aviso por e-mail (Gmail) a cada compra nova e a cada PIX pago pelo Mercado Pago.
// Para avisar mais alguém, separe os e-mails com vírgula.
const AVISO_EMAILS = 'tamireslbueno@gmail.com,guilherme.salina01@gmail.com';
const LINK_VENDAS = 'https://oralscan.app.br/#/admin/pedidos';
const COLUNAS = [
  'ID da compra', 'Data da compra', 'Pago em', 'Status', 'Comprador', 'E-mail', 'WhatsApp',
  'CRO', 'Clínica', 'CPF/CNPJ', 'Combo', 'Créditos', 'Valor (R$)', 'ID transação',
  'Forma', 'Atualizado em',
];

const ABA_DENTISTAS = 'Dentistas';
const COLUNAS_DENTISTAS = [
  'ID', 'Cadastrado em', 'Nome', 'E-mail', 'WhatsApp', 'Abrir conversa', 'Telefone', 'CRO',
  'CPF/CNPJ', 'Clínica', 'Endereço', 'Bairro', 'Cidade', 'CEP', 'Situação', 'Perfil',
  'Aceita ofertas', 'Autorização em', 'Aceite LGPD', 'Atualizado em',
];

function doPost(e) {
  // uma mensagem por vez: evita linhas duplicadas e abas criadas em dobro
  const trava = LockService.getScriptLock();
  trava.waitLock(30000);
  try {
    return processar(e);
  } finally {
    trava.releaseLock();
  }
}

function processar(e) {
  try {
    const d = JSON.parse(e.postData.contents || '{}');
    if (d.token !== TOKEN) return resposta({ ok: false, erro: 'token inválido' });
    if (d.tipo === 'dentista') return gravarDentista(d);
    if (d.tipo === 'comprovante') { avisarComprovante(d); return resposta({ ok: true }); }
    const aba = obterAba();
    const linha = [
      d.compra_id, data(d.criado_em), data(d.pago_em), traduz(d.status), d.nome, d.email, d.whatsapp,
      d.cro, d.clinica, d.cpf_cnpj, d.combo, Number(d.creditos || 0), Number(d.valor || 0),
      d.transacao_id || '', forma(d),
      new Date(),
    ];
    const ids = aba.getLastRow() > 1 ? aba.getRange(2, 1, aba.getLastRow() - 1, 1).getValues().flat() : [];
    const i = ids.indexOf(d.compra_id);
    const anterior = i >= 0 ? String(aba.getRange(i + 2, 4).getValue()) : '';
    if (i >= 0) aba.getRange(i + 2, 1, 1, linha.length).setValues([linha]);
    else aba.appendRow(linha);
    // compra nova (aguardando pagamento) ou PIX que caiu sozinho pelo Mercado Pago
    const nova = i < 0 && d.status === 'pendente';
    const pagaSozinha = d.status === 'pago' && d.gateway === 'mercadopago' && anterior !== 'Pago';
    if (nova || pagaSozinha) {
      try { avisar(d, nova); } catch (err) { console.log('aviso falhou: ' + err); }
    }
    return resposta({ ok: true });
  } catch (err) {
    return resposta({ ok: false, erro: String(err) });
  }
}

function avisar(d, nova) {
  if (!AVISO_EMAILS) return;
  const valor = Number(d.valor || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const dig = so(d.whatsapp);
  const zap = dig ? 'https://wa.me/' + (dig.length <= 11 ? '55' + dig : dig) : '';
  const assunto = nova
    ? 'Nova compra no Oral Scan: ' + d.combo + ' - ' + valor + ' (aguardando pagamento)'
    : 'PIX recebido no Oral Scan: ' + d.combo + ' - ' + valor;
  const esc = (x) => String(x || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const linhaT = (r, v) => v ? '<tr><td style="color:#667;padding:4px 12px 4px 0">' + r + '</td><td style="padding:4px 0"><b>' + esc(v) + '</b></td></tr>' : '';
  const botao = (url, txt, cor) => '<a href="' + url + '" style="display:inline-block;background:' + cor + ';color:#fff;text-decoration:none;padding:10px 16px;border-radius:8px;margin:6px 8px 0 0">' + txt + '</a>';
  const html =
    '<div style="font-family:Arial,sans-serif;font-size:15px;color:#223">' +
    '<h2 style="color:#14555a;margin:0 0 6px">' + (nova ? 'Nova compra no app' : 'Pagamento recebido') + '</h2>' +
    '<p style="margin:0 0 12px">' + (nova
      ? 'A compra está <b>aguardando pagamento</b>. Confira se o PIX caiu (ou combine a maquininha) e confirme em Vendas para liberar os créditos.'
      : 'O PIX foi pago pelo Mercado Pago e os créditos já foram liberados.') + '</p>' +
    '<table style="border-collapse:collapse">' +
    linhaT('Dentista', d.nome) + linhaT('Clínica', d.clinica) + linhaT('CRO', d.cro) + linhaT('WhatsApp', fone(d.whatsapp)) +
    linhaT('E-mail', d.email) + linhaT('Combo', d.combo) + linhaT('Valor', valor) + linhaT('Forma', forma(d)) +
    '</table>' +
    (zap ? botao(zap, 'Chamar no WhatsApp', '#25a244') : '') + botao(LINK_VENDAS, 'Abrir Pedidos no app', '#14838f') +
    '</div>';
  MailApp.sendEmail({ to: AVISO_EMAILS, subject: assunto, htmlBody: html, name: 'Oral Scan' });
}

// Teste do aviso: rode no editor para receber um e-mail de exemplo (não grava na planilha).
function testarAviso() {
  avisar({ nome: 'Dentista Teste', clinica: 'Clínica Teste', cro: '12345/SP', whatsapp: '(14) 99677-2440', email: 'teste@exemplo.com',
    combo: 'Combo 5 escaneamentos', valor: 600, forma: 'pix', gateway: 'manual' }, true);
}

// Teste manual: rode esta função no editor para ver a aba sendo criada.
function testar() {
  doPost({ postData: { contents: JSON.stringify({
    token: TOKEN, compra_id: 'TESTE-123', criado_em: new Date().toISOString(), pago_em: new Date().toISOString(),
    status: 'pago', nome: 'Dentista Teste', email: 'teste@exemplo.com', combo: 'Combo Teste', creditos: 5, valor: 720,
  }) } });
}

function obterAba() {
  const ss = SpreadsheetApp.openById(PLANILHA_ID);
  let aba = ss.getSheetByName(ABA);
  if (!aba) aba = ss.insertSheet(ABA);
  if (aba.getLastRow() === 0) {
    aba.appendRow(COLUNAS);
    aba.getRange(1, 1, 1, COLUNAS.length).setFontWeight('bold').setBackground('#14838f').setFontColor('#ffffff');
    aba.setFrozenRows(1);
    aba.getRange('B:C').setNumberFormat('dd/mm/yyyy hh:mm');
    aba.getRange('P:P').setNumberFormat('dd/mm/yyyy hh:mm');
    aba.getRange('M:M').setNumberFormat('R$ #,##0.00');
  }
  return aba;
}

function gravarDentista(d) {
  const aba = obterAbaDentistas();
  const digitos = so(d.whatsapp);
  const linha = [
    d.id, data(d.criado_em), d.nome || '', d.email || '', fone(d.whatsapp), '', fone(d.telefone),
    d.cro ? d.cro + '/' + (d.cro_uf || '') : '', doc(d.cpf_cnpj), d.clinica || '', d.endereco || '',
    d.bairro || '', d.cidade || '', so(d.cep) ? molde(so(d.cep), '00000-000') : '', d.ativo === false ? 'Inativo' : 'Ativo',
    d.papel === 'admin' ? 'Admin' : 'Dentista',
    d.aceita_contato === true ? 'Sim' : 'Não', data(d.aceita_contato_em),
    data(d.consentimento_lgpd), new Date(),
  ];
  const ids = aba.getLastRow() > 1 ? aba.getRange(2, 1, aba.getLastRow() - 1, 1).getValues().flat() : [];
  const i = ids.indexOf(d.id);
  const n = i >= 0 ? i + 2 : aba.getLastRow() + 1;
  aba.getRange(n, 1, 1, linha.length).setValues([linha]);
  // link clicável (não usa fórmula, então funciona em qualquer idioma da planilha)
  const celula = aba.getRange(n, 6);
  if (digitos) {
    const url = 'https://wa.me/' + (digitos.length <= 11 ? '55' + digitos : digitos);
    celula.setRichTextValue(SpreadsheetApp.newRichTextValue().setText('Abrir conversa').setLinkUrl(url).build());
  } else {
    celula.clearContent();
  }
  return resposta({ ok: true });
}

// mesma pontuação do app, para cadastros antigos salvos só com números
function so(v) { return String(v || '').replace(/[^0-9]/g, ''); }
function molde(dig, m) { let i = 0, s = ''; for (const ch of m) { if (i >= dig.length) break; s += ch === '0' ? dig[i++] : ch; } return s; }
function fone(v) {
  let d = so(v);
  if (d.length > 11 && d.indexOf('55') === 0) d = d.slice(2);
  if (!d) return '';
  return d.length <= 10 ? molde(d, '(00) 0000-0000') : molde(d, '(00) 00000-0000');
}
function doc(v) {
  const d = so(v);
  if (!d) return '';
  return d.length <= 11 ? molde(d, '000.000.000-00') : molde(d, '00.000.000/0000-00');
}

function obterAbaDentistas() {
  const ss = SpreadsheetApp.openById(PLANILHA_ID);
  let aba = ss.getSheetByName(ABA_DENTISTAS);
  if (!aba) aba = ss.insertSheet(ABA_DENTISTAS);
  // cabeçalho sempre igual à lista de colunas (assim colunas novas aparecem sozinhas)
  const cab = aba.getRange(1, 1, 1, COLUNAS_DENTISTAS.length);
  if (cab.getValues()[0].join('|') !== COLUNAS_DENTISTAS.join('|')) {
    cab.setValues([COLUNAS_DENTISTAS]).setFontWeight('bold').setBackground('#b97f72').setFontColor('#ffffff');
    aba.setFrozenRows(1);
    aba.getRange('B:B').setNumberFormat('dd/mm/yyyy hh:mm');
    aba.getRange('R:T').setNumberFormat('dd/mm/yyyy hh:mm');
  }
  return aba;
}

function data(s) { return s ? new Date(s) : ''; }
function traduz(s) {
  return ({ pago: 'Pago', pendente: 'Pendente', estornado: 'Estornado', cancelado: 'Cancelado' })[s] || s;
}
function resposta(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// "PIX Mercado Pago", "PIX manual", "Cartão de crédito (3x)" ou "Cartão de débito"
function forma(d) {
  if (d.gateway === 'maquininha') return d.forma === 'debit_card' ? 'Maquininha · débito' : 'Maquininha · crédito ' + (Number(d.parcelas) || 1) + 'x';
  if (d.forma === 'credit_card') return 'Cartão de crédito (' + (Number(d.parcelas) || 1) + 'x)';
  if (d.forma === 'debit_card') return 'Cartão de débito';
  return d.gateway === 'mercadopago' ? 'PIX Mercado Pago' : 'PIX manual';
}

// E-mail quando o dentista anexa o comprovante de pagamento no app.
function avisarComprovante(d) {
  if (!AVISO_EMAILS) return;
  const valor = Number(d.valor || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const dig = so(d.whatsapp);
  const zap = dig ? 'https://wa.me/' + (dig.length <= 11 ? '55' + dig : dig) : '';
  const esc = (x) => String(x || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const linhaT = (r, v) => v ? '<tr><td style="color:#667;padding:4px 12px 4px 0">' + r + '</td><td style="padding:4px 0"><b>' + esc(v) + '</b></td></tr>' : '';
  const botao = (url, txt, cor) => '<a href="' + url + '" style="display:inline-block;background:' + cor + ';color:#fff;text-decoration:none;padding:10px 16px;border-radius:8px;margin:6px 8px 0 0">' + txt + '</a>';
  const html =
    '<div style="font-family:Arial,sans-serif;font-size:15px;color:#223">' +
    '<h2 style="color:#14555a;margin:0 0 6px">' + (d.troca ? 'Comprovante atualizado' : 'Comprovante de pagamento recebido') + '</h2>' +
    '<p style="margin:0 0 12px">' + esc(d.nome) + ' anexou o comprovante no app. Confira se o valor caiu e confirme o pagamento em <b>Pedidos</b> para liberar os créditos.</p>' +
    '<table style="border-collapse:collapse">' +
    linhaT('Dentista', d.nome) + linhaT('Clínica', d.clinica) + linhaT('CRO', d.cro) + linhaT('WhatsApp', fone(d.whatsapp)) +
    linhaT('Combo', d.combo) + linhaT('Valor', valor) +
    '</table>' +
    botao(LINK_VENDAS, 'Ver comprovante e confirmar', '#14838f') + (zap ? botao(zap, 'Chamar no WhatsApp', '#25a244') : '') +
    '</div>';
  MailApp.sendEmail({ to: AVISO_EMAILS, subject: 'Comprovante recebido: ' + d.nome + ' - ' + d.combo + ' - ' + valor, htmlBody: html, name: 'Oral Scan' });
}

function testarAvisoComprovante() {
  avisarComprovante({ nome: 'Dentista Teste', clinica: 'Clínica Teste', cro: '12345/SP', whatsapp: '(14) 99677-2440', combo: 'Combo 5 escaneamentos', valor: 600 });
}
