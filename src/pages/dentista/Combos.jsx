import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { api } from '../../lib/api.js'
import { Carregando, Modal, Selo, useAviso, useDados, Vazio } from '../../components/ui.jsx'
import { hoje, dataCurta, dataYmdBR } from '../../lib/tempo.js'
import { moeda } from '../../lib/tempo.js'
import { MODALIDADE, precoAtual, brindeAtual, aVenda, STATUS_COMPRA, plural, TIPO_COMBO, tipoDe } from '../../lib/util.js'
import { BotaoNota } from './Inicio.jsx'
import { useSessao } from '../../App.jsx'
import { CamposEssenciais, perfilCompleto } from '../Acesso.jsx'

const CARTAO_ATIVO = import.meta.env.VITE_CARTAO_ATIVO === '1' // cartão online (Mercado Pago) desligado: cartão só presencial, liberado pela clínica

export default function Combos() {
  const avisar = useAviso()
  const nav = useNavigate()
  const { perfil, recarregarPerfil } = useSessao()
  const [escolhido, setEscolhido] = useState(null)
  const [enviando, setEnviando] = useState(false)
  // 1ª compra: pede só os dados que o Google não fornece (vão junto com a venda para a planilha)
  const faltaDados = !perfilCompleto(perfil)
  const [dados1, setDados1] = useState(null)
  const [aceite, setAceite] = useState(false)
  const [contato, setContato] = useState(false)
  const abrir = (c) => {
    if (faltaDados) {
      setDados1({ ...perfil, cro_uf: perfil?.cro_uf || 'SP' })
      setAceite(!!perfil?.consentimento_lgpd)
      setContato(!!perfil?.aceita_contato)
    }
    setEscolhido(c)
  }
  const { dados, carregando } = useDados(async () => {
    const [combos, compras] = await Promise.all([api.combos(), api.minhasCompras()])
    const hj = hoje()
    return { combos: combos.filter((c) => aVenda(c, hj) && c.tipo !== 'adicional'), adicionais: combos.filter((c) => c.ativo && c.tipo === 'adicional'), compras }
  })
  if (carregando || !dados) return <Carregando />
  const hj = hoje()
  const adicionais = dados.adicionais

  async function comprar(e) {
    e?.preventDefault()
    if (faltaDados && !aceite) return avisar('Para continuar, aceite a política de privacidade.', 'erro')
    setEnviando(true)
    try {
      if (faltaDados) {
        await api.salvarPerfil({
          ...dados1,
          nome: dados1.nome.trim(),
          consentimento_lgpd: perfil?.consentimento_lgpd || new Date().toISOString(),
          aceita_contato: contato,
        })
        await recarregarPerfil()
      }
      const c = await api.criarCompra(escolhido.id)
      nav(`/compra/${c.id}`)
    } catch (e) { avisar(e.message, 'erro') } finally { setEnviando(false) }
  }

  return (
    <div className="pilha">
      <div>
        <h1>Combos e preços</h1>
        <p className="suave">Compre créditos e agende quando precisar. {CARTAO_ATIVO ? 'Pague por PIX ou cartão de crédito em até 12x.' : 'Pague por PIX ou com cartão na maquininha, presencialmente.'}</p>
      </div>
      {dados.combos.length === 0 ? <div className="cartao"><Vazio titulo="Nenhum combo disponível no momento" /></div> : (
        ['scanner', 'scanner_relatorio', 'relatorio'].map((tipo) => {
          const lista = dados.combos.filter((c) => (c.tipo || 'scanner') === tipo)
          if (lista.length === 0) return null
          const t = TIPO_COMBO[tipo]
          return (
            <section className="pilha" key={tipo}>
              <div><h2 style={{ margin: 0 }}>{t.titulo}</h2><p className="suave pequeno" style={{ margin: 0 }}>{t.desc}</p></div>
              <div className="grade">
                {lista.map((c) => {
                  const preco = precoAtual(c, hj)
                  const promo = preco < Number(c.preco)
                  const brinde = brindeAtual(c, hj)
                  const soHoje = promo && c.promocao_ate === hj
                  return (
                    <div className="cartao combo" key={c.id}>
                      {promo && <span className="combo-fita"><Selo cor="amarelo">{soHoje ? 'Só hoje' : 'Promoção'}</Selo></span>}
                      <h3>{c.nome}</h3>
                      <div className="combo-preco">{promo && <s>{moeda(c.preco)}</s>}{moeda(preco)}</div>
                      <div className="suave pequeno">{plural(c.qtd_creditos, t.un[0], t.un[1])}{c.qtd_creditos > 1 ? ` · ${moeda(preco / c.qtd_creditos)} cada` : ''}</div>
                      {brinde > 0 && <div className="combo-brinde">🎁 + {plural(brinde, 'escaneamento', 'escaneamentos')} de brinde</div>}
                      {c.descricao && <p style={{ margin: 0 }}>{c.descricao}</p>}
                      <ul className="pequeno suave" style={{ margin: 0, paddingLeft: 18 }}>
                        <li>Sem validade: os créditos ficam com você até usar</li>
                        {tipo !== 'relatorio' && <li>Atendimento: {MODALIDADE[c.modalidade]}</li>}
                        {promo && c.promocao_ate && <li>{soHoje ? 'Preço de lançamento: válido só hoje' : `Promoção até ${dataYmdBR(c.promocao_ate)}`}</li>}
                      </ul>
                      {c.condicoes && <div className="pequeno suave">{c.condicoes}</div>}
                      <button className="btn btn-primario mt" onClick={() => abrir({ ...c, valor: preco, brinde })}>Comprar</button>
                    </div>
                  )
                })}
              </div>
            </section>
          )
        })
      )}
      {adicionais.length > 0 && (
        <section className="cartao pilha">
          <div><h2 style={{ margin: 0 }}>Produtos impressos</h2><p className="suave pequeno" style={{ margin: 0 }}>Você escolhe na hora de agendar o escaneamento e paga à parte.</p></div>
          <ul className="lista-adicionais">
            {adicionais.map((c) => <li key={c.id}><span>{c.nome}{c.descricao ? <small>{c.descricao}</small> : null}</span><b>{moeda(precoAtual(c, hj))}</b></li>)}
          </ul>
        </section>
      )}

      {dados.compras.length > 0 && (
        <div className="cartao">
          <h2>Minhas compras</h2>
          <div className="tabela-caixa">
            <table>
              <thead><tr><th>Data</th><th>Combo</th><th className="num">Valor</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {dados.compras.map((c) => (
                  <tr key={c.id}>
                    <td>{dataCurta(c.criado_em)}</td>
                    <td>{c.combo_nome}<div className="suave pequeno">{c.tipo === 'adicional' ? 'Produtos do agendamento' : plural(c.qtd_creditos, tipoDe(c).un[0], tipoDe(c).un[1])}</div></td>
                    <td className="num">{moeda(c.valor)}</td>
                    <td><Selo cor={STATUS_COMPRA[c.status].cor}>{STATUS_COMPRA[c.status].rotulo}</Selo></td>
                    <td className="num">
                      {c.status === 'pendente' && <Link className="btn btn-pequeno" to={`/compra/${c.id}`}>{c.comprovante_path ? 'Comprovante enviado ✓' : 'Pagar / enviar comprovante'}</Link>}
                      <BotaoNota compra={c} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal titulo="Resumo da compra" aberto={!!escolhido} fechar={() => setEscolhido(null)} largura={faltaDados ? 640 : 520}>
        {escolhido && (
          <form className="pilha" onSubmit={comprar}>
            <dl className="resumo">
              <dt>Combo</dt><dd>{escolhido.nome}</dd>
              <dt>Inclui</dt><dd>{plural(escolhido.qtd_creditos, tipoDe(escolhido).un[0], tipoDe(escolhido).un[1])}{escolhido.brinde > 0 ? ` + ${plural(escolhido.brinde, 'escaneamento', 'escaneamentos')} de brinde` : ''}</dd>
              <dt>Validade</dt><dd>Sem validade · os créditos ficam com você até usar</dd>
              {escolhido.tipo !== 'relatorio' && <><dt>Atendimento</dt><dd>{MODALIDADE[escolhido.modalidade]}</dd></>}
              <dt>Total</dt><dd style={{ fontSize: '1.2rem' }}>{moeda(escolhido.valor)}</dd>
            </dl>
            {faltaDados && dados1 && (
              <div className="pilha">
                <div className="dados-essenciais">
                  <strong>Só na primeira compra</strong>
                  <div className="pequeno">Precisamos destes dados para emitir a nota fiscal e confirmar seus agendamentos. Da próxima vez, é direto para o pagamento.</div>
                </div>
                <CamposEssenciais p={dados1} set={setDados1} />
                <div className="aceites">
                  <label className="check">
                    <input type="checkbox" checked={aceite} onChange={(e) => setAceite(e.target.checked)} />
                    <span><strong>Obrigatório:</strong> li e aceito a <Link to="/privacidade" target="_blank">política de privacidade</Link> e autorizo o tratamento dos meus dados e dos dados dos pacientes que eu informar para agendar e realizar os escaneamentos, emitir nota fiscal e enviar avisos sobre os meus atendimentos (LGPD).</span>
                  </label>
                  <label className="check">
                    <input type="checkbox" checked={contato} onChange={(e) => setContato(e.target.checked)} />
                    <span><strong>Opcional:</strong> quero receber novidades, ofertas e convites da Oral Scan por WhatsApp e e-mail.</span>
                  </label>
                </div>
              </div>
            )}
            <div className="alerta alerta-info pequeno">{CARTAO_ATIVO ? 'Na próxima tela você escolhe PIX ou cartão de crédito (até 12x). ' : 'Na próxima tela você escolhe PIX ou cartão na maquininha (presencial). '}Os créditos são liberados assim que o pagamento for confirmado.</div>
            <button className="btn btn-primario" disabled={enviando}>{enviando ? 'Abrindo…' : faltaDados ? 'Salvar dados e ir para o pagamento' : 'Ir para o pagamento'}</button>
          </form>
        )}
      </Modal>
    </div>
  )
}
