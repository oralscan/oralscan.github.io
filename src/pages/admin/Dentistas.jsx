import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../lib/api.js'
import { Campo, Carregando, Modal, Selo, useAviso, useDados, Vazio } from '../../components/ui.jsx'
import { CamposPerfil, PERFIL_VAZIO } from '../Acesso.jsx'
import { hoje, dataHoraCurta } from '../../lib/tempo.js'
import { resumoCreditos, linkWhats } from '../../lib/util.js'

export default function Dentistas() {
  const avisar = useAviso()
  const [busca, setBusca] = useState('')
  const [filtro, setFiltro] = useState('todos')
  const [novo, setNovo] = useState(null)
  const [senha, setSenha] = useState('')
  const { dados, carregando, recarregar } = useDados(async () => {
    const [perfis, creditos, ags, compras] = await Promise.all([api.dentistas(), api.creditos(), api.agendamentos(), api.compras()])
    return { perfis, creditos, ags, compras }
  })
  const lista = useMemo(() => {
    if (!dados) return []
    const b = busca.trim().toLowerCase()
    return dados.perfis.filter((p) => !b || [p.nome, p.clinica, p.cro, p.email, p.cidade].some((x) => (x || '').toLowerCase().includes(b)))
  }, [dados, busca])

  async function criar(e) {
    e.preventDefault()
    try {
      const r = await api.criarDentista({ ...novo, email: novo.email.trim().toLowerCase() }, senha)
      avisar(r.precisaConfirmar ? 'Cadastro criado. O dentista precisa confirmar o e-mail antes de entrar.' : 'Cadastro criado.')
      setNovo(null); setSenha(''); recarregar()
    } catch (er) { avisar(er.message, 'erro') }
  }
  const gerarSenha = () => setSenha(Math.random().toString(36).slice(2, 6) + Math.floor(1000 + Math.random() * 8999))

  return (
    <div className="pilha">
      <div className="cabecalho">
        <div><h1>Dentistas</h1><p>Toque em um dentista para ver a ficha completa: créditos, atendimentos e compras.</p></div>
        <button className="btn btn-primario" onClick={() => { setNovo({ ...PERFIL_VAZIO }); gerarSenha() }}>+ Cadastrar dentista</button>
      </div>
      <div className="filtros"><Campo rotulo="Buscar"><input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome, clínica, CRO, cidade" /></Campo></div>
      <div className="pilulas">
        {[['todos', 'Todos'], ['agenda', 'Com atendimento marcado'], ['saldo', 'Com créditos'], ['pendente', 'Pagamento a confirmar']].map(([v, rot]) => (
          <button key={v} className={`pilula ${filtro === v ? 'ativa' : ''}`} onClick={() => setFiltro(v)}>{rot}</button>
        ))}
      </div>
      {carregando || !dados ? <Carregando /> : (() => {
        const agora = new Date().toISOString()
        const cartoes = lista.filter((p) => p.papel !== 'admin').map((p) => {
          const r = resumoCreditos(dados.creditos.filter((c) => c.dentista_id === p.id), hoje())
          const prox = dados.ags.filter((a) => a.dentista_id === p.id && a.status === 'agendado').sort((a, b) => a.inicio.localeCompare(b.inicio))
          const atrasados = prox.filter((a) => a.inicio < agora).length
          const pend = dados.compras.filter((c) => c.dentista_id === p.id && c.status === 'pendente').length
          return { p, r, prox, atrasados, pend }
        }).filter(({ r, prox, pend }) => filtro === 'todos' || (filtro === 'agenda' && prox.length) || (filtro === 'saldo' && r.disponiveis) || (filtro === 'pendente' && pend))
        if (cartoes.length === 0) return <div className="cartao"><Vazio titulo="Nenhum dentista aqui" /></div>
        return (
          <div className="dentistas">
            {cartoes.map(({ p, r, prox, atrasados, pend }) => (
              <Link to={`/admin/dentistas/${p.id}`} className="cartao dentista-cartao" key={p.id}>
                <div className="dentista-topo">
                  <div>
                    <strong>{p.nome || '(sem nome)'}</strong>
                    <div className="suave pequeno">{[p.clinica, p.cidade].filter(Boolean).join(' · ') || p.email}</div>
                  </div>
                  <div className="dentista-saldo"><strong>{r.disponiveis}</strong><span>{r.disponiveis === 1 ? 'crédito' : 'créditos'}</span></div>
                </div>
                <div className="dentista-linhas pequeno">
                  {prox[0] ? <span>📅 Próximo: <strong>{dataHoraCurta(prox[0].inicio)}</strong>{prox.length > 1 ? ` (+${prox.length - 1})` : ''}</span> : <span className="suave">Sem atendimento marcado</span>}
                  {atrasados > 0 && <span className="dentista-alerta">⚠ {plural2(atrasados, 'atendimento para dar baixa', 'atendimentos para dar baixa')}</span>}
                  {pend > 0 && <span className="dentista-alerta">💳 {plural2(pend, 'pagamento a confirmar', 'pagamentos a confirmar')}</span>}
                  {!p.ativo && <span className="suave">Cadastro inativo</span>}
                </div>
                <span className="dentista-abrir">Abrir ficha →</span>
              </Link>
            ))}
          </div>
        )
      })()}

      <Modal titulo="Cadastrar dentista" aberto={!!novo} fechar={() => setNovo(null)} largura={720}>
        {novo && (
          <form className="pilha" onSubmit={criar}>
            <CamposPerfil p={novo} set={setNovo} />
            <div className="form">
              <Campo rotulo="Senha inicial *" dica="Envie ao dentista; ele pode trocar no perfil.">
                <div className="linha" style={{ flexWrap: 'nowrap' }}>
                  <input required minLength={6} value={senha} onChange={(e) => setSenha(e.target.value)} />
                  <button type="button" className="btn btn-pequeno" onClick={gerarSenha}>Gerar</button>
                </div>
              </Campo>
            </div>
            {novo.whatsapp && novo.email && senha && (
              <a className="btn btn-whats btn-pequeno" style={{ alignSelf: 'flex-start' }} target="_blank" rel="noopener"
                href={linkWhats(novo.whatsapp, `Olá, ${novo.nome}! Seu acesso ao app Oral Scan foi criado.\nLink: ${location.origin + location.pathname}\nE-mail: ${novo.email}\nSenha: ${senha}\n(Troque a senha em Perfil.)`)}>
                Enviar acesso pelo WhatsApp
              </a>
            )}
            <div className="linha" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="btn" onClick={() => setNovo(null)}>Cancelar</button>
              <button className="btn btn-primario">Criar cadastro</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  )
}

const plural2 = (n, um, varios) => `${n} ${n === 1 ? um : varios}`

export function EditarDentista({ editando, setEditando, aoSalvar }) {
  const avisar = useAviso()
  async function salvar(e) {
    e.preventDefault()
    try { await api.salvarDentista(editando); avisar('Cadastro atualizado.'); setEditando(null); aoSalvar?.() } catch (er) { avisar(er.message, 'erro') }
  }
  return (
    <Modal titulo="Editar cadastro" aberto={!!editando} fechar={() => setEditando(null)} largura={720}>
      {editando && (
        <form className="pilha" onSubmit={salvar}>
          <div className="suave pequeno">E-mail de acesso: {editando.email}</div>
          <CamposPerfil p={editando} set={setEditando} comEmail={false} />
          <div className="form">
            <Campo rotulo="Situação">
              <select value={editando.ativo ? '1' : '0'} onChange={(e) => setEditando({ ...editando, ativo: e.target.value === '1' })}>
                <option value="1">Ativo – pode agendar</option><option value="0">Inativo – acesso bloqueado</option>
              </select>
            </Campo>
            <Campo rotulo="Perfil de acesso">
              <select value={editando.papel} onChange={(e) => setEditando({ ...editando, papel: e.target.value })}>
                <option value="dentista">Dentista</option><option value="admin">Administrador(a)</option>
              </select>
            </Campo>
          </div>
          <div className="linha" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn" onClick={() => setEditando(null)}>Cancelar</button>
            <button className="btn btn-primario">Salvar</button>
          </div>
        </form>
      )}
    </Modal>
  )
}
