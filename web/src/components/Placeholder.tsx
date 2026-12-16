/** Tillfällig sida tills arbetsströmmen som äger sidan har byggt den. */
export function Placeholder({ title }: { title: string }) {
  return (
    <main style={{ padding: 24, textAlign: 'center' }}>
      <h1>{title}</h1>
      <p>Byggs snart 🚀</p>
    </main>
  )
}
