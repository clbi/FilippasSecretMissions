// Konfetti på en canvas över hela skärmen. Stannar av sig själv.
import { useEffect, useRef } from 'react'

const palette = ['#ffd23f', '#ff4d5e', '#2de2e6', '#a259ff', '#2ecc71', '#ff9f1c', '#f4f6ff']

export function Confetti({ durationMs }: { durationMs: number }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas || durationMs <= 0) return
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

    const W = () => canvas.width
    const H = () => canvas.height
    const pieces = Array.from({ length: 220 }, (_, i) => ({
      x: Math.random() * W(),
      y: -Math.random() * H() * (i < 120 ? 0.3 : 1.2),
      vx: (Math.random() - 0.5) * 3 * dpr,
      vy: (2 + Math.random() * 3) * dpr,
      w: (6 + Math.random() * 8) * dpr,
      h: (8 + Math.random() * 10) * dpr,
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.3,
      color: palette[i % palette.length],
      wobble: Math.random() * Math.PI * 2,
    }))

    const start = performance.now()
    let raf = 0
    const tick = (now: number) => {
      const t = now - start
      ctx.clearRect(0, 0, W(), H())
      const spawning = t < durationMs
      let alive = 0
      for (const p of pieces) {
        p.wobble += 0.08
        p.x += p.vx + Math.sin(p.wobble) * dpr
        p.y += p.vy
        p.rot += p.vr
        if (p.y > H() + 20) {
          if (!spawning) continue
          p.y = -20
          p.x = Math.random() * W()
        }
        alive++
        ctx.save()
        ctx.translate(p.x, p.y)
        ctx.rotate(p.rot)
        ctx.fillStyle = p.color
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.wobble)))
        ctx.restore()
      }
      if (alive > 0) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
    }
  }, [durationMs])

  return <canvas ref={ref} className="h-confetti" aria-hidden="true" />
}
