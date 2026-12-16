// Hjälpare för helhetstesterna: en webbläsare per deltagare som spelar in allt
// som servern skickar till den (API-svar och SSE-händelser), så att testerna kan
// kontrollera att inget hemligt når fel webbläsare (ADR 0003).
import { expect, type Browser, type BrowserContext, type Page } from '@playwright/test'

type Received = { source: string; text: string }

/**
 * Allt en webbläsare har fått från servern, som läsbar text. Spelas in inne i
 * sidan (fetch och EventSource lindas in), så att det är exakt det appens kod
 * får se.
 */
export class Recorder {
  private received: Received[] = []

  constructor(private context: BrowserContext) {}

  /** Lägger till ett svar. JSON packas upp så att åäö och citattecken jämförs som text. */
  add(source: string, body: string) {
    let text = body
    try {
      text = strings(JSON.parse(body)).join('\n')
    } catch {
      /* inte JSON */
    }
    this.received.push({ source, text })
  }

  /** Väntar tills sidorna har skickat över allt de tagit emot. */
  async settle() {
    for (const page of this.context.pages()) {
      const stuck = await page
        .evaluate(async () => {
          const pending = (window as unknown as { __fsmPending: Map<Promise<unknown>, string> }).__fsmPending
          if (!pending) return []
          const timeout = new Promise((r) => setTimeout(r, 10_000))
          await Promise.race([Promise.all(pending.keys()), timeout])
          return [...pending.values()]
        })
        .catch(() => [] as string[]) // sidan stängdes eller bytte adress
      expect(stuck, 'svar som aldrig blev färdiglästa').toEqual([])
    }
  }

  /** Var (i vilka svar) någon av texterna förekommer. */
  async find(secrets: string[]): Promise<string[]> {
    await this.settle()
    const hits: string[] = []
    for (const r of this.received)
      for (const s of secrets) if (r.text.includes(s)) hits.push(`${r.source}: ”${s}”`)
    return hits
  }

  /** Antal inspelade svar vars källa börjar med prefix, t.ex. "SSE". */
  async count(prefix = '') {
    await this.settle()
    return this.received.filter((r) => r.source.startsWith(prefix)).length
  }
}

function strings(v: unknown): string[] {
  if (typeof v === 'string') return [v]
  if (Array.isArray(v)) return v.flatMap(strings)
  if (v && typeof v === 'object') return Object.values(v).flatMap(strings)
  return []
}

export type Player = {
  name: string
  pin: string
  context: BrowserContext
  page: Page
  rec: Recorder
  /** Ohanterade JavaScript-fel i sidan. */
  errors: string[]
}

/** En egen webbläsare (egna cookies och localStorage) för en deltagare. */
export async function openBrowser(browser: Browser, name: string, pin = '1234'): Promise<Player> {
  const context = await browser.newContext()
  const rec = new Recorder(context)
  await context.exposeBinding('__fsmRecord', (_src, source: string, body: string) => rec.add(source, body))
  await context.addInitScript(() => {
    const w = window as unknown as { __fsmRecord: (s: string, b: string) => Promise<void>; __fsmPending: Map<Promise<unknown>, string> }
    const pending = (w.__fsmPending = new Map())
    const track = (p: Promise<unknown>, label: string) => {
      pending.set(p, label)
      p.finally(() => pending.delete(p))
    }
    // Alla API-svar som appen hämtar.
    const origFetch = window.fetch.bind(window)
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const res = await origFetch(input, init)
      const url = new URL(res.url || String(input), location.href)
      const source = `${init?.method ?? 'GET'} ${url.pathname}`
      track(res.clone().text().then((body) => w.__fsmRecord(source, body)), source)
      return res
    }
    // SSE-händelser.
    const Orig = window.EventSource
    window.EventSource = class extends Orig {
      constructor(url: string | URL, init?: EventSourceInit) {
        super(url, init)
        const forward = (e: Event) => track(w.__fsmRecord(`SSE ${e.type}`, String((e as MessageEvent).data)), `SSE ${e.type}`)
        for (const t of ['message', 'phase', 'players', 'stats', 'reveal']) this.addEventListener(t, forward)
      }
    }
  })
  const page = await context.newPage()
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  return { name, pin, context, page, rec, errors }
}

