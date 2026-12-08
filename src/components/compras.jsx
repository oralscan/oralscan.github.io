import { useState } from 'react'
import { api } from '../lib/api.js'
import { Campo, Modal, useAviso } from './ui.jsx'
import { ModalAvisoWhats } from './admin.jsx'
import { moeda } from '../lib/tempo.js'

// Peças das telas de compras do admin (Pedidos e ficha do dentista).

export function haQuanto(d) {
  const min = Math.max(0, Math.round((Date.now() - new Date(d).getTime()) / 60000))
  if (min < 1) return 'agora'
  if (min < 60) return `há ${min} min`
  const h = Math.round(min / 60)
  if (h < 24) return `há ${h} h`
  const dias = Math.round(h / 24)
  return `há ${dias} ${dias === 1 ? 'dia' : 'dias'}`
}

export function msgCompra(tipo, c, nomeDentista) {
  const nome = nomeDentista || c.dentista?.nome || ''
  if (tipo === 'liberar') return `Olá, ${nome}! ✅ Recebemos seu pagamento de ${moeda(c.valor)} do ${c.combo_nome}. ${c.qtd_creditos === 1 ? 'Seu crédito já está liberado' : `Seus ${c.qtd_creditos} créditos já estão liberados`} no app Oral Scan — é só agendar. Obrigada!`
  if (tipo === 'cancelar') return `Olá, ${nome}. Sua compra pendente do ${c.combo_nome} foi cancelada. Se ainda quiser o combo, é só gerar um novo pedido pelo app. Oral Scan`
  if (tipo === 'cobrar') return `Olá, ${nome}! Aqui é da Oral Scan. Vi seu pedido do ${c.combo_nome} (${moeda(c.valor)}) no app. Conseguiu fazer o pagamento? Se preferir, podemos combinar PIX ou cartão na maquininha.`
  return ''
}

export function BotaoComprovante({ c, classe = 'btn' }) {
  const avisar = useAviso()
  async function abrir() {
    const janela = window.open('', '_blank')
    try {
      const url = await api.urlComprovante(c.comprovante_path)
      if (janela) janela.location.href = url
      else window.location.href = url
    } catch (er) { janela?.close(); avisar(er.message, 'erro') }
  }
  return <button type="button" className={classe} onClick={abrir}>📎 Ver comprovante</button>
}

// acao = { tipo: 'liberar' | 'cancelar', c: compra, dentista?: { nome, whatsapp, telefone } }
export function AcaoCompra({ acao, fechar, aoMudar }) {
  const avisar = useAviso()
  const [comoPagou, setComoPagou] = useState({ forma: 'pix', parcelas: 1 })
  const [aviso, setAviso] = useState(null)
  const d = acao?.dentista || acao?.c?.dentista || {}

  async function executar() {
    const { tipo, c } = acao
    try {
      if (tipo === 'liberar') await api.liberarCompra(c.id, comoPagou.forma, Number(comoPagou.parcelas))
      if (tipo === 'cancelar') await api.cancelarCompra(c.id)
      const titulo = tipo === 'liberar' ? 'Pagamento confirmado e créditos liberados.' : 'Pedido cancelado.'
      avisar(titulo); fechar(); setComoPagou({ forma: 'pix', parcelas: 1 }); aoMudar?.()
      window.dispatchEvent(new Event('pedidos-mudaram'))
      setAviso({ numero: d.whatsapp || d.telefone, titulo, texto: msgCompra(tipo, c, d.nome) })
    } catch (er) { avisar(er.message, 'erro') }
  }

  return (
    <>
      <Modal titulo={acao?.tipo === 'cancelar' ? 'Cancelar pedido' : 'Confirmar pagamento'} aberto={!!acao} fechar={fechar}>
        {acao && (
          <div className="pilha">
            <p><strong>{d.nome}</strong><br />{acao.c.combo_nome} · {moeda(acao.c.valor)}</p>
            {acao.tipo === 'liberar' && acao.c.comprovante_path && <BotaoComprovante c={acao.c} />}
            {acao.tipo === 'liberar' ? (
              <>
                <div className="linha" style={{ alignItems: 'flex-end' }}>
                  <Campo rotulo="Como foi pago?">
                    <select value={comoPagou.forma} onChange={(e) => setComoPagou({ ...comoPagou, forma: e.target.value })}>
                      <option value="pix">PIX</option>
                      <option value="credit_card">Maquininha · crédito</option>
                      <option value="debit_card">Maquininha · débito</option>
                    </select>
                  </Campo>
                  {comoPagou.forma === 'credit_card' && (
                    <Campo rotulo="Parcelas">
                      <select value={comoPagou.parcelas} onChange={(e) => setComoPagou({ ...comoPagou, parcelas: e.target.value })}>
                        {Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>{i === 0 ? 'À vista' : `${i + 1}x`}</option>)}
                      </select>
                    </Campo>
                  )}
                </div>
                <div className="alerta alerta-aviso">Confirme somente depois de ver {comoPagou.forma === 'pix' ? 'o PIX no extrato' : 'a transação aprovada na maquininha'}. {acao.c.qtd_creditos === 1 ? 'O crédito será liberado' : `Os ${acao.c.qtd_creditos} créditos serão liberados`} na hora.</div>
              </>
            ) : <p>Cancelar este pedido? Nenhum crédito foi liberado ainda.</p>}
            <div className="linha" style={{ justifyContent: 'flex-end' }}>
              <button className="btn" onClick={fechar}>Voltar</button>
              <button className="btn btn-primario" onClick={executar}>{acao.tipo === 'liberar' ? 'Confirmar e liberar' : 'Cancelar pedido'}</button>
            </div>
          </div>
        )}
      </Modal>
      <ModalAvisoWhats aviso={aviso} fechar={() => setAviso(null)} />
    </>
  )
}
