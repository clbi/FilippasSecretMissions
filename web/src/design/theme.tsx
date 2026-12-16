// Temaväxling: rymd (standard) eller jul. Temat sätts som data-theme på <html>
// så att alla CSS-variabler i tokens.css byter värde.
import { useEffect, type ReactNode } from 'react'
import { Snowfall } from '../components/Snowfall'

export type Theme = 'space' | 'christmas'

export const themes: { id: Theme; label: string; icon: string }[] = [
  { id: 'space', label: 'Rymd', icon: '🚀' },
  { id: 'christmas', label: 'Jul', icon: '🎄' },
]

const themeColor: Record<Theme, string> = {
  space: '#0b1033',
  christmas: '#0c2a1f',
}

/** Sätter temat på hela sidan. Kan anropas utanför React. */
export function applyTheme(theme: Theme) {
  const root = document.documentElement
  root.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', themeColor[theme])
}

/** Hook: sätter temat medan komponenten är monterad. */
export function useTheme(theme: Theme | undefined) {
  useEffect(() => {
    applyTheme(theme ?? 'space')
  }, [theme])
}

/**
 * Lägg runt en sida när spelets tema är känt:
 * <ThemeProvider theme={game.theme}>…</ThemeProvider>
 * I jultemat faller det snö i bakgrunden.
 */
export function ThemeProvider({ theme, children }: { theme?: Theme; children: ReactNode }) {
  useTheme(theme)
  return (
    <>
      {theme === 'christmas' && <Snowfall />}
      {children}
    </>
  )
}
