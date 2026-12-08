import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../../lib/api.js'
import { Campo, Carregando, Modal, Selo, useAviso, useDados, Vazio } from '../../components/ui.jsx'
import { DetalheAgendamento, ModalAvisoWhats, mensagensWhats } from '../../components/admin.jsx'
import { AcaoCompra, BotaoComprovante, haQuanto } from '../../components/compras.jsx'
import { EditarDentista } from './Dentistas.jsx'
import Agendar from '../dentista/Agendar.jsx'
import { hoje, dataCurta, dataHoraCurta, dataLonga, hm, moeda } from '../../lib/tempo.js'
import { STATUS_AG, STATUS_COMPRA, MODALIDADE, TIPO_COMBO, plural, resumoCreditos, linkWhats, mascaraFone, formaPagamento } from '../../lib/util.js'

// Ficha do dentista: tudo de um dentista numa tela só (como o prontuário de um paciente).

const iniciais = (nome = '') => nome.replace(/^(dra?\.?)\s+/i, '').split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase() || '?'
const DIA = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit' })
const MES = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', month: 'short' })

export default function DentistaFicha() {
  const { id } = useParams()
  const avisar = useAviso()
  const [aberto, setAberto] = useState(null)
  const [acao, setAcao] = useState(null)
  const [editando, setEditando] = useState(null)
  const [aviso, setAviso] = useState(null)
  const [verHistorico, setVerHistorico] = useState(false)
  const [ajuste, setAjuste] = useState(null)
  const [estorno, setEstorno] = useState(null)
  const { dados, carregando, recarregar } = useDados(async () => {
    const [perfis, creditos, ags, compras, config] = await Promise.all([api.dentistas(), api.creditos(), api.agendamentos(), api.compras(), api.config()])
    return {
      p: perfis.find((x) => x.id === id),
      creditos: creditos.filter((c) => c.dentista_id === id),
      ags: ags.filter((a) => a.dentista_id === id),
      compras: compras.filter((c) => c.dentista_id === id),
      config,
      outros: perfis.filter((x) => x.id !== id && x.papel !== 'admin'),
    }
  }, [id])

  if (carregando || !dados) return <Carregando />
  const { p, creditos, ags, compras, config, outros } = dados
  if (!p) return <div className="cartao"><Vazio titulo="Dentista não encontrado"><Link to="/admin/dentistas">Voltar para Dentistas</Link></Vazio></div>

  const r = resumoCreditos(creditos, hoje())
  const whats = p.whatsapp || p.telefone
  const agora = new Date()
  const proximos = ags.filter((a) => a.status === 'agendado').sort((a, b) => a.inicio.localeCompare(b.inicio))
  const historico = ags.filter((a) => a.status !== 'agendado').sort((a, b) => b.inicio.localeCompare(a.inicio))
  const pendentes = compras.filter((c) => c.status === 'pendente')
  const pagas = compras.filter((c) => c.status === 'pago')
  const investido = pagas.reduce((s, c) => s + Number(c.valor), 0)
  const realizados = ags.filter((a) => a.status === 'concluido').length
  const tipos = Object.entries(r.porTipo).filter(([, n]) => n > 0)
  const dentista = { nome: p.nome, whatsapp: p.whatsapp, telefone: p.telefone }

  async function concluir(a) {
    try {
      await api.mudarStatus(a.id, 'concluido')
      avisar('Atendimento concluído.'); recarregar()
      setAviso({ numero: whats, titulo: 'Atendimento concluído.', texto: mensagensWhats({ ...a, dentista }, config).concluido })
    } catch (er) { avisar(er.message, 'erro') }
  }

  return (
    <div className="pilha">
      <Link to="/admin/dentistas" className="pequeno">← Todos os dentistas</Link>

      <div className="cartao ficha-topo">
        <div className="ficha-avatar" aria-hidden>{iniciais(p.nome)}</div>
        <div className="ficha-quem">
          <h1>{p.nome || '(sem nome)'}</h1>
          <div className="suave">{[p.clinica, p.cro ? `CRO ${p.cro}/${p.cro_uf}` : '', p.cidade].filter(Boolean).join(' · ')}</div>
          <div className="pequeno suave">{[whats && mascaraFone(whats), p.email].filter(Boolean).join(' · ')}</div>
          <div className="linha" style={{ marginTop: 6 }}>
            <Selo cor={p.ativo ? 'verde' : 'cinza'}>{p.ativo ? 'Ativo' : 'Inativo'}</Selo>
            <span className="suave pequeno">cliente desde {dataCurta(p.criado_em)}</span>
          </div>
        </div>
        <div className="ficha-botoes">
          {whats && <a className="btn btn-whats" href={linkWhats(whats, `Olá, ${p.nome}! `)} target="_blank" rel="noopener">WhatsApp</a>}
          <Link className="btn btn-primario" to={`/admin/dentistas/${p.id}/agendar`}>+ Agendar para este dentista</Link>
          <button className="btn" onClick={() => setAjuste({ acao: 'adicionar' })}>Ajustar créditos</button>
          <button className="btn" onClick={() => setEditando({ ...p })}>Editar cadastro</button>
        </div>
      </div>

      <div className="ficha-numeros">
        <div className="ficha-saldo">
          <span>Créditos disponíveis</span>
          <strong>{r.disponiveis}</strong>
          {tipos.length > 0 && <div className="ficha-chips">{tipos.map(([t, n]) => <span key={t}>{n} {TIPO_COMBO[t]?.un[n === 1 ? 0 : 1] || t}</span>)}</div>}
          <div className="ficha-saldo-acoes">
            <button type="button" onClick={() => setAjuste({ acao: 'adicionar' })}>+ Dar</button>
            <button type="button" onClick={() => setAjuste({ acao: 'remover' })} disabled={!r.disponiveis}>− Tirar</button>
            <button type="button" onClick={() => setAjuste({ acao: 'transferir' })} disabled={!r.disponiveis}>⇄ Transferir</button>
          </div>
        </div>
        <div className="ficha-num"><span>Próximos</span><strong>{proximos.length}</strong><small>agendados</small></div>
        <div className="ficha-num"><span>Realizados</span><strong>{realizados}</strong><small>atendimentos</small></div>
        <div className="ficha-num"><span>Investido</span><strong>{moeda(investido)}</strong><small>{plural(pagas.length, 'compra paga', 'compras pagas')}</small></div>
      </div>

      {pendentes.map((c) => (
        <div className="cartao pedido pedido-pendente" key={c.id}>
          <div className="pedido-topo">
            <Selo cor="amarelo">Pagamento a confirmar</Selo>
            <span className="suave pequeno">{haQuanto(c.criado_em)} · {dataHoraCurta(c.criado_em)}</span>
          </div>
          <div className="pedido-item">
            <div><div className="pedido-combo">{c.combo_nome}</div><div className="suave pequeno">{plural(c.qtd_creditos, 'crédito', 'créditos')}</div></div>
            <div className="pedido-valor">{moeda(c.valor)}</div>
          </div>
          {c.comprovante_path
            ? <div className="pedido-comprovante"><span><strong>Comprovante enviado</strong><span className="suave pequeno"> · {haQuanto(c.comprovante_em)}</span></span><BotaoComprovante c={c} classe="btn btn-pequeno" /></div>
            : <div className="suave pequeno">Ainda sem comprovante anexado.</div>}
          <div className="pedido-acoes">
            <button className="btn btn-primario" onClick={() => setAcao({ tipo: 'liberar', c, dentista })}>✓ Confirmar pagamento</button>
            <button className="btn" onClick={() => setAcao({ tipo: 'cancelar', c, dentista })}>Cancelar</button>
          </div>
        </div>
      ))}

      <div className="cartao">
        <div className="cartao-titulo"><h2>Próximos atendimentos</h2></div>
        {proximos.length === 0 ? (
          <Vazio titulo="Nenhum atendimento agendado">{r.disponiveis > 0 ? `Tem ${plural(r.disponiveis, 'crédito disponível', 'créditos disponíveis')}. Use “+ Agendar para este dentista” para marcar por ele.` : 'Sem créditos disponíveis no momento.'}</Vazio>
        ) : (
          <div className="ficha-lista">
            {proximos.map((a) => {
              const passou = new Date(a.inicio) < agora
              return (
                <div className={`ficha-ag ${passou ? 'ficha-ag-passou' : ''}`} key={a.id}>
                  <button type="button" className="ficha-data" onClick={() => setAberto(a)} aria-label="Abrir detalhes">
                    <strong>{DIA.format(new Date(a.inicio))}</strong><span>{MES.format(new Date(a.inicio)).replace('.', '')}</span>
                  </button>
                  <button type="button" className="ficha-ag-info" onClick={() => setAberto(a)}>
                    <strong>{a.paciente_nome || 'Paciente'}</strong>
                    <span className="suave pequeno">{dataLonga(a.inicio)} · {hm(a.inicio)}</span>
                    <span className="suave pequeno">{a.servico_nome} · {MODALIDADE[a.modalidade] || a.modalidade}</span>
                    {passou && <span className="pequeno ficha-alerta">Já passou do horário — dê baixa</span>}
                  </button>
                  <div className="ficha-ag-acoes">
                    <button className="btn btn-primario btn-pequeno" onClick={() => concluir(a)}>✓ Concluído</button>
                    <button className="btn btn-pequeno" onClick={() => setAberto(a)}>Mais opções</button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <div className="cartao">
        <div className="cartao-titulo">
          <h2>Histórico de atendimentos</h2>
          {historico.length > 5 && <button className="btn-link" onClick={() => setVerHistorico(!verHistorico)}>{verHistorico ? 'Ver menos' : `Ver todos (${historico.length})`}</button>}
        </div>
        {historico.length === 0 ? <Vazio titulo="Nenhum atendimento ainda" /> : (
          <div className="ficha-hist">
            {(verHistorico ? historico : historico.slice(0, 5)).map((a) => (
              <button type="button" className="ficha-hist-linha" key={a.id} onClick={() => setAberto(a)}>
                <span>{dataCurta(a.inicio)}</span>
                <span><strong>{a.paciente_nome || 'Paciente'}</strong> <span className="suave pequeno">· {a.servico_nome}</span></span>
                <Selo cor={STATUS_AG[a.status]?.cor}>{STATUS_AG[a.status]?.rotulo || a.status}</Selo>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="cartao">
        <div className="cartao-titulo"><h2>Compras</h2></div>
        {compras.length === 0 ? <Vazio titulo="Nenhuma compra ainda" /> : (
          <div className="ficha-hist">
            {compras.map((c) => (
              <div className="ficha-hist-linha" key={c.id}>
                <span>{dataCurta(c.criado_em)}</span>
                <span><strong>{c.combo_nome}</strong> <span className="suave pequeno">· {moeda(c.valor)}{c.status === 'pago' ? ` · ${formaPagamento(c)}` : ''}</span></span>
                <span className="linha" style={{ gap: 6 }}>
                  <Selo cor={STATUS_COMPRA[c.status].cor}>{STATUS_COMPRA[c.status].rotulo}</Selo>
                  {c.status === 'pago' && c.qtd_creditos > 0 && <button type="button" className="btn-link pequeno" onClick={() => setEstorno(c)}>Estornar</button>}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <DetalheAgendamento ag={aberto && { ...aberto, dentista: aberto.dentista || { ...dentista, email: p.email, clinica: p.clinica } }} config={config} fechar={() => setAberto(null)} aoMudar={recarregar} />
      <AcaoCompra acao={acao} fechar={() => setAcao(null)} aoMudar={recarregar} />
      <EditarDentista editando={editando} setEditando={setEditando} aoSalvar={recarregar} />
      <ModalAvisoWhats aviso={aviso} fechar={() => setAviso(null)} />
      <AjusteCreditos ajuste={ajuste} fechar={() => setAjuste(null)} p={p} porTipo={r.porTipo} outros={outros} aoMudar={recarregar} />
      <Modal titulo="Estornar compra" aberto={!!estorno} fechar={() => setEstorno(null)}>
        {estorno && (
          <div className="pilha">
            <p><strong>{estorno.combo_nome}</strong> · {moeda(estorno.valor)} · {dataCurta(estorno.criado_em)}</p>
            <div className="alerta alerta-aviso">A compra fica como estornada (sai do faturamento) e os créditos dela que ainda não foram usados são retirados do dentista. Créditos já usados em atendimentos continuam como estão. A devolução do dinheiro é feita por fora (PIX/maquininha).</div>
            <div className="linha" style={{ justifyContent: 'flex-end' }}>
              <button className="btn" onClick={() => setEstorno(null)}>Voltar</button>
              <button className="btn btn-perigo" onClick={async () => {
                try { await api.estornarCompra(estorno.id); avisar('Compra estornada.'); setEstorno(null); recarregar() } catch (er) { avisar(er.message, 'erro') }
              }}>Estornar compra</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}

const TIPOS_CREDITO = ['scanner', 'scanner_relatorio', 'relatorio']
const TITULOS_AJUSTE = { adicionar: 'Dar créditos', remover: 'Tirar créditos', transferir: 'Transferir créditos' }

// Dar, tirar ou transferir créditos de um dentista (só a clínica).
function AjusteCreditos({ ajuste, fechar, p, porTipo, outros, aoMudar }) {
  const avisar = useAviso()
  const [f, setF] = useState({ acao: 'adicionar', tipo: 'scanner', qtd: 1, destino: '', motivo: '' })
  const [salvando, setSalvando] = useState(false)
  const [abertoPara, setAbertoPara] = useState(null)
  if (ajuste && abertoPara !== ajuste) {
    setAbertoPara(ajuste)
    const tipoComSaldo = TIPOS_CREDITO.find((t) => porTipo[t] > 0) || 'scanner'
    setF({ acao: ajuste.acao, tipo: ajuste.acao === 'adicionar' ? 'scanner' : tipoComSaldo, qtd: 1, destino: '', motivo: '' })
  }
  const saldo = porTipo[f.tipo] || 0
  const tira = f.acao !== 'adicionar'
  const qtd = Number(f.qtd) || 0
  const invalido = qtd < 1 || (tira && qtd > saldo) || (f.acao === 'transferir' && !f.destino)
  const un = (n) => TIPO_COMBO[f.tipo].un[n === 1 ? 0 : 1]
  const destino = outros.find((o) => o.id === f.destino)

  async function salvar() {
    setSalvando(true)
    try {
      await api.ajustarCreditos({ dentista_id: p.id, acao: f.acao, tipo: f.tipo, qtd, destino: f.destino || null, motivo: f.motivo })
      avisar(f.acao === 'adicionar' ? `${plural(qtd, 'crédito adicionado', 'créditos adicionados')}.` : f.acao === 'remover' ? `${plural(qtd, 'crédito retirado', 'créditos retirados')}.` : `${plural(qtd, 'crédito transferido', 'créditos transferidos')} para ${destino?.nome}.`)
      fechar(); aoMudar?.()
    } catch (er) { avisar(er.message, 'erro') } finally { setSalvando(false) }
  }

  return (
    <Modal titulo={TITULOS_AJUSTE[f.acao]} aberto={!!ajuste} fechar={fechar}>
      {ajuste && (
        <div className="pilha">
          <div className="pilulas">
            {Object.entries(TITULOS_AJUSTE).map(([v, rot]) => (
              <button key={v} type="button" className={`pilula ${f.acao === v ? 'ativa' : ''}`} onClick={() => setF({ ...f, acao: v })}>{rot.split(' ')[0]}</button>
            ))}
          </div>
          <div className="form">
            <Campo rotulo="Tipo de crédito">
              <select value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value })}>
                {TIPOS_CREDITO.map((t) => <option key={t} value={t}>{TIPO_COMBO[t].rotulo}{tira ? ` (tem ${porTipo[t] || 0})` : ''}</option>)}
              </select>
            </Campo>
            <Campo rotulo="Quantidade" dica={tira ? `Disponíveis deste tipo: ${saldo}` : undefined}>
              <input type="number" min="1" max={tira ? saldo : 100} value={f.qtd} onChange={(e) => setF({ ...f, qtd: e.target.value })} />
            </Campo>
            {f.acao === 'transferir' && (
              <Campo rotulo="Passar para" largo>
                <select value={f.destino} onChange={(e) => setF({ ...f, destino: e.target.value })}>
                  <option value="">Escolha o dentista…</option>
                  {outros.map((o) => <option key={o.id} value={o.id}>{o.nome}{o.clinica ? ` · ${o.clinica}` : ''}</option>)}
                </select>
              </Campo>
            )}
            <Campo rotulo="Motivo (opcional)" largo dica="Fica registrado no histórico do crédito.">
              <input value={f.motivo} onChange={(e) => setF({ ...f, motivo: e.target.value })} placeholder={f.acao === 'adicionar' ? 'Ex.: cortesia, reposição de falta' : f.acao === 'remover' ? 'Ex.: lançado por engano' : 'Ex.: mesmo consultório'} />
            </Campo>
          </div>
          {qtd > 0 && !invalido && (
            <div className="alerta alerta-aviso">
              {f.acao === 'adicionar' && <>{p.nome} vai ganhar <strong>{qtd} {un(qtd)}</strong> sem cobrança (não entra no faturamento).</>}
              {f.acao === 'remover' && <>Vai tirar <strong>{qtd} {un(qtd)}</strong> de {p.nome}. Saldo deste tipo: {saldo} → {saldo - qtd}.</>}
              {f.acao === 'transferir' && <><strong>{qtd} {un(qtd)}</strong> sai de {p.nome} e vai para <strong>{destino?.nome}</strong>.</>}
            </div>
          )}
          {tira && qtd > saldo && <div className="alerta alerta-erro">Só há {saldo} disponível(is) deste tipo.</div>}
          <div className="linha" style={{ justifyContent: 'flex-end' }}>
            <button className="btn" onClick={fechar}>Voltar</button>
            <button className={`btn ${f.acao === 'remover' ? 'btn-perigo' : 'btn-primario'}`} disabled={invalido || salvando} onClick={salvar}>{salvando ? 'Salvando…' : TITULOS_AJUSTE[f.acao]}</button>
          </div>
        </div>
      )}
    </Modal>
  )
}

// A clínica agenda no lugar do dentista (rota /admin/dentistas/:id/agendar)
export function AgendarPeloDentista() {
  const { id } = useParams()
  const { dados: p, carregando } = useDados(async () => (await api.dentistas()).find((x) => x.id === id), [id])
  if (carregando) return <Carregando />
  if (!p) return <div className="cartao"><Vazio titulo="Dentista não encontrado"><Link to="/admin/dentistas">Voltar para Dentistas</Link></Vazio></div>
  return <Agendar key={p.id} paraDentista={p} />
}
