import { useEffect, useRef, useState } from 'react'
import './heroi-demo.css'

/*
 * Celular do herói da página inicial: uma versão curta e limpa do vídeo tutorial.
 * Passa sozinho pelos passos em loop (sem pausar) e um toque no celular avança.
 * Os dois balões ao lado mudam junto com o passo.
 */

const DUR = 4200   // duração de cada passo (ms)
const VIRA = 1700  // quando a tela "reage" dentro do passo (seleção, pagamento…)

const PASSOS = [
  {
    id: 'painel', aba: 0, rotulo: 'Seu painel',
    b2: ['Seu painel', 'Créditos e agenda num só lugar'],
    b1: ['Tudo pelo app', 'Sem ligação, sem planilha'],
  },
  {
    id: 'combos', aba: 3, rotulo: 'Comprar créditos',
    b2: ['1 · Escolha um combo', 'Quanto maior, menor o preço'],
    b1: ['Combo 5 escolhido', '5 escaneamentos'],
  },
  {
    id: 'pix', aba: 3, rotulo: 'Pagamento por PIX',
    b2: ['2 · Pague por PIX', 'QR Code ou copia e cola'],
    b1: ['Pagamento confirmado', 'Créditos liberados'],
  },
  {
    id: 'local', aba: 1, rotulo: 'Tipo e local',
    b2: ['3 · Tipo e local', 'Na sede ou no seu consultório'],
    b1: ['A Dra. vai até você', 'Com o scanner intraoral'],
  },
  {
    id: 'horario', aba: 1, rotulo: 'Dia e horário',
    b2: ['4 · Dia e horário', 'Só horários realmente livres'],
    b1: ['Horário reservado', 'Qui, 14 de nov · 09:00'],
  },
  {
    id: 'pronto', aba: 2, rotulo: 'Agendado!',
    b2: ['5 · Confirmado', 'A clínica recebe na hora'],
    b1: ['1 crédito usado', 'Restam 7 créditos'],
  },
]

function Tela({ id, fase }) {
  switch (id) {
    case 'painel':
      return (
        <>
          <div className="hd-ola">Olá, Dr. Rafael</div>
          <div className="vt-cel-credito hd-i">
            <small>Créditos disponíveis</small>
            <strong>8</strong>
            <span>Agendar escaneamento</span>
          </div>
          <div className="vt-cel-rotulo hd-i">Próximos escaneamentos</div>
          <div className="vt-cel-item hd-i"><div className="vt-cel-data"><b>14</b><small>nov</small></div><div><b>Paciente · Prótese</b><small>09:00 · No seu consultório</small></div></div>
          <div className="vt-cel-item hd-i"><div className="vt-cel-data"><b>18</b><small>nov</small></div><div><b>Paciente · Ortodontia</b><small>14:30 · Na sede</small></div></div>
        </>
      )
    case 'combos':
      return (
        <>
          <div className="hd-ola">Combos</div>
          {[['Avulso', '1 crédito', ''], ['Combo 5', '5 créditos', 'Popular'], ['Combo 10', '10 créditos', 'Melhor preço']].map(([n, q, selo], i) => (
            <div key={n} className={`hd-opcao hd-i ${i === 1 && fase ? 'on' : ''}`}>
              <div><b>{n}</b><small>{q} · validade de 6 meses</small></div>
              {selo && <em>{selo}</em>}
            </div>
          ))}
          <div className={`hd-botao hd-i ${fase ? 'on' : ''}`}>{fase ? 'Gerando PIX…' : 'Comprar'}</div>
        </>
      )
    case 'pix':
      return (
        <>
          <div className="hd-ola">Pagamento</div>
          <div className="hd-pix hd-i">
            <div className={`hd-qr ${fase ? 'pago' : ''}`} aria-hidden="true">
              {Array.from({ length: 49 }, (_, k) => <i key={k} className={QR.has(k) ? 'p' : ''} />)}
              <span className="hd-qr-ok">✓</span>
            </div>
            <div className="hd-copia">PIX copia e cola</div>
          </div>
          <div className={`hd-status hd-i ${fase ? 'pago' : ''}`}>
            <span className="hd-bolinha" />{fase ? 'Pago · 5 créditos liberados' : 'Aguardando pagamento…'}
          </div>
        </>
      )
    case 'local':
      return (
        <>
          <div className="hd-ola">Novo agendamento</div>
          <div className="vt-cel-rotulo hd-i">Tipo de escaneamento</div>
          <div className="hd-chips hd-i">
            {['Prótese', 'Ortodontia', 'Estética', 'Implante'].map((c, i) => <span key={c} className={i === 0 ? 'on' : ''}>{c}</span>)}
          </div>
          <div className="vt-cel-rotulo hd-i">Onde será?</div>
          <div className={`hd-opcao hd-i ${fase ? '' : 'on'}`}><div><b>Na sede</b><small>Clínica Oral Scan</small></div></div>
          <div className={`hd-opcao hd-i ${fase ? 'on' : ''}`}><div><b>No seu consultório</b><small>A Dra. leva o scanner</small></div></div>
        </>
      )
    case 'horario':
      return (
        <>
          <div className="hd-ola">Dia e horário</div>
          <div className="hd-dias hd-i">
            {[['Ter', 12, 3], ['Qua', 13, 1], ['Qui', 14, 4], ['Sex', 15, 2]].map(([d, n, livres]) => (
              <span key={n} className={n === 14 ? 'on' : ''}><small>{d}</small><b>{n}</b><i>{livres} livres</i></span>
            ))}
          </div>
          <div className="vt-cel-rotulo hd-i">Horários livres</div>
          <div className="hd-horas hd-i">
            {['08:00', '09:00', '10:30', '13:00', '14:30', '16:00'].map((h, i) => <span key={h} className={i === 1 && fase ? 'on' : ''}>{h}</span>)}
          </div>
          <small className="hd-nota hd-i">Deslocamento até você já descontado</small>
        </>
      )
    default:
      return (
        <div className="hd-pronto">
          <div className="hd-check hd-i">✓</div>
          <b className="hd-i">Agendado!</b>
          <div className="vt-cel-item hd-i"><div className="vt-cel-data"><b>14</b><small>nov</small></div><div><b>Paciente · Prótese</b><small>09:00 · No seu consultório</small></div></div>
          <div className="hd-whats hd-i">Avisar a clínica no WhatsApp</div>
        </div>
      )
  }
}

