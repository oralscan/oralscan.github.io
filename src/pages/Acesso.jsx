import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../lib/api.js'
import { useParallax } from '../lib/useParallax.js'
import HeroiDemo from '../components/HeroiDemo.jsx'
import './vitrine.css'
import './acesso.css'
import { Campo, CampoSenha, Marca, useAviso, useDados, Carregando } from '../components/ui.jsx'
import { mascaraDoc, mascaraFone, mascaraCep, validarDoc, soDigitos } from '../lib/util.js'

const UFS = 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ')

function Moldura({ children }) {
  const raiz = useRef(null)
  useParallax(raiz)
  return (
    <div className="acesso vt" ref={raiz}>
      <div className="acesso-arte">
        <span className="arte-circulo c1" /><span className="arte-circulo c2" />
        <div className="arte-conteudo">
          <Link to="/" className="arte-marca">
            <img src="./icon.svg" alt="" />
            <span><span className="marca-nome">ORAL SCAN</span><span className="marca-sub">Dra. Tamires Bueno</span></span>
          </Link>
          <span className="vt-selo"><span className="vt-ponto" />Escaneamento intraoral em Bauru e região</span>
          <h2 className="arte-titulo">Agende seus escaneamentos com <em>precisão</em> e cuidado.</h2>
          <p className="suave arte-sub">Compre créditos, escolha o horário e acompanhe tudo pelo app.</p>
        </div>
        <HeroiDemo />
      </div>
      <div className="acesso-form">
        <div className="acesso-caixa">
          <Link to="/" className="acesso-voltar">← Conhecer o Oral Scan</Link>
          <div className="acesso-topo">
            <img src="./icon.svg" alt="" />
            <div className="marca-nome">ORAL SCAN</div>
            <div className="marca-sub">Dra. Tamires Bueno</div>
          </div>
          {children}
        </div>
      </div>
    </div>
  )
}

// Ícone "G" do Google (cores da marca)
export const IconeGoogle = () => (
  <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
    <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
  </svg>
)

function BotaoGoogle({ texto = 'Continuar com Google' }) {
  const [indo, setIndo] = useState(false)
  const [erro, setErro] = useState('')
  async function ir() {
    setErro(''); setIndo(true)
    try { await api.entrarGoogle() } catch (er) { setErro(er.message); setIndo(false) }
  }
  return (
    <>
      <button type="button" className="btn btn-bloco btn-google" onClick={ir} disabled={indo}>
        <IconeGoogle />{indo ? 'Abrindo o Google…' : texto}
      </button>
      {erro && <div className="alerta alerta-erro">{erro}</div>}
    </>
  )
}

const AvisoPolitica = () => (
  <p className="pequeno suave centro" style={{ margin: 0 }}>
    Ao continuar, você concorda com a <Link to="/privacidade">política de privacidade</Link>.
  </p>
)

export function Entrar() {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [comEmail, setComEmail] = useState(false)
  async function enviar(e) {
    e.preventDefault()
    setErro(''); setEnviando(true)
    try { await api.entrar(email.trim(), senha) } catch (er) { setErro(er.message) } finally { setEnviando(false) }
  }
  return (
    <Moldura>
      <div className="cartao pilha">
        <div>
          <h1>Entrar</h1>
          <p className="suave" style={{ margin: 0 }}>Use sua conta Google: sem formulário e sem criar senha.</p>
        </div>
        <BotaoGoogle />
        <div className="separador-ou"><span>ou</span></div>
        {!comEmail ? (
          <button type="button" className="btn btn-bloco" onClick={() => setComEmail(true)}>Entrar com e-mail e senha</button>
        ) : (
          <form className="pilha" onSubmit={enviar}>
            <Campo rotulo="E-mail"><input type="email" autoComplete="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} /></Campo>
            <CampoSenha value={senha} onChange={(e) => setSenha(e.target.value)} />
            {erro && <div className="alerta alerta-erro">{erro}</div>}
            <button className="btn btn-primario btn-bloco" disabled={enviando}>{enviando ? 'Entrando…' : 'Entrar'}</button>
            <Link to="/recuperar" className="pequeno">Esqueci minha senha</Link>
          </form>
        )}
        <p className="pequeno centro" style={{ margin: 0 }}>Não usa Google? <Link to="/cadastro"><strong>Criar conta com e-mail</strong></Link></p>
        <AvisoPolitica />
      </div>
    </Moldura>
  )
}

