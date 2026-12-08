import { useState } from 'react'
import { api } from '../../lib/api.js'
import { Carregando, Selo, useDados, Vazio } from '../../components/ui.jsx'
import { dataHoraCurta, moeda } from '../../lib/tempo.js'
import { STATUS_COMPRA, plural, formaPagamento, linkWhats } from '../../lib/util.js'
import { AcaoCompra, BotaoComprovante, haQuanto, msgCompra as msg } from '../../components/compras.jsx'

// Tela direta para a Dra. ver o que cada dentista comprou e confirmar o pagamento.

const ABAS = [['pendente', 'A confirmar'], ['pago', 'Confirmados'], ['outros', 'Cancelados']]

export default function Pedidos() {
  const [aba, setAba] = useState('pendente')
  const [acao, setAcao] = useState(null)
  const { dados: compras, carregando, recarregar } = useDados(() => api.compras())

  if (carregando || !compras) return <Carregando />

  const grupos = {
    pendente: compras.filter((c) => c.status === 'pendente'),
    pago: compras.filter((c) => c.status === 'pago').slice(0, 30),
    outros: compras.filter((c) => ['cancelado', 'estornado'].includes(c.status)).slice(0, 30),
  }
  const lista = grupos[aba]
  const totalPendente = grupos.pendente.reduce((s, c) => s + Number(c.valor), 0)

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
                    <button className="btn btn-primario" onClick={() => setAcao({ tipo: 'liberar', c })}>✓ Confirmar pagamento</button>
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

      <AcaoCompra acao={acao} fechar={() => setAcao(null)} aoMudar={recarregar} />
    </div>
  )
}
