import { useState } from 'react'
import { api } from '../../lib/api.js'
import { Campo, Carregando, Modal, Selo, useAviso, useDados, Vazio } from '../../components/ui.jsx'
import { dataHoraCurta, moeda } from '../../lib/tempo.js'
import { STATUS_COMPRA, plural, formaPagamento, linkWhats } from '../../lib/util.js'
import { ModalAvisoWhats } from '../../components/admin.jsx'

// Tela direta para a Dra. ver o que cada dentista comprou e confirmar o pagamento.

function haQuanto(d) {
  const min = Math.max(0, Math.round((Date.now() - new Date(d).getTime()) / 60000))
  if (min < 1) return 'agora'
  if (min < 60) return `há ${min} min`
  const h = Math.round(min / 60)
  if (h < 24) return `há ${h} h`
  const dias = Math.round(h / 24)
  return `há ${dias} ${dias === 1 ? 'dia' : 'dias'}`
}

function msg(tipo, c) {
  const nome = c.dentista?.nome || ''
  if (tipo === 'liberar') return `Olá, ${nome}! ✅ Recebemos seu pagamento de ${moeda(c.valor)} do ${c.combo_nome}. ${c.qtd_creditos === 1 ? 'Seu crédito já está liberado' : `Seus ${c.qtd_creditos} créditos já estão liberados`} no app Oral Scan — é só agendar. Obrigada!`
  if (tipo === 'cancelar') return `Olá, ${nome}. Sua compra pendente do ${c.combo_nome} foi cancelada. Se ainda quiser o combo, é só gerar um novo pedido pelo app. Oral Scan`
  if (tipo === 'cobrar') return `Olá, ${nome}! Aqui é da Oral Scan. Vi seu pedido do ${c.combo_nome} (${moeda(c.valor)}) no app. Conseguiu fazer o pagamento? Se preferir, podemos combinar PIX ou cartão na maquininha.`
  return ''
}

