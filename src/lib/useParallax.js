import { useEffect } from 'react'

// Parallax suave: grava --mx/--my (de -1 a 1) no elemento conforme o mouse se move sobre ele.
// Só em telas com mouse e sem "reduzir movimento".
export function useParallax(ref) {
  useEffect(() => {
    const el = ref.current
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return
    let alvoX = 0, alvoY = 0, x = 0, y = 0, raf = 0
    const passo = () => {
      x += (alvoX - x) * 0.08
      y += (alvoY - y) * 0.08
      el.style.setProperty('--mx', x.toFixed(4))
      el.style.setProperty('--my', y.toFixed(4))
      raf = Math.abs(alvoX - x) + Math.abs(alvoY - y) > 0.001 ? requestAnimationFrame(passo) : 0
    }
    const mover = (e) => {
      const r = el.getBoundingClientRect()
      alvoX = ((e.clientX - r.left) / r.width - 0.5) * 2
      alvoY = ((e.clientY - r.top) / r.height - 0.5) * 2
      if (!raf) raf = requestAnimationFrame(passo)
    }
    const sair = () => { alvoX = 0; alvoY = 0; if (!raf) raf = requestAnimationFrame(passo) }
    el.addEventListener('pointermove', mover)
    el.addEventListener('pointerleave', sair)
    return () => { el.removeEventListener('pointermove', mover); el.removeEventListener('pointerleave', sair); cancelAnimationFrame(raf) }
  }, [ref])
}