export const PERFIL_VAZIO = { nome: '', cro: '', cro_uf: 'SP', cpf_cnpj: '', clinica: '', telefone: '', whatsapp: '', email: '', endereco: '', bairro: '', cidade: '', cep: '', aceita_contato: false }

export function CamposPerfil({ p, set, comEmail = true }) {
  const m = (k, mascara) => (e) => set({ ...p, [k]: mascara ? mascara(e.target.value) : e.target.value })
  return (
    <div className="form">
      <Campo rotulo="Nome completo *" largo><input required value={p.nome} onChange={m('nome')} /></Campo>
      <Campo rotulo="CRO *"><input required value={p.cro} onChange={m('cro')} inputMode="numeric" /></Campo>
      <Campo rotulo="Estado do CRO *">
        <select required value={p.cro_uf} onChange={m('cro_uf')}>{UFS.map((u) => <option key={u}>{u}</option>)}</select>
      </Campo>
      <CampoDoc valor={p.cpf_cnpj} onChange={m('cpf_cnpj', mascaraDoc)} />
      <Campo rotulo="Nome da clínica *"><input required value={p.clinica} onChange={m('clinica')} /></Campo>
      <Campo rotulo="Telefone"><input type="tel" inputMode="tel" value={mascaraFone(p.telefone)} onChange={m('telefone', mascaraFone)} placeholder="(14) 3333-4444" /></Campo>
      <Campo rotulo="WhatsApp *"><input type="tel" inputMode="tel" required value={mascaraFone(p.whatsapp)} onChange={m('whatsapp', mascaraFone)} placeholder="(14) 99999-9999" /></Campo>
      {comEmail && <Campo rotulo="E-mail *"><input type="email" required value={p.email} onChange={m('email')} /></Campo>}
      <Campo rotulo="Endereço da clínica *" largo><input required value={p.endereco} onChange={m('endereco')} placeholder="Rua, número, sala" /></Campo>
      <Campo rotulo="Bairro"><input value={p.bairro} onChange={m('bairro')} /></Campo>
      <Campo rotulo="Cidade *"><input required value={p.cidade} onChange={m('cidade')} /></Campo>
      <Campo rotulo="CEP"><input value={mascaraCep(p.cep)} onChange={m('cep', mascaraCep)} inputMode="numeric" placeholder="00000-000" /></Campo>
    </div>
  )
}

// Só avisa: nunca impede o cadastro (o número pode ser conferido depois pela clínica)
function CampoDoc({ valor, onChange }) {
  const texto = mascaraDoc(valor)
  const estado = validarDoc(texto)
  const qtd = soDigitos(texto).length
  const dica = estado === 'invalido' ? <span className="dica-aviso">Confira os dígitos — parece haver um número trocado.</span>
    : estado === 'ok' ? <span className="dica-ok">{qtd === 11 ? 'CPF' : 'CNPJ'} válido</span>
    : 'Só números — a pontuação entra sozinha.'
  return (
    <Campo rotulo="CPF ou CNPJ da clínica *" dica={dica}>
      <input required value={texto} onChange={onChange} inputMode="numeric" placeholder="000.000.000-00" maxLength={18} />
    </Campo>
  )
}