function BotaoComprovante({ c, classe = 'btn' }) {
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

const ABAS = [['pendente', 'A confirmar'], ['pago', 'Confirmados'], ['outros', 'Cancelados']]

export default function Pedidos() {
  const avisar = useAviso()
  const [aba, setAba] = useState('pendente')
  const [acao, setAcao] = useState(null)
  const [comoPagou, setComoPagou] = useState({ forma: 'pix', parcelas: 1 })
  const [aviso, setAviso] = useState(null)
  const { dados: compras, carregando, recarregar } = useDados(() => api.compras())

  if (carregando || !compras) return <Carregando />

  const grupos = {
    pendente: compras.filter((c) => c.status === 'pendente'),
    pago: compras.filter((c) => c.status === 'pago').slice(0, 30),
    outros: compras.filter((c) => ['cancelado', 'estornado'].includes(c.status)).slice(0, 30),
  }
  const lista = grupos[aba]
  const totalPendente = grupos.pendente.reduce((s, c) => s + Number(c.valor), 0)

  async function executar() {
    const { tipo, c } = acao
    try {
      if (tipo === 'liberar') await api.liberarCompra(c.id, comoPagou.forma, Number(comoPagou.parcelas))
      if (tipo === 'cancelar') await api.cancelarCompra(c.id)
      const titulo = tipo === 'liberar' ? 'Pagamento confirmado e créditos liberados.' : 'Pedido cancelado.'
      avisar(titulo); setAcao(null); recarregar(); window.dispatchEvent(new Event('pedidos-mudaram'))
      setAviso({ numero: c.dentista?.whatsapp || c.dentista?.telefone, titulo, texto: msg(tipo, c) })
    } catch (er) { avisar(er.message, 'erro') }
  }

  return (
    <div className="pilha">
      <div className="cabecalho">
        <div>
          <h1>Pedidos</h1>
          <p>O que cada dentista comprou. Confira o pagamento e confirme para liberar os créditos.</p>
        </div>
      </div>

      {grupos.pendente.length > 0 && (
        <div className="alerta alerta-aviso">
          <strong>{plural(grupos.pendente.length, 'pedido aguardando', 'pedidos aguardando')} confirmação</strong> · {moeda(totalPendente)} a receber
        </div>
      )}

      <div className="pilulas">
        {ABAS.map(([v, r]) => (
          <button key={v} className={`pilula ${aba === v ? 'ativa' : ''}`} onClick={() => setAba(v)}>
            {r}{v === 'pendente' && grupos.pendente.length > 0 ? ` (${grupos.pendente.length})` : ''}
          </button>
        ))}
      </div>

      {lista.length === 0 ? (
        <div className="cartao">
          <Vazio titulo={aba === 'pendente' ? 'Nenhum pedido aguardando confirmação' : 'Nada por aqui ainda'}>
            {aba === 'pendente' && 'Quando um dentista comprar um combo, o pedido aparece aqui.'}
          </Vazio>
        </div>
      ) : (
        <div className="pedidos">
          {lista.map((c) => {
            const whats = c.dentista?.whatsapp || c.dentista?.telefone
            const cro = c.dentista?.cro ? `CRO ${c.dentista.cro}${c.dentista.cro_uf ? '/' + c.dentista.cro_uf : ''}` : ''
            return (
              <div className={`cartao pedido ${c.status === 'pendente' ? 'pedido-pendente' : ''}`} key={c.id}>
                <div className="pedido-topo">
                  <Selo cor={STATUS_COMPRA[c.status].cor}>{STATUS_COMPRA[c.status].rotulo}</Selo>
                  <span className="suave pequeno" title={dataHoraCurta(c.criado_em)}>{haQuanto(c.criado_em)} · {dataHoraCurta(c.criado_em)}</span>
                </div>

                <div className="pedido-quem">
                  <strong>{c.dentista?.nome || 'Dentista'}</strong>
                  <span className="suave pequeno">{[c.dentista?.clinica, cro].filter(Boolean).join(' · ')}</span>
                </div>

                <div className="pedido-item">
                  <div>
                    <div className="pedido-combo">{c.combo_nome}</div>
                    <div className="suave pequeno">{plural(c.qtd_creditos, 'crédito', 'créditos')}{c.status !== 'pendente' ? ` · ${formaPagamento(c)}` : ''}</div>
                  </div>
                  <div className="pedido-valor">{moeda(c.valor)}</div>
                </div>

                {c.comprovante_path ? (
                  <div className="pedido-comprovante">
                    <span><strong>Comprovante enviado</strong><span className="suave pequeno"> · {haQuanto(c.comprovante_em)}</span></span>
                    <BotaoComprovante c={c} classe="btn btn-pequeno" />
                  </div>
                ) : c.status === 'pendente' && <div className="suave pequeno">O dentista ainda não anexou comprovante.</div>}

                {c.status === 'pago' && c.pago_em && <div className="suave pequeno">Confirmado em {dataHoraCurta(c.pago_em)}</div>}

                <div className="pedido-acoes">
                  {c.status === 'pendente' && (
                    <button className="btn btn-primario" onClick={() => { setComoPagou({ forma: 'pix', parcelas: 1 }); setAcao({ tipo: 'liberar', c }) }}>✓ Confirmar pagamento</button>
                  )}
                  {whats && (
                    <a className="btn btn-whats" href={linkWhats(whats, c.status === 'pendente' ? msg('cobrar', c) : `Olá, ${c.dentista?.nome || ''}! `)} target="_blank" rel="noopener">WhatsApp</a>
                  )}
                  {c.status === 'pendente' && <button className="btn" onClick={() => setAcao({ tipo: 'cancelar', c })}>Cancelar</button>}
                </div>
              </div>
            )
          })}
        </div>
      )}

      <Modal titulo={acao?.tipo === 'cancelar' ? 'Cancelar pedido' : 'Confirmar pagamento'} aberto={!!acao} fechar={() => setAcao(null)}>
        {acao && (
          <div className="pilha">
            <p><strong>{acao.c.dentista?.nome}</strong><br />{acao.c.combo_nome} · {moeda(acao.c.valor)}</p>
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
              <button className="btn" onClick={() => setAcao(null)}>Voltar</button>
              <button className="btn btn-primario" onClick={executar}>{acao.tipo === 'liberar' ? 'Confirmar e liberar' : 'Cancelar pedido'}</button>
            </div>
          </div>
        )}
      </Modal>
      <ModalAvisoWhats aviso={aviso} fechar={() => setAviso(null)} />
    </div>
  )
}