// desenho fixo de um QR "de mentira" (7x7)
const QR = new Set([0, 1, 2, 4, 6, 7, 9, 11, 13, 14, 15, 16, 18, 20, 22, 24, 26, 28, 29, 31, 33, 35, 36, 38, 40, 41, 42, 43, 44, 46, 48])

export default function HeroiDemo() {
  const [idx, setIdx] = useState(0)
  const [fase, setFase] = useState(0)
  const decorrido = useRef(0)
  const idxRef = useRef(0)

  const irPara = (n) => {
    const novo = (n + PASSOS.length) % PASSOS.length
    idxRef.current = novo
    decorrido.current = 0
    setIdx(novo)
    setFase(0)
  }

  useEffect(() => {
    let raf, antes = performance.now()
    const tique = (agora) => {
      const dt = Math.min(agora - antes, 100)
      antes = agora
      decorrido.current += dt
      const d = decorrido.current
      setFase(d >= VIRA ? 1 : 0)
      if (d >= DUR) irPara(idxRef.current + 1)
      raf = requestAnimationFrame(tique)
    }
    raf = requestAnimationFrame(tique)
    return () => cancelAnimationFrame(raf)
  }, [])

  const p = PASSOS[idx]

  return (
    <div className="vt-heroi-arte">
      <div className="vt-orbita" aria-hidden="true" />
      <div
        className="vt-celular hd-cel"
        onClick={() => irPara(idx + 1)}
        role="group"
        aria-label={`Demonstração do app: ${p.rotulo}. Toque para avançar.`}
      >
        <div className="vt-cel-topo">
          <img src="./icon.svg" alt="" width="22" height="22" /><b>ORAL SCAN</b>
        </div>
        <div className="hd-tela" key={p.id}>
          <Tela id={p.id} fase={fase} />
        </div>
        <div className="vt-cel-abas hd-abas">{[0, 1, 2, 3].map((a) => <i key={a} className={a === Math.min(p.aba, 3) ? 'on' : ''} />)}</div>
      </div>

      <div className={`vt-flutua vt-flutua-1 ${fase || p.id === 'painel' ? '' : 'hd-oculto'}`} aria-live="polite">
        <div className="hd-balao" key={`b1-${p.id}`}>
          <span className="vt-check">✓</span>
          <div><b>{p.b1[0]}</b><small>{p.b1[1]}</small></div>
        </div>
      </div>
      <div className="vt-flutua vt-flutua-2">
        <div className="hd-balao" key={`b2-${p.id}`}>
          <b>{p.b2[0]}</b><small>{p.b2[1]}</small>
        </div>
      </div>
    </div>
  )
}