export function Cadastro() {
  const [p, setP] = useState({ nome: '', email: '' })
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [confirmar, setConfirmar] = useState(false)
  const [enviando, setEnviando] = useState(false)
  async function enviar(e) {
    e.preventDefault()
    setErro('')
    if (senha.length < 6) return setErro('A senha precisa ter pelo menos 6 caracteres.')
    setEnviando(true)
    try {
      const r = await api.cadastrar({ nome: p.nome.trim(), email: p.email.trim().toLowerCase() }, senha)
      if (r.precisaConfirmar) setConfirmar(true)
    } catch (er) { setErro(er.message) } finally { setEnviando(false) }
  }
  if (confirmar) {
    return (
      <Moldura>
        <div className="cartao centro">
          <h2>Confira seu e-mail</h2>
          <p className="suave">Enviamos um link de confirmação para <strong>{p.email}</strong>. Depois de confirmar, é só entrar.</p>
          <Link className="btn btn-primario" to="/entrar">Ir para o login</Link>
        </div>
      </Moldura>
    )
  }
  return (
    <Moldura>
      <div className="cartao pilha">
        <div>
          <h1>Criar conta</h1>
          <p className="suave" style={{ margin: 0 }}>O jeito mais rápido é com o Google. Os dados profissionais só são pedidos na primeira compra.</p>
        </div>
        <BotaoGoogle texto="Criar conta com Google" />
        <div className="separador-ou"><span>ou com e-mail</span></div>
        <form className="pilha" onSubmit={enviar}>
          <Campo rotulo="Seu nome"><input required autoComplete="name" value={p.nome} onChange={(e) => setP({ ...p, nome: e.target.value })} placeholder="Dr(a). Nome Sobrenome" /></Campo>
          <Campo rotulo="E-mail"><input type="email" required autoComplete="email" value={p.email} onChange={(e) => setP({ ...p, email: e.target.value })} /></Campo>
          <CampoSenha rotulo="Crie uma senha" dica="Mínimo de 6 caracteres" autoComplete="new-password" minLength={6} value={senha} onChange={(e) => setSenha(e.target.value)} />
          {erro && <div className="alerta alerta-erro">{erro}</div>}
          <button className="btn btn-primario btn-bloco" disabled={enviando}>{enviando ? 'Criando…' : 'Criar conta'}</button>
        </form>
        <p className="pequeno centro" style={{ margin: 0 }}>Já tem conta? <Link to="/entrar"><strong>Entrar</strong></Link></p>
        <AvisoPolitica />
      </div>
    </Moldura>
  )
}

// Dados que o Google não fornece: pedidos uma única vez, na primeira compra
const ESSENCIAIS = ['nome', 'whatsapp', 'cro', 'cro_uf', 'cpf_cnpj', 'clinica']
export const perfilCompleto = (p) => !!p && ESSENCIAIS.every((k) => String(p[k] || '').trim()) && !!p.consentimento_lgpd

export function CamposEssenciais({ p, set }) {
  const m = (k, mascara) => (e) => set({ ...p, [k]: mascara ? mascara(e.target.value) : e.target.value })
  return (
    <div className="form">
      <Campo rotulo="Nome completo *" largo><input required value={p.nome || ''} onChange={m('nome')} /></Campo>
      <Campo rotulo="WhatsApp *"><input type="tel" inputMode="tel" required value={mascaraFone(p.whatsapp || '')} onChange={m('whatsapp', mascaraFone)} placeholder="(14) 99999-9999" /></Campo>
      <Campo rotulo="Nome da clínica *"><input required value={p.clinica || ''} onChange={m('clinica')} /></Campo>
      <Campo rotulo="CRO *"><input required value={p.cro || ''} onChange={m('cro')} inputMode="numeric" /></Campo>
      <Campo rotulo="Estado do CRO *">
        <select required value={p.cro_uf || 'SP'} onChange={m('cro_uf')}>{UFS.map((u) => <option key={u}>{u}</option>)}</select>
      </Campo>
      <CampoDoc valor={p.cpf_cnpj || ''} onChange={m('cpf_cnpj', mascaraDoc)} />
    </div>
  )
}

