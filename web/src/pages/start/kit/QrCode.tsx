// QR-kod som ritas i webbläsaren (inga externa anrop).
import qrcode from 'qrcode-generator'
import { useMemo } from 'react'

export function QrCode({ text, size = 220 }: { text: string; size?: number }) {
  const cells = useMemo(() => {
    const qr = qrcode(0, 'M')
    qr.addData(text)
    qr.make()
    const n = qr.getModuleCount()
    const dark: [number, number][] = []
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) dark.push([r, c])
    return { n, dark }
  }, [text])
  return (
    <div className="g-qr">
      <svg width={size} height={size} viewBox={`0 0 ${cells.n} ${cells.n}`} shapeRendering="crispEdges" role="img" aria-label="QR-kod för att gå med">
        {cells.dark.map(([r, c]) => (
          <rect key={`${r}-${c}`} x={c} y={r} width="1" height="1" fill="#000" />
        ))}
      </svg>
    </div>
  )
}