/** Fyller i namn, PIN och trycker Gå med på /g/KOD (sidan ska redan vara öppen). */
export async function joinFromForm(p: Player) {
  const { page } = p
  await page.getByLabel('Ditt namn').fill(p.name)
  for (let i = 0; i < 4; i++) await page.getByLabel(`Siffra ${i + 1} av 4`).fill(p.pin[i])
  await page.getByRole('button', { name: /Gå med$/ }).click()
  await expect(page.getByRole('heading', { name: /Du är med!/ })).toBeVisible()
  await page.getByRole('button', { name: /Till mitt uppdrag/ }).click()
  await expect(page.getByRole('heading', { name: `Hej ${p.name}!` })).toBeVisible()
}

export async function join(p: Player, code: string) {
  await p.page.goto(`/g/${code}`)
  await joinFromForm(p)
}

/** Skapar ett spel och returnerar spelkoden. Sidan står sedan på spelledarvyn. */
export async function createGame(host: Player, name: string): Promise<string> {
  const { page } = host
  await page.goto('/ny')
  await page.getByLabel('Vad heter spelet?').fill(name)
  await page.getByRole('button', { name: /Skapa spelet/ }).click()
  await expect(page).toHaveURL(/\/h\/[A-Z0-9]{6}$/)
  const code = page.url().split('/').pop()!
  await expect(page.getByRole('heading', { name: new RegExp(name) })).toBeVisible()
  return code
}

/** Trycker på en knapp som kräver två tryck ("Säker? Tryck igen ..."). */
export async function confirmClick(page: Page, name: RegExp) {
  await page.getByRole('button', { name }).click()
  await page.getByRole('button', { name: /Säker\?/ }).click()
}

/** Visar uppdraget bakom "Tryck för att visa" och returnerar texten. */
export async function readMission(p: Player): Promise<string> {
  const { page } = p
  await page.getByRole('button', { name: /Tryck för att visa/ }).click()
  const text = page.locator('.g-mission')
  await expect(text).toBeVisible()
  const mission = (await text.textContent())!.trim()
  expect(mission.length).toBeGreaterThan(3)
  // Dölj igen
  await page.getByRole('button', { name: /Tryck för att dölja/ }).click()
  await expect(text).toBeHidden()
  return mission
}

export async function logDone(p: Player, note: string) {
  const { page } = p
  await page.getByLabel('Anteckning (valfri)').fill(note)
  await page.getByRole('button', { name: /Jag gjorde det!/ }).last().click()
  await expect(page.getByRole('list', { name: 'Min logg' })).toContainText(note)
}

/** Lämnar en låst gissning på målpersonen från gissningssidan. */
export async function guess(p: Player, code: string, target: string, text: string) {
  const { page } = p
  if (!page.url().endsWith(`/spel/${code}/gissa`)) await page.goto(`/spel/${code}/gissa`)
  const card = page.getByRole('region', { name: target, exact: true })
  await card.getByLabel(`Jag tror att ${target} ska…`).fill(text)
  await card.getByRole('button', { name: /Skicka gissning/ }).click()
  await card.getByRole('button', { name: /Lås gissningen/ }).click()
  await expect(card.getByText('Gissning inlämnad')).toBeVisible()
}

/** Kontrollerar att ingen av hemligheterna har nått webbläsaren. */
export async function expectNoLeak(p: Player, secrets: string[], when: string) {
  const hits = await p.rec.find(secrets)
  expect(hits, `${p.name}s webbläsare fick något hemligt ${when}`).toEqual([])
}

