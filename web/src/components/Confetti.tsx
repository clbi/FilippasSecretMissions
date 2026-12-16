import { useEffect, useRef } from 'react'
import './components.css'

type Piece = { x: number; y: number; vx: number; vy: number; r: number; vr: number; w: number; h: number; color: string; star: boolean }

function themeColors(): string[] {
  const s = getComputedStyle(document.documentElement)
  const cs = [1, 2, 3, 4, 5].map((i) => s.getPropertyValue(`--confetti-${i}`).trim()).filter(Boolean)
  return cs.length ? cs : ['#3ef0c8', '#8b7bff', '#ffd23f', '#ff5a6e', '#5ac8ff']
}

/**
 * Konfetti över hela skärmen i temats färger. Rendera den när något ska firas;
 * byt `burstKey` för att skjuta en ny salva. Visas inte vid "minska rörelse".
 */
export function Confetti({ burstKey = 0, pieces = 160, durationMs = 4500 }: { burstKey?: number | string; pieces?: number; durationMs?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const resize = () => {
      canvas.width = window.innerWidth * dpr
      canvas.height = window.innerHeight * dpr
    }
    resize()
    window.addEventListener('resize', resize)

    const colors = themeColors()
    const W = () => canvas.width
    const H = () => canvas.height
    const parts: Piece[] = Array.from({ length: pieces }, (_, i) => {
      const fromLeft = i % 2 === 0
      return {
        x: fromLeft ? 0 : W(),
        y: H() * 0.75,
        vx: (fromLeft ? 1 : -1) * (4 + Math.random() * 9) * dpr,
        vy: -(10 + Math.random() * 12) * dpr,
        r: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.3,
        w: (7 + Math.random() * 7) * dpr,
        h: (4 + Math.random() * 6) * dpr,
        color: colors[i % colors.length],
        star: Math.random() < 0.2,
      }
    })

    const start = performance.now()
    let raf = 0
    const tick = (t: number) => {
      const elapsed = t - start
      ctx.clearRect(0, 0, W(), H())
      ctx.globalAlpha = elapsed > durationMs - 800 ? Math.max(0, (durationMs - elapsed) / 800) : 1
      for (const p of parts) {
        p.vy += 0.32 * dpr
        p.vx *= 0.985
        p.vy *= 0.985
        p.x += p.vx
        p.y += p.vy
        p.r += p.vr
        ctx.save()
        ctx.translate(p.x, p.y)
        ctx.rotate(p.r)
        ctx.fillStyle = p.color
        if (p.star) {
          ctx.font = `${p.w * 1.8}px sans-serif`
          ctx.fillText('★', -p.w / 2, p.w / 2)
        } else {
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 2)) + 1)
        }
        ctx.restore()
      }
      if (elapsed < durationMs) raf = requestAnimationFrame(tick)
      else ctx.clearRect(0, 0, W(), H())
    }
    raf = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
    }
  }, [burstKey, pieces, durationMs])

  return <canvas ref={ref} className="fsm-confetti" aria-hidden="true" />
}
