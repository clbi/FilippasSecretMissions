// Spelledare som inte spelar, sen deltagare, gissningen stängd i förtid och
// försök att nå hemligheter direkt via API:t från en deltagares webbläsare.
import { expect, test } from '@playwright/test'
import {
  closeAll,
  confirmClick,
  createGame,
  expectNoLeak,
  guess,
  join,
  judgeAll,
  leaderboard,
  openBrowser,
  probe,
  readMission,
  revealAll,
  type Player,
} from './support'

test('spelledaren ser inga uppdrag eller gissningar, sen deltagare får uppdrag direkt', async ({ browser }) => {
  const host = await openBrowser(browser, 'Spelledaren')
  const dani = await openBrowser(browser, 'Dani', '4444')
  const erik = await openBrowser(browser, 'Erik', '5555')
  const frida = await openBrowser(browser, 'Frida', '6666')
  const gustav = await openBrowser(browser, 'Gustav', '7777')
  const players = [dani, erik, frida]

  const code = await createGame(host, 'Hemlighetstest')
  for (const p of players) await join(p, code)
  await host.page.reload()
  await confirmClick(host.page, /Starta spelet/)
  await expect(host.page.getByText('0 av 3 har tittat på sitt uppdrag')).toBeVisible()

  const mission = new Map<Player, string>()
  for (const p of players) {
    await p.page.goto(`/spel/${code}`)
    mission.set(p, await readMission(p))
  }

  // Gustav går med efter start och får ett uppdrag direkt.
  await join(gustav, code)
  mission.set(gustav, await readMission(gustav))
  const all = [...players, gustav]
  expect(new Set(mission.values()).size).toBe(4)
  await host.page.reload()
  await expect(host.page.getByRole('heading', { name: /Deltagare \(4 av 10\)/ })).toBeVisible()
  await expect(host.page.getByText('4 av 4 har tittat på sitt uppdrag')).toBeVisible()

  // Dani och Erik gissar, Frida och Gustav hinner inte.
  const daniOnErik = 'Dani tror att Erik ska hemlis-E'
  const erikOnGustav = 'Erik tror att Gustav ska hemlis-G'
  await guess(dani, code, 'Erik', daniOnErik)
  await guess(erik, code, 'Gustav', erikOnGustav)
  // Gustav ser att man kan gissa på honom men inte vad någon gissat.
  await gustav.page.goto(`/spel/${code}/gissa`)
  await expect(gustav.page.getByRole('region', { name: 'Dani', exact: true })).toBeVisible()

  // Frida försöker nå hemligheter direkt via API:t.
  expect(await probe(frida, `/api/host/${code}`)).toBe(401)
  expect(await probe(frida, `/api/host/${code}/judging`)).toBe(401)
  expect(await probe(frida, `/api/games/${code}/reveal`)).toBe(409)
  expect(await probe(frida, `/api/host/${code}/close-guessing`, 'POST')).toBe(401)
  expect(await probe(frida, `/api/host/${code}/reveal/start`, 'POST')).toBe(401)

  const guesses = [daniOnErik, erikOnGustav]
  // Spelledaren har inte sett något uppdrag eller någon gissning under spelet.
  await host.page.reload()
  await expect(host.page.getByText('1 gissning').first()).toBeVisible()
  await expectNoLeak(host, [...mission.values(), ...guesses], 'medan gissningen är öppen')
  for (const p of all) {
    const own = p === dani ? [daniOnErik] : p === erik ? [erikOnGustav] : []
    await expectNoLeak(p, [...all.filter((q) => q !== p).map((q) => mission.get(q)!), ...guesses.filter((x) => !own.includes(x))], 'medan gissningen är öppen')
  }

  // Spelledaren stänger gissningen i förtid.
  await confirmClick(host.page, /Stäng gissningen nu/)
  await expect(host.page.getByRole('link', { name: /Bedöm gissningarna/ })).toBeVisible()
  // Nu går det inte att gissa längre.
  await frida.page.goto(`/spel/${code}/gissa`)
  await expect(frida.page.getByText(/Gissningen är stängd/)).toBeVisible()
  const dRegion = frida.page.getByRole('region', { name: 'Dani', exact: true })
  await expect(dRegion.getByText('Ingen gissning.')).toBeVisible()
  const daniId = await frida.page.evaluate(async (c) => {
    const g = await (await fetch(`/api/games/${c}`)).json()
    return g.players.find((p: { name: string }) => p.name === 'Dani').id
  }, code)
  const late = await probe(frida, `/api/games/${code}/me/guesses`, 'POST', { targetId: daniId, text: 'för sent' })
  expect(late, 'gissning efter stängning ska nekas').toBeGreaterThanOrEqual(400)

  // Spelledaren bedömer: Danis gissning rätt, Eriks fel. Ingen gissade på Dani eller Frida.
  const byName = (n: string) => all.find((p) => p.name === n)!
  await judgeAll(host, code, [
    { name: 'Dani', mission: mission.get(byName('Dani'))!, guesses: [] },
    { name: 'Erik', mission: mission.get(byName('Erik'))!, guesses: [{ from: 'Dani', text: daniOnErik, correct: true }] },
    { name: 'Frida', mission: mission.get(byName('Frida'))!, guesses: [] },
    { name: 'Gustav', mission: mission.get(byName('Gustav'))!, guesses: [{ from: 'Erik', text: erikOnGustav, correct: false }] },
  ])

  // Under bedömningen ser deltagarna fortfarande inget av de andras.
  for (const p of all) {
    const own = p === dani ? [daniOnErik] : p === erik ? [erikOnGustav] : []
    await expectNoLeak(p, [...all.filter((q) => q !== p).map((q) => mission.get(q)!), ...guesses.filter((x) => !own.includes(x))], 'under bedömningen')
  }

  // Avslöjandet på spelledarens skärm och hos Frida.
  await frida.page.goto(`/spel/${code}/avslojande`)
  await expect(frida.page.getByText('Avslöjandet har inte börjat än')).toBeVisible()
  await host.page.getByRole('button', { name: /Börja avslöjandet/ }).click()
  await expect(frida.page.getByText('4 hemliga uppdrag ska avslöjas')).toBeVisible()
  await revealAll(host, [host, frida], [
    { name: 'Dani', mission: mission.get(dani)!, notes: [], guesses: [] },
    { name: 'Erik', mission: mission.get(erik)!, notes: [], guesses: [daniOnErik] },
    { name: 'Frida', mission: mission.get(frida)!, notes: [], guesses: [] },
    { name: 'Gustav', mission: mission.get(gustav)!, notes: [], guesses: [erikOnGustav] },
  ])

  // Dani: 3 (först på Erik) + 3 (först i spelet) + 3 (smygbonus) = 9
  // Frida och Gustav: smygbonus 3. Erik: 0.
  for (const p of [host, frida]) {
    await expect(p.page.getByRole('heading', { name: /Dani vinner!/ })).toBeVisible()
    const board = await leaderboard(p)
    expect(board[0]).toEqual({ name: 'Dani', points: 9 })
    expect(new Set(board.slice(1, 3).map((r) => `${r.name} ${r.points}`))).toEqual(new Set(['Frida 3', 'Gustav 3']))
    expect(board[3]).toEqual({ name: 'Erik', points: 0 })
  }

  await closeAll([host, ...all])
})