export function Recuperar() {
  const [email, setEmail] = useState('')
  const [enviado, setEnviado] = useState(false)
  const avisar = useAviso()
  async function enviar(e) {
    e.preventDefault()
    try { await api.recuperarSenha(email.trim()); setEnviado(true) } catch (er) { avisar(er.message, 'erro') }
  }
  return (
    <Moldura>
      <div className="cartao">
        <h1>Recuperar senha</h1>
        {enviado ? (
          <p>Se houver cadastro com <strong>{email}</strong>, você receberá um link para criar uma nova senha.</p>
        ) : (
          <form className="pilha" onSubmit={enviar}>
            <Campo rotulo="E-mail"><input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Campo>
            <button className="btn btn-primario">Enviar link</button>
          </form>
        )}
        <p className="mt"><Link to="/entrar">Voltar ao login</Link></p>
      </div>
    </Moldura>
  )
}

export function NovaSenha() {
  const [senha, setSenha] = useState('')
  const avisar = useAviso()
  const nav = useNavigate()
  async function enviar(e) {
    e.preventDefault()
    try { await api.novaSenha(senha); avisar('Senha alterada.'); nav('/') } catch (er) { avisar(er.message, 'erro') }
  }
  return (
    <Moldura>
      <div className="cartao">
        <h1>Nova senha</h1>
        <form className="pilha" onSubmit={enviar}>
          <CampoSenha rotulo="Nova senha" dica="Mínimo de 6 caracteres" autoComplete="new-password" minLength={6} value={senha} onChange={(e) => setSenha(e.target.value)} />
          <button className="btn btn-primario">Salvar</button>
        </form>
      </div>
    </Moldura>
  )
}

export function Privacidade() {
  const { dados: cfg, carregando } = useDados(() => api.config().catch(() => null))
  return (
    <div className="conteudo" style={{ maxWidth: 760 }}>
      <div className="mb"><Marca /></div>
      <div className="cartao">
        <h1>Política de privacidade</h1>
        {carregando ? <Carregando /> : cfg?.politica_privacidade ? (
          <div style={{ whiteSpace: 'pre-wrap' }}>{cfg.politica_privacidade}</div>
        ) : (
          <div className="pilha">
            <p>A Oral Scan trata dados pessoais conforme a Lei Geral de Proteção de Dados (Lei 13.709/2018).</p>
            <p><strong>Dados coletados:</strong> dados profissionais do dentista (nome, CRO, CPF/CNPJ, contato e endereço) e dados do paciente necessários ao escaneamento (nome, telefone opcional, região/dentes e observações clínicas).</p>
            <p><strong>Finalidade:</strong> agendar e executar o escaneamento intraoral, emitir nota fiscal e comunicar confirmações, lembretes e alterações.</p>
            <p><strong>Comunicações comerciais (opcional):</strong> somente se o dentista autorizar no cadastro ou em "Meu perfil", seus dados de contato (nome, clínica, WhatsApp e e-mail) podem ser usados pela Oral Scan para enviar novidades, ofertas e convites. A autorização é separada do aceite desta política, não é condição para usar o app e pode ser cancelada a qualquer momento em "Meu perfil" ou pelo WhatsApp da clínica. Dados de pacientes nunca são usados para esse fim.</p>
            <p><strong>Armazenamento:</strong> os dados ficam no banco de dados do app e em planilha de controle interno da clínica (Google), com acesso restrito à equipe da Oral Scan.</p>
            <p><strong>Compartilhamento:</strong> os dados não são vendidos nem compartilhados, exceto com o intermediador de pagamento (para processar o PIX) e quando exigido por lei.</p>
            <p><strong>Segurança:</strong> acesso individual com senha, controle por perfil (cada dentista vê apenas os próprios dados), conexão criptografada e cópias de segurança diárias.</p>
            <p><strong>Direitos:</strong> o titular pode solicitar acesso, correção ou exclusão dos dados pelo WhatsApp ou e-mail da clínica.</p>
            <p><strong>Responsabilidade do dentista:</strong> ao informar dados de pacientes, o dentista declara ter obtido o consentimento do paciente para o compartilhamento com a Oral Scan.</p>
          </div>
        )}
        <p className="mt"><Link to="/">Voltar</Link></p>
      </div>
    </div>
  )
}
