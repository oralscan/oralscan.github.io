import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import QRCode from 'qrcode'
import { api } from '../../lib/api.js'
import { useSessao } from '../../App.jsx'
import { Carregando, Selo, useAviso } from '../../components/ui.jsx'
import { dataHoraCurta, moeda } from '../../lib/tempo.js'
import { linkWhats, STATUS_COMPRA, plural } from '../../lib/util.js'
import { pixEstatico } from '../../lib/pix.js'

// Cartão online só aparece depois de ativar o Mercado Pago (variável VITE_CARTAO_ATIVO=1 no repositório).
// Sem ele, o cartão é presencial na maquininha da clínica (a clínica confirma o pagamento no painel).
const CARTAO_ATIVO = import.meta.env.VITE_CARTAO_ATIVO === '1' // cartão online (Mercado Pago) desligado: cartão só presencial, liberado pela clínica
const WHATS_CLINICA = '14996772440' // usado se o WhatsApp não estiver nas Configurações
const IconeMaquina = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="6" y="2.5" width="12" height="19" rx="2.5" /><rect x="8.5" y="5.5" width="7" height="4" rx="1" /><path d="M9 13h.01M12 13h.01M15 13h.01M9 16h.01M12 16h.01M15 16h.01M9 19h6" /></svg>
)

const IconePix = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M17.6 16.8a2.9 2.9 0 0 1-2.1-.9l-3-3a.6.6 0 0 0-.8 0l-3 3a2.9 2.9 0 0 1-2.1.9H6l3.8 3.8a3 3 0 0 0 4.3 0l3.9-3.8zM6.6 7.2c.8 0 1.5.3 2.1.9l3 3c.2.2.6.2.8 0l3-3c.6-.6 1.3-.9 2.1-.9h.4l-3.9-3.8a3 3 0 0 0-4.3 0L6 7.2zm13.9 2.6-2.3-2.3h-.6c-.5 0-1 .2-1.4.6l-3 3a1.6 1.6 0 0 1-2.3 0l-3-3c-.4-.4-.9-.6-1.4-.6h-.8L3.4 9.8a3 3 0 0 0 0 4.3l2.3 2.3h.8c.5 0 1-.2 1.4-.6l3-3c.6-.6 1.7-.6 2.3 0l3 3c.4.4.9.6 1.4.6h.6l2.3-2.3a3 3 0 0 0 0-4.3z" /></svg>
)
const IconeCartao = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><rect x="2.5" y="5" width="19" height="14" rx="2.5" /><path d="M2.5 10h19M6.5 15h4" /></svg>
)

function EnviarComprovante({ compra, aoEnviar }) {
  const avisar = useAviso()
  const [enviando, setEnviando] = useState(false)
  const input = useRef(null)
  async function enviar(e) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    setEnviando(true)
    try {
      await api.anexarComprovante(compra, f)
      avisar('Comprovante enviado! A clínica vai conferir e liberar seus créditos.')
      await aoEnviar()
    } catch (er) { avisar(er.message, 'erro') }
    setEnviando(false)
  }
  const enviado = !!compra.comprovante_path
  return (
    <div className={`comprovante ${enviado ? 'enviado' : ''}`}>
      <div className="pilha" style={{ gap: 2 }}>
        <strong>{enviado ? '✓ Comprovante enviado' : 'Já pagou? Anexe o comprovante'}</strong>
        <span className="suave pequeno">
          {enviado
            ? `Enviado em ${dataHoraCurta(compra.comprovante_em)}. A clínica confere e libera seus créditos.`
            : 'Foto (print) ou PDF do comprovante. Assim a clínica confere e libera seus créditos mais rápido.'}
        </span>
      </div>
      <input ref={input} type="file" accept="image/*,.pdf" hidden onChange={enviar} />
      <button type="button" className={`btn ${enviado ? '' : 'btn-primario'}`} disabled={enviando} onClick={() => input.current?.click()}>
        {enviando ? 'Enviando…' : enviado ? 'Trocar comprovante' : '📎 Anexar comprovante'}
      </button>
    </div>
  )
}

