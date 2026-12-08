import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../../lib/api.js'
import { useSessao } from '../../App.jsx'
import { Campo, Carregando, Modal, useAviso, useDados, Vazio } from '../../components/ui.jsx'
import TutorialVideo from '../../components/Tutorial.jsx'
import { horariosLivres } from '../../lib/agenda.js'
import { hoje, somaDias, dataHora, diaSemana, DIAS_CURTOS, hm, dataLonga, addMin } from '../../lib/tempo.js'
import { resumoCreditos, MODALIDADE, linkWhats, plural, precoAtual } from '../../lib/util.js'
import { moeda } from '../../lib/tempo.js'

const DIAS_A_FRENTE = 45

// paraDentista: a clínica agendando no lugar de um dentista (usa os créditos dele)
export default function Agendar({ paraDentista = null }) {
  const sessao = useSessao()
  const perfil = paraDentista || sessao.perfil
  const admin = !!paraDentista
  const voltar = admin ? `/admin/dentistas/${paraDentista.id}` : '/'
  const avisar = useAviso()
  const nav = useNavigate()
  const { dados, carregando } = useDados(async () => {
    const [config, servicos, regioes, creds, combos] = await Promise.all([api.config(), api.servicos(), api.regioes(), admin ? api.creditos().then((cs) => cs.filter((c) => c.dentista_id === paraDentista.id)) : api.meusCreditos(), api.combos()])
    return { config, servicos: servicos.filter((s) => s.ativo), regioes: regioes.filter((r) => r.ativo), creds, adicionais: combos.filter((c) => c.ativo && c.tipo === 'adicional') }
  })
  const [passo, setPasso] = useState(1)
  const [f, setF] = useState({
    servico_id: '', modalidade: '', regiao_id: '', endereco: '', dia: '', inicio: null,
    paciente_nome: '', paciente_telefone: '', dentes_regiao: '', observacoes: '',
    com_relatorio: null, adicionais: {},
  })
  const [ocupacao, setOcupacao] = useState(null)
  const [enviando, setEnviando] = useState(false)
  const [feito, setFeito] = useState(null)

  useEffect(() => {
    if (perfil && !f.endereco) {
      setF((x) => ({ ...x, endereco: [perfil.endereco, perfil.bairro, perfil.cidade].filter(Boolean).join(' – ') }))
    }
  }, [perfil]) // eslint-disable-line react-hooks/exhaustive-deps

  const carregarOcupacao = () => {
    const de = dataHora(hoje(), '00:00')
    const ate = dataHora(somaDias(hoje(), DIAS_A_FRENTE + 1), '00:00')
    return api.ocupacao(addMin(de, -180), addMin(ate, 180)).then(setOcupacao)
  }
  useEffect(() => { if (passo === 3) carregarOcupacao() }, [passo]) // eslint-disable-line react-hooks/exhaustive-deps

  const servico = dados?.servicos.find((s) => s.id === f.servico_id)
  const regiao = dados?.regioes.find((r) => r.id === f.regiao_id)

  const dias = useMemo(() => {
    if (!dados || !servico || !ocupacao) return []
    const lista = []
    for (let i = 0; i <= DIAS_A_FRENTE; i++) {
      const dia = somaDias(hoje(), i)
      const livres = horariosLivres({ dia, servico, modalidade: f.modalidade, regiao, config: dados.config, ocupacao, ignorarAntecedencia: admin })
      lista.push({ dia, livres })
    }
    return lista
  }, [dados, servico, regiao, f.modalidade, ocupacao, admin])

  if (carregando || !dados) return <Carregando />

  const hj = hoje()
  const creditosValidos = dados.creds.filter((c) => c.status === 'disponivel' && c.validade >= hj)
  const r = resumoCreditos(dados.creds, hj)
  const qSimples = r.porTipo.scanner || 0
  const qRelat = r.porTipo.scanner_relatorio || 0
  const qScan = qSimples + qRelat
  // com ou sem relatório: se só tem um tipo de crédito, já fica escolhido
  const comRelatorio = f.com_relatorio ?? (qSimples === 0 && qRelat > 0)
  const tipoUso = comRelatorio ? 'scanner_relatorio' : 'scanner'
  const qUso = comRelatorio ? qRelat : qSimples
  const temCredito = (mod) => creditosValidos.some((c) => (c.tipo || 'scanner') === tipoUso && (c.modalidade === 'ambos' || c.modalidade === mod))
  const adSel = dados.adicionais.filter((a) => f.adicionais[a.id] > 0).map((a) => ({ ...a, qtd: f.adicionais[a.id], unit: precoAtual(a, hj) }))
  const totalAd = adSel.reduce((t, a) => t + a.unit * a.qtd, 0)
  const marcarAd = (id, qtd) => setF({ ...f, adicionais: { ...f.adicionais, [id]: Math.max(0, Math.min(32, qtd)) } })

  if (feito) return <Sucesso ag={feito} config={dados.config} perfil={perfil} admin={admin} />

  const tutorial = { antecedencia: dados.config.antecedencia_horas, cancelamento: dados.config.cancelamento_horas }

  if (qScan === 0 && admin) {
    return (
      <div className="cartao">
        <Vazio titulo={`${perfil.nome} não tem créditos de escaneamento`}>
          <p>Para agendar, dê créditos na ficha (botão “Ajustar créditos”) ou confirme um pedido pendente.</p>
          <Link className="btn btn-primario" to={voltar}>Voltar para a ficha</Link>
        </Vazio>
      </div>
    )
  }

  if (qScan === 0) {
    return (
      <ComTutorial {...tutorial}>
      <div className="cartao">
        <Vazio titulo="Você ainda não tem créditos disponíveis">
          <p>Para agendar, adquira um combo de escaneamentos. O crédito é liberado assim que o PIX é confirmado.</p>
          {r.porTipo.relatorio > 0 && <p className="pequeno">Seus créditos de relatório são usados em <Link to="/agendamentos">Meus agendamentos</Link>, sobre um escaneamento já marcado.</p>}
          <Link className="btn btn-primario" to="/combos">Ver combos</Link>
        </Vazio>
      </div>
      </ComTutorial>
    )
  }

  const diaSel = dias.find((d) => d.dia === f.dia)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  async function confirmar() {
    setEnviando(true)
    try {
      const ag = await api.agendar({ ...f, dentista_id: admin ? paraDentista.id : undefined, inicio: f.inicio, com_relatorio: comRelatorio, adicionais: adSel.map((a) => ({ id: a.id, qtd: a.qtd })) })
      setFeito(ag)
      avisar('Agendamento confirmado!')
    } catch (e) {
      avisar(e.message, 'erro')
      if (/reservado|bloqueado|antecedência/.test(e.message)) { setF({ ...f, inicio: null }); setPasso(3); carregarOcupacao() }
    } finally { setEnviando(false) }
  }

  return (
    <ComTutorial {...tutorial} passoAtual={passo} oculto={admin}>
    <div className="pilha">
      {admin && <Link to={voltar} className="pequeno">← Ficha de {perfil.nome}</Link>}
      <div className="linha-entre">
        <h1 style={{ margin: 0 }}>{admin ? `Agendar para ${perfil.nome}` : 'Agendar escaneamento'}</h1>
        <span className="suave pequeno">{plural(qScan, 'crédito disponível', 'créditos disponíveis')}</span>
      </div>
      <div className="passos">{[1, 2, 3, 4, 5].map((n) => <div key={n} className={`passo ${n <= passo ? 'feito' : ''}`} />)}</div>

      {passo === 1 && (
        <div className="cartao">
          {qSimples > 0 && qRelat > 0 && (
            <div className="pilha" style={{ gap: 8, marginBottom: 18 }}>
              <h2 style={{ margin: 0 }}>Qual crédito usar?</h2>
              <div className="opcoes">
                <button className={`opcao ${!comRelatorio ? 'marcada' : ''}`} onClick={() => setF({ ...f, com_relatorio: false, modalidade: '', dia: '', inicio: null })}>
                  <strong>Só escaneamento</strong><span>{plural(qSimples, 'crédito', 'créditos')}</span>
                </button>
                <button className={`opcao ${comRelatorio ? 'marcada' : ''}`} onClick={() => setF({ ...f, com_relatorio: true, modalidade: '', dia: '', inicio: null })}>
                  <strong>Escaneamento + relatório</strong><span>{plural(qRelat, 'crédito', 'créditos')}</span>
                </button>
              </div>
            </div>
          )}
          <h2>1. Tipo de escaneamento</h2>
          <div className="opcoes">
            {dados.servicos.map((s) => (
              <button key={s.id} className={`opcao ${f.servico_id === s.id ? 'marcada' : ''}`}
                onClick={() => { setF({ ...f, servico_id: s.id, dia: '', inicio: null }); setPasso(2) }}>
                <strong>{s.nome}</strong>
                <span>{s.descricao}</span>
                <span>⏱ {s.duracao_min} min</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {passo === 2 && (
        <div className="cartao">
          <h2>2. Local do atendimento</h2>
          <div className="opcoes">
            <button className={`opcao ${f.modalidade === 'sede' ? 'marcada' : ''}`} disabled={!temCredito('sede')}
              onClick={() => setF({ ...f, modalidade: 'sede', dia: '', inicio: null })}>
              <strong>Na sede</strong>
              <span>Você leva o paciente até o scanner.</span>
              {dados.config.endereco_sede && <span>📍 {dados.config.endereco_sede}</span>}
              {!temCredito('sede') && <span>Seus créditos não valem para esta modalidade.</span>}
            </button>
            <button className={`opcao ${f.modalidade === 'externo' ? 'marcada' : ''}`} disabled={!temCredito('externo') || dados.regioes.length === 0}
              onClick={() => setF({ ...f, modalidade: 'externo', dia: '', inicio: null })}>
              <strong>Na minha clínica</strong>
              <span>A profissional vai até você com o scanner.</span>
              {!temCredito('externo') && <span>Seus créditos não valem para atendimento externo.</span>}
              {dados.regioes.length === 0 && <span>Atendimento externo indisponível no momento.</span>}
            </button>
          </div>
          {f.modalidade === 'externo' && (
            <div className="form mt">
              <Campo rotulo="Região do atendimento *" dica="Só aparecem as regiões atendidas.">
                <select value={f.regiao_id} onChange={(e) => setF({ ...f, regiao_id: e.target.value, dia: '', inicio: null })}>
                  <option value="">Selecione…</option>
                  {dados.regioes.map((rg) => <option key={rg.id} value={rg.id}>{rg.nome}</option>)}
                </select>
              </Campo>
              <Campo rotulo="Endereço onde será feito o escaneamento *" largo>
                <input value={f.endereco} onChange={set('endereco')} placeholder="Rua, número, sala, bairro" />
              </Campo>
            </div>
          )}
          <div className="linha-entre mt">
            <button className="btn" onClick={() => setPasso(1)}>Voltar</button>
            <button className="btn btn-primario" disabled={!f.modalidade || (f.modalidade === 'externo' && (!f.regiao_id || !f.endereco.trim()))}
              onClick={() => setPasso(3)}>Continuar</button>
          </div>
        </div>
      )}

      {passo === 3 && (
        <div className="cartao">
          <h2>3. Dia e horário</h2>
          <p className="suave pequeno">Mostramos só horários realmente livres, com no mínimo {dados.config.antecedencia_horas} h de antecedência{f.modalidade === 'externo' ? ' e já considerando o deslocamento' : ''}.</p>
          {!ocupacao ? <Carregando texto="Buscando horários…" /> : (
            <>
              <div className="dias">
                {dias.map(({ dia, livres }) => {
                  const d = new Date(`${dia}T12:00:00-03:00`)
                  return (
                    <button key={dia} className={`dia ${f.dia === dia ? 'marcado' : ''}`} disabled={livres.length === 0}
                      onClick={() => setF({ ...f, dia, inicio: null })}>
                      <small>{DIAS_CURTOS[diaSemana(dia)]}</small>
                      <b>{dia.slice(8)}</b>
                      <small>{d.toLocaleDateString('pt-BR', { month: 'short', timeZone: 'America/Sao_Paulo' }).replace('.', '')}</small>
                      {livres.length > 0 && <em>{livres.length} livres</em>}
                    </button>
                  )
                })}
              </div>
              {dias.every((d) => d.livres.length === 0) && <Vazio titulo="Sem horários livres nos próximos dias">Fale com a clínica pelo WhatsApp.</Vazio>}
              {diaSel && (
                <>
                  <h3 className="mt">{dataLonga(dataHora(diaSel.dia, '12:00'))}</h3>
                  <div className="horas">
                    {diaSel.livres.map((h) => (
                      <button key={h.inicio.toISOString()} className={`hora ${f.inicio?.getTime() === h.inicio.getTime() ? 'marcada' : ''}`}
                        onClick={() => setF({ ...f, inicio: h.inicio })}>{hm(h.inicio)}</button>
                    ))}
                  </div>
                </>
              )}
            </>
          )}
          <div className="linha-entre mt">
            <button className="btn" onClick={() => setPasso(2)}>Voltar</button>
            <button className="btn btn-primario" disabled={!f.inicio} onClick={() => setPasso(4)}>Continuar</button>
          </div>
        </div>
      )}

      {passo === 4 && (
        <div className="cartao">
          <h2>4. Dados do paciente</h2>
          <div className="form">
            <Campo rotulo="Nome do paciente *" largo><input value={f.paciente_nome} onChange={set('paciente_nome')} autoFocus /></Campo>
            <Campo rotulo="Telefone do paciente" dica="Opcional"><input type="tel" value={f.paciente_telefone} onChange={set('paciente_telefone')} /></Campo>
            <Campo rotulo="Região ou dentes envolvidos"><input value={f.dentes_regiao} onChange={set('dentes_regiao')} placeholder="Ex.: 36, 37 · arcada superior" /></Campo>
            <Campo rotulo="Observações sobre o escaneamento" largo>
              <textarea value={f.observacoes} onChange={set('observacoes')} placeholder="Informações adicionais sobre o caso" />
            </Campo>
          </div>
          {dados.adicionais.length > 0 && (
            <div className="adicionais mt">
              <h3 style={{ margin: 0 }}>Quer algum produto impresso deste escaneamento?</h3>
              <p className="suave pequeno" style={{ margin: '2px 0 10px' }}>Opcional. É cobrado à parte, por PIX, depois de confirmar o agendamento.</p>
              {dados.adicionais.map((a) => {
                const q = f.adicionais[a.id] || 0
                return (
                  <div key={a.id} className={`adicional ${q ? 'on' : ''}`}>
                    <label className="check"><input type="checkbox" checked={q > 0} onChange={(e) => marcarAd(a.id, e.target.checked ? 1 : 0)} /><span><b>{a.nome}</b>{a.descricao ? <small>{a.descricao}</small> : null}</span></label>
                    <div className="adicional-preco">
                      {q > 0 && (
                        <span className="qtd" aria-label="Quantidade">
                          <button type="button" onClick={() => marcarAd(a.id, q - 1)} aria-label="Menos">−</button><b>{q}</b><button type="button" onClick={() => marcarAd(a.id, q + 1)} aria-label="Mais">+</button>
                        </span>
                      )}
                      <b>{moeda(precoAtual(a, hj) * Math.max(q, 1))}</b>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
          <div className="linha-entre mt">
            <button className="btn" onClick={() => setPasso(3)}>Voltar</button>
            <button className="btn btn-primario" disabled={!f.paciente_nome.trim()} onClick={() => setPasso(5)}>Revisar</button>
          </div>
        </div>
      )}

      {passo === 5 && (
        <div className="cartao">
          <h2>5. Confirme o agendamento</h2>
          <dl className="resumo">
            <dt>Escaneamento</dt><dd>{servico?.nome} ({servico?.duracao_min} min)</dd>
            <dt>Data</dt><dd>{dataLonga(f.inicio)}</dd>
            <dt>Horário</dt><dd>{hm(f.inicio)}</dd>
            <dt>Local</dt><dd>{f.modalidade === 'externo' ? `${f.endereco} (${regiao?.nome})` : `Sede${dados.config.endereco_sede ? ' – ' + dados.config.endereco_sede : ''}`}</dd>
            <dt>Paciente</dt><dd>{f.paciente_nome}</dd>
            {f.dentes_regiao && <><dt>Região/dentes</dt><dd>{f.dentes_regiao}</dd></>}
            {f.observacoes && <><dt>Observações</dt><dd>{f.observacoes}</dd></>}
            <dt>Relatório</dt><dd>{comRelatorio ? 'Incluso' : 'Não'}</dd>
            <dt>Crédito</dt><dd>1 crédito de {comRelatorio ? 'escaneamento + relatório' : 'escaneamento'} ({qUso} → {qUso - 1})</dd>
            {adSel.length > 0 && <><dt>Produtos impressos</dt><dd>{adSel.map((a) => `${a.qtd > 1 ? a.qtd + 'x ' : ''}${a.nome}`).join(', ')}<div className="suave pequeno">{moeda(totalAd)} · pago à parte por PIX</div></dd></>}
          </dl>
          <p className="suave pequeno mt">Cancelamentos com mais de {dados.config.cancelamento_horas} h de antecedência devolvem o crédito.</p>
          <div className="linha-entre mt">
            <button className="btn" onClick={() => setPasso(4)}>Voltar</button>
            <button className="btn btn-primario" disabled={enviando} onClick={confirmar}>{enviando ? 'Confirmando…' : 'Confirmar agendamento'}</button>
          </div>
        </div>
      )}
      <button className="btn-link" onClick={() => nav(voltar)}>Cancelar</button>
    </div>
    </ComTutorial>
  )
}

// vídeo tutorial à esquerda (computador) ou em janela (celular)
function ComTutorial({ children, passoAtual, antecedencia, cancelamento, oculto }) {
  const [aberto, setAberto] = useState(false)
  const [ampliado, setAmpliado] = useState(null) // segundo do vídeo ao ampliar
  if (oculto) return children
  const larga = typeof window !== 'undefined' && window.matchMedia('(min-width: 980px)').matches
  return (
    <div className="agendar-grade">
      <aside className="agendar-video" aria-label="Tutorial em vídeo">
        {larga && <TutorialVideo antecedencia={antecedencia} cancelamento={cancelamento} passoAtual={passoAtual} onAmpliar={setAmpliado} />}
      </aside>
      <div className="pilha">
        <button type="button" className="agendar-video-btn" onClick={() => setAberto(true)}>
          <span className="ic"><svg viewBox="0 0 24 24" width="20" height="20"><path d="M8 5v14l11-7z" fill="currentColor" /></svg></span>
          <span><b>Ver tutorial em vídeo</b><small>Como comprar créditos, agendar e acompanhar · cerca de 1 minuto</small></span>
        </button>
        {children}
      </div>
      <Modal titulo="Como usar o Oral Scan" aberto={aberto} fechar={() => setAberto(false)} largura={440}>
        {aberto && <TutorialVideo antecedencia={antecedencia} cancelamento={cancelamento} passoAtual={passoAtual} compacto />}
      </Modal>
      <Modal titulo="Como usar o Oral Scan" aberto={ampliado !== null} fechar={() => setAmpliado(null)} largura={1040}>
        {ampliado !== null && <TutorialVideo antecedencia={antecedencia} cancelamento={cancelamento} passoAtual={passoAtual} grande inicioEm={ampliado} />}
      </Modal>
    </div>
  )
}

function Sucesso({ ag, config, perfil, admin }) {
  if (admin) {
    const whats = perfil.whatsapp || perfil.telefone
    const msg = `Olá, ${perfil.nome}! Agendamos seu escaneamento intraoral no Oral Scan:

📅 ${dataLonga(ag.inicio)} às ${hm(ag.inicio)}
🦷 ${ag.servico_nome}${ag.com_relatorio ? ' + relatório' : ''}
👤 Paciente: ${ag.paciente_nome}
📍 ${ag.modalidade === 'externo' ? 'Na sua clínica: ' + ag.endereco : 'Na sede' + (config.endereco_sede ? ': ' + config.endereco_sede : '')}

Já aparece em "Meus agendamentos" no app.`
    return (
      <div className="cartao centro pilha" style={{ alignItems: 'center' }}>
        <div style={{ fontSize: 48 }}>✅</div>
        <h1>Agendado para {perfil.nome}</h1>
        <p className="suave">{dataLonga(ag.inicio)} às <strong>{hm(ag.inicio)}</strong> · {ag.servico_nome}<br />Paciente: {ag.paciente_nome}<br />1 crédito do dentista foi usado.</p>
        {whats && <a className="btn btn-whats" href={linkWhats(whats, msg)} target="_blank" rel="noopener">Avisar o dentista no WhatsApp</a>}
        <Link className="btn btn-primario" to={`/admin/dentistas/${perfil.id}`}>Voltar para a ficha</Link>
      </div>
    )
  }
  const texto = `Olá! Confirmo o escaneamento intraoral agendado pelo app Oral Scan:\n\n` +
    `📅 ${dataLonga(ag.inicio)} às ${hm(ag.inicio)}\n🦷 ${ag.servico_nome}${ag.com_relatorio ? ' + relatório' : ''}\n` +
    (ag.adicionais?.length ? `🖨️ ${ag.adicionais.map((a) => (a.qtd > 1 ? a.qtd + 'x ' : '') + a.nome).join(', ')}\n` : '') +
    `👤 Paciente: ${ag.paciente_nome}\n` +
    `📍 ${ag.modalidade === 'externo' ? 'Na minha clínica: ' + ag.endereco : 'Na sede' + (config.endereco_sede ? ': ' + config.endereco_sede : '')}\n\n` +
    `Dentista: ${perfil?.nome}${perfil?.clinica ? ' – ' + perfil.clinica : ''}`
  return (
    <div className="cartao centro pilha" style={{ alignItems: 'center' }}>
      <div style={{ fontSize: 48 }}>✅</div>
      <h1>Agendamento confirmado!</h1>
      <p className="suave">{dataLonga(ag.inicio)} às <strong>{hm(ag.inicio)}</strong> · {ag.servico_nome}<br />Paciente: {ag.paciente_nome}</p>
      {ag.adicionais_compra_id && (
        <div className="alerta alerta-aviso pequeno" style={{ width: '100%' }}>
          Você escolheu produtos impressos: falta pagar para a clínica produzir.
          <div style={{ marginTop: 10 }}><Link className="btn btn-primario btn-pequeno" to={`/compra/${ag.adicionais_compra_id}`}>Pagar produtos impressos</Link></div>
        </div>
      )}
      {config.whatsapp_clinica && (
        <a className="btn btn-whats" href={linkWhats(config.whatsapp_clinica, texto)} target="_blank" rel="noopener">Enviar confirmação no WhatsApp</a>
      )}
      <div className="linha" style={{ justifyContent: 'center' }}>
        <Link className="btn" to="/agendamentos">Meus agendamentos</Link>
        <Link className="btn btn-primario" to="/">Início</Link>
      </div>
    </div>
  )
}