/** Anropar API:t inifrån deltagarens webbläsare (med dess cookies) och returnerar status. */
export async function probe(p: Player, path: string, method = 'GET', body?: unknown): Promise<number> {
  return p.page.evaluate(
    async ({ path, method, body }) => {
      const res = await fetch(path, {
        method,
        headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
      return res.status
    },
    { path, method, body },
  )
}

/**
 * Spelledaren bedömer alla gissningar på /h/KOD/bedom. verdict(text) säger om en
 * gissning är rätt. Returnerar namnen i den ordning sidan visade dem.
 */
export async function judgeAll(
  host: Player,
  code: string,
  expected: { name: string; mission: string; guesses: { from: string; text: string; correct: boolean }[] }[],
) {
  const { page } = host
  await page.goto(`/h/${code}/bedom`)
  for (let i = 0; i < expected.length; i++) {
    const region = page.getByRole('region', { name: /^Bedöm / })
    await expect(region.getByText(`Deltagare ${i + 1} av ${expected.length}`)).toBeVisible()
    const heading = await region.locator('.h-name').first().textContent()
    const target = expected.find((t) => heading === `${t.name} hade uppdraget:`)
    expect(target, `okänd deltagare i bedömningen: ${heading}`).toBeTruthy()
    await expect(region.locator('.h-mission')).toHaveText(target!.mission)
    if (target!.guesses.length === 0) await expect(region.getByText(`Ingen gissade på ${target!.name}.`)).toBeVisible()
    for (const x of target!.guesses) {
      await expect(region.getByText(`”${x.text}”`)).toBeVisible()
      const group = region.getByRole('group', { name: `Bedöm ${x.from}s gissning` })
      const button = group.getByRole('button', { name: x.correct ? /Rätt/ : /Fel/ })
      await button.click()
      await expect(button).toHaveAttribute('aria-pressed', 'true')
    }
    await region.getByRole('button', { name: /Nästa →|Klar →/ }).click()
  }
  await expect(page.getByRole('heading', { name: 'Allt är bedömt!' })).toBeVisible()
}

/**
 * Spelledaren stegar igenom avslöjandet; alla skärmar ska visa samma kort med
 * uppdrag, logg och gissningar. Slutar på topplistan.
 */
export async function revealAll(
  host: Player,
  screens: Player[],
  entries: { name: string; mission: string; notes: string[]; guesses: string[] }[],
) {
  const seen = new Set<string>()
  for (let i = 0; i < entries.length; i++) {
    await host.page.getByRole('button', { name: i === 0 ? /Visa första/ : /Visa nästa/ }).click()
    for (const p of screens) await expect(p.page.getByLabel(`${i + 1} av ${entries.length} avslöjade`)).toBeVisible()
    const label = await host.page.getByRole('article', { name: /s uppdrag$/ }).getAttribute('aria-label')
    const entry = entries.find((e) => label === `${e.name}s uppdrag`)
    expect(entry, `okänt kort: ${label}`).toBeTruthy()
    seen.add(entry!.name)
    for (const p of screens) {
      const card = p.page.getByRole('article', { name: `${entry!.name}s uppdrag` })
      await expect(card.locator('.h-mission')).toHaveText(entry!.mission)
      for (const n of entry!.notes) await expect(card).toContainText(n)
      for (const t of entry!.guesses) await expect(card.getByText(`”${t}”`)).toBeVisible()
      if (entry!.guesses.length === 0) await expect(card.getByText(`Ingen gissade på ${entry!.name}.`)).toBeVisible()
    }
  }
  expect(seen.size).toBe(entries.length)
  await host.page.getByRole('button', { name: /Visa topplistan/ }).click()
}

/** Topplistan i ordning: namn och poäng. */
export async function leaderboard(p: Player): Promise<{ name: string; points: number }[]> {
  const rows = p.page.getByRole('list', { name: 'Topplista' }).getByRole('listitem')
  await expect(rows.first()).toBeVisible()
  const out: { name: string; points: number }[] = []
  for (const row of await rows.all()) {
    out.push({
      name: (await row.locator('.fsm-leaderboard__name').textContent())!.trim(),
      points: Number((await row.locator('.fsm-leaderboard__points').textContent())!.match(/\d+/)![0]),
    })
  }
  return out
}

/** Avslutar: inga JavaScript-fel i någon webbläsare, och stänger dem. */
export async function closeAll(players: Player[]) {
  for (const p of players) {
    expect(p.errors, `JavaScript-fel hos ${p.name}`).toEqual([])
    await p.context.close()
  }
}