export default function Pagamento() {
  const { id } = useParams()
  const { perfil } = useSessao()
  const avisar = useAviso()
  const [compra, setCompra] = useState(null)
  const [config, setConfig] = useState(null)
  const [pix, setPix] = useState(null) // { copia, imagem, manual }
  const [erro, setErro] = useState('')
  const [forma, setForma] = useState('pix') // 'pix' | 'cartao'
  const [abrindo, setAbrindo] = useState(false)
  const gerado = useRef(false)

  async function pagarCartao() {
    setAbrindo(true)
    try {
      const link = await api.linkCartao(compra.id)
      if (api.demo) {
        setCompra(await api.compra(compra.id)); avisar('Pagamento confirmado! Créditos liberados.')
        setAbrindo(false)
      } else {
        window.location.href = link // página segura do Mercado Pago; volta para esta tela depois
      }
    } catch (e) { avisar(e.message, 'erro'); setAbrindo(false) }
  }

  useEffect(() => {
    let vivo = true
    async function iniciar() {
      try {
        const [c, cfg] = await Promise.all([api.compra(id), api.config()])
        if (!vivo) return
        setCompra(c); setConfig(cfg)
        if (c.status !== 'pendente' || gerado.current) return
        gerado.current = true
        let atual = c
        if (!c.pix_copia_cola) {
          const r = await api.gerarPix(c.id)
          if (r?.compra) atual = r.compra
        }
        if (atual.pix_copia_cola) {
          const imagem = atual.pix_qr_base64 ? `data:image/png;base64,${atual.pix_qr_base64}` : await QRCode.toDataURL(atual.pix_copia_cola, { margin: 1, width: 440 })
          setPix({ copia: atual.pix_copia_cola, imagem, manual: false })
        } else if (cfg.chave_pix) {
          const copia = pixEstatico({ chave: cfg.chave_pix, valor: c.valor, txid: 'OS' + c.id.replace(/-/g, '').slice(0, 20) })
          setPix({ copia, imagem: await QRCode.toDataURL(copia, { margin: 1, width: 440 }), manual: true })
        } else {
          setErro('O pagamento por PIX ainda não foi configurado pela clínica. Fale com ela pelo WhatsApp.')
        }
      } catch (e) { setErro(e.message) }
    }
    iniciar()
    return () => { vivo = false }
  }, [id])

  // acompanha a confirmação do pagamento
  useEffect(() => {
    if (!compra || compra.status !== 'pendente') return
    const t = setInterval(async () => {
      try {
        const c = await api.compra(id)
        if (c.status !== 'pendente') { setCompra(c); if (c.status === 'pago') avisar('Pagamento confirmado! Créditos liberados.') }
      } catch { /* tenta de novo */ }
    }, 5000)
    return () => clearInterval(t)
  }, [compra, id, avisar])

  if (erro && !compra) return <div className="alerta alerta-erro">{erro}</div>
  if (!compra) return <Carregando />

  if (compra.status === 'pago' && compra.tipo === 'adicional') {
    return (
      <div className="cartao centro pilha" style={{ alignItems: 'center' }}>
        <div style={{ fontSize: 48 }}>🎉</div>
        <h1>Pagamento confirmado</h1>
        <p className="suave">{compra.combo_nome}. A clínica já pode produzir.</p>
        <Link className="btn btn-primario" to="/agendamentos">Meus agendamentos</Link>
      </div>
    )
  }
  if (compra.status === 'pago') {
    return (
      <div className="cartao centro pilha" style={{ alignItems: 'center' }}>
        <div style={{ fontSize: 48 }}>🎉</div>
        <h1>Pagamento confirmado</h1>
        <p className="suave">{plural(compra.qtd_creditos + (compra.brinde_creditos || 0), 'crédito', 'créditos')} do <strong>{compra.combo_nome}</strong>{compra.brinde_creditos > 0 ? ` (com ${compra.brinde_creditos} de brinde)` : ''} {compra.qtd_creditos + (compra.brinde_creditos || 0) === 1 ? 'já está' : 'já estão'} na sua conta.</p>
        <Link className="btn btn-primario" to="/agendar">Agendar agora</Link>
      </div>
    )
  }
  if (compra.status !== 'pendente') {
    return (
      <div className="cartao centro">
        <h2>Compra {STATUS_COMPRA[compra.status].rotulo.toLowerCase()}</h2>
        <Link className="btn" to="/combos">Voltar aos combos</Link>
      </div>
    )
  }

  const textoWhats = `Olá! Fiz o PIX de ${moeda(compra.valor)} referente ao ${compra.combo_nome} no app Oral Scan (compra ${compra.id.slice(0, 8)}). Segue o comprovante. — ${perfil?.nome}`
  const whats = config?.whatsapp_clinica || WHATS_CLINICA
  const ref = `${compra.combo_nome} (${moeda(compra.valor)}, compra ${compra.id.slice(0, 8)})`
  const textoMaquina = `Olá, Dra. Tamires! Quero pagar no cartão, na maquininha, o ${ref} do app Oral Scan. Como combinamos? — ${perfil?.nome}`
  const textoParcelar = `Olá, Dra. Tamires! Quero parcelar no cartão o ${ref} do app Oral Scan. Em quantas vezes consigo? — ${perfil?.nome}`

  return (
    <div className="cartao pilha" style={{ maxWidth: 520, margin: '0 auto' }}>
      <div className="linha-entre">
        <h1 style={{ margin: 0 }}>Pagamento</h1>
        <Selo cor="amarelo">Aguardando pagamento</Selo>
      </div>
      <dl className="resumo">
        <dt>{compra.tipo === 'adicional' ? 'Itens' : 'Combo'}</dt><dd>{compra.tipo === 'adicional' ? compra.combo_nome.replace(/^Adicionais: /, '') : compra.combo_nome}</dd>
        {compra.tipo === 'adicional' ? <><dt>Referente a</dt><dd>Agendamento com produtos impressos</dd></> : <><dt>Créditos</dt><dd>{compra.qtd_creditos}{compra.brinde_creditos > 0 ? ` + ${plural(compra.brinde_creditos, 'escaneamento', 'escaneamentos')} de brinde` : ''}</dd></>}
        <dt>Valor</dt><dd style={{ fontSize: '1.2rem' }}>{moeda(compra.valor)}</dd>
      </dl>
      <div className={`formas-pagamento ${CARTAO_ATIVO ? 'tres' : ''}`} role="tablist" aria-label="Forma de pagamento">
        <button type="button" role="tab" aria-selected={forma === 'pix'} className={forma === 'pix' ? 'on' : ''} onClick={() => setForma('pix')}>
          <IconePix /><span><b>PIX</b><small>Liberação na hora</small></span>
        </button>
        {CARTAO_ATIVO && <button type="button" role="tab" aria-selected={forma === 'cartao'} className={forma === 'cartao' ? 'on' : ''} onClick={() => setForma('cartao')}>
          <IconeCartao /><span><b>Cartão online</b><small>Em até 12x</small></span>
        </button>}
        <button type="button" role="tab" aria-selected={forma === 'maquina'} className={forma === 'maquina' ? 'on' : ''} onClick={() => setForma('maquina')}>
          <IconeMaquina /><span><b>Cartão na maquininha</b><small>Presencial</small></span>
        </button>
      </div>
      {forma === 'maquina' && (
        <div className="pilha">
          <ul className="lista-cartao pequeno">
            <li>Pague <strong>presencialmente</strong> na maquininha da clínica, no crédito ou no débito.</li>
            <li>Pode ser na clínica ou no dia do seu atendimento. Combine com a Dra. Tamires pelo WhatsApp.</li>
            <li>Os créditos são liberados assim que a clínica confirmar o pagamento. Esta compra fica guardada em <strong>Minhas compras</strong>.</li>
          </ul>
          <a className="btn btn-primario" href={linkWhats(whats, textoMaquina)} target="_blank" rel="noopener">Combinar pagamento na maquininha</a>
          <div className="alerta alerta-info pequeno">
            <strong>Quer parcelar?</strong> Fale com a Dra. Tamires pelo WhatsApp e ela informa as condições.
            <div style={{ marginTop: 10 }}><a className="btn btn-whats btn-pequeno" href={linkWhats(whats, textoParcelar)} target="_blank" rel="noopener">Falar sobre parcelamento</a></div>
          </div>
        </div>
      )}
      {forma === 'cartao' && (
        <div className="pilha">
          <ul className="lista-cartao pequeno">
            <li>À vista no crédito ou débito, ou em até <strong>12x</strong> no crédito (o parcelamento tem os juros do cartão).</li>
            <li>Você digita o cartão no <strong>ambiente seguro do Mercado Pago</strong>: os dados não passam pelo app.</li>
            <li>Aprovado o pagamento, os créditos entram na hora e você volta para cá.</li>
          </ul>
          <button className="btn btn-primario" disabled={abrindo} onClick={pagarCartao}>{abrindo ? 'Abrindo pagamento seguro…' : `Pagar ${moeda(compra.valor)} com cartão`}</button>
        </div>
      )}
      {forma === 'pix' && erro && <div className="alerta alerta-erro">{erro}</div>}
      {forma === 'pix' && !pix && !erro && <Carregando texto="Gerando QR Code…" />}
      {forma === 'pix' && pix && (
        <>
          <img className="pix-qr" src={pix.imagem} alt="QR Code PIX" />
          <div className="copia-cola">{pix.copia}</div>
          <button className="btn btn-primario" onClick={() => { navigator.clipboard?.writeText(pix.copia); avisar('Código PIX copiado.') }}>Copiar código PIX</button>
          {pix.manual ? (
            <div className="alerta alerta-aviso pequeno">
              Após pagar, anexe o comprovante logo abaixo. Os créditos são liberados assim que o pagamento for conferido.
              {config?.whatsapp_clinica && <div className="mt" style={{ marginTop: 10 }}><a className="btn btn-whats btn-pequeno" href={linkWhats(config.whatsapp_clinica, textoWhats)} target="_blank" rel="noopener">Avisar no WhatsApp</a></div>}
            </div>
          ) : (
            <div className="alerta alerta-info pequeno centro"><span className="giro" style={{ display: 'inline-block', verticalAlign: 'middle', marginRight: 8 }} />Aguardando a confirmação do banco. Esta tela atualiza sozinha.</div>
          )}
          {api.demo && (
            <button className="btn" onClick={async () => { await api.simularPagamento(compra.id); setCompra(await api.compra(compra.id)); avisar('Pagamento confirmado! Créditos liberados.') }}>
              (Demo) Simular confirmação do banco
            </button>
          )}
        </>
      )}
      {forma !== 'cartao' && <EnviarComprovante compra={compra} aoEnviar={async () => setCompra(await api.compra(compra.id))} />}
      <Link to="/combos" className="pequeno centro">Voltar aos combos</Link>
    </div>
  )
}
