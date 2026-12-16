// Ett helt spel med tre deltagare i var sin webbläsare: skapa, gå med, uppdrag,
// logg, gissningar, bedömning, avslöjande och topplista. Under hela spelet
// kontrolleras att uppdrag, loggar och gissningar inte når fel webbläsare.
import { expect, test } from '@playwright/test'
import {
  closeAll,
  confirmClick,
  createGame,
  expectNoLeak,
  guess,
  join,
  joinFromForm,
  judgeAll,
  leaderboard,
  logDone,
  openBrowser,
  readMission,
  revealAll,
  type Player,
} from './support'

test('tre deltagare spelar från skapa till topplista utan att något läcker', async ({ browser }) => {
  // Alva skapar spelet, är spelledare och spelar själv med.
  const alva = await openBrowser(browser, 'Alva', '1111')
  const bo = await openBrowser(browser, 'Bo', '2222')
  const cleo = await openBrowser(browser, 'Cleo', '3333')
  const all = [alva, bo, cleo]
  const others = (p: Player) => all.filter((q) => q !== p)

  // --- Skapa och gå med ---
  const code = await createGame(alva, 'Julveckan e2e')
  await alva.page.getByRole('link', { name: 'Gå med i spelet' }).click()
  await expect(alva.page.getByText(/Du är spelledare och går med som deltagare/)).toBeVisible()
  await joinFromForm(alva)
  await join(bo, code)
  await join(cleo, code)

  // Alla väntar i lobbyn på sina startsidor.
  for (const p of all) {
    await p.page.goto(`/spel/${code}`)
    await expect(p.page.getByRole('heading', { name: /Väntar på start/ })).toBeVisible()
    await expect(p.page.getByText('3 av 10 är med')).toBeVisible()
  }

  // --- Starta ---
  await alva.page.goto(`/h/${code}`)
  await expect(alva.page.getByRole('heading', { name: /Deltagare \(3 av 10\)/ })).toBeVisible()
  await confirmClick(alva.page, /Starta spelet/)
  await expect(alva.page.getByText('0 av 3 har tittat på sitt uppdrag')).toBeVisible()

  // Bo och Cleo har inte laddat om: startsidan ska byta fas via SSE.
  for (const p of [bo, cleo]) await expect(p.page.getByRole('heading', { name: /Mitt hemliga uppdrag/ })).toBeVisible()
  await alva.page.getByRole('link', { name: /Till mitt eget uppdrag/ }).click()

  // --- Uppdrag ---
  const mission = new Map<Player, string>()
  for (const p of all) mission.set(p, await readMission(p))
  expect(new Set(mission.values()).size, 'alla ska ha olika uppdrag').toBe(3)

  // Spelledaren ser att alla tittat, men inte vad.
  await alva.page.goto(`/h/${code}`)
  await expect(alva.page.getByText('3 av 3 har tittat på sitt uppdrag')).toBeVisible()
  await alva.page.goto(`/spel/${code}`)

  // --- Logga ---
  const note = new Map<Player, string>()
  for (const p of all) {
    note.set(p, `Hemlig logg från ${p.name} 🤫`)
    await logDone(p, note.get(p)!)
  }

  // Inspelningen fungerar: var och en har fått sitt eget uppdrag och sin egen logg.
  for (const p of all) {
    expect((await p.rec.find([mission.get(p)!])).length, `${p.name} har sett sitt uppdrag`).toBeGreaterThan(0)
    expect((await p.rec.find([note.get(p)!])).length, `${p.name} har sett sin logg`).toBeGreaterThan(0)
  }

  // Ingen har fått någon annans uppdrag eller logg.
  for (const p of all) {
    const secrets = others(p).flatMap((q) => [mission.get(q)!, note.get(q)!])
    await expectNoLeak(p, secrets, 'under spelet')
  }

  // --- Gissa ---
  // Texterna är unika markörer; spelledaren bestämmer Rätt eller Fel nedan.
  const g = (from: Player, to: Player) => `${from.name} tror att ${to.name} ska göra hemlis nr ${from.pin}${to.pin}`
  const plan: { from: Player; to: Player; correct: boolean }[] = [
    { from: bo, to: alva, correct: true }, // först rätt på Alva +3, först i spelet +3
    { from: cleo, to: alva, correct: true }, // tvåa på Alva +2
    { from: alva, to: bo, correct: false },
    { from: cleo, to: bo, correct: true }, // först rätt på Bo +3
    { from: alva, to: cleo, correct: false },
    { from: bo, to: cleo, correct: false }, // ingen rätt på Cleo: smygbonus +3
  ]
  for (const { from, to } of plan) {
    await guess(from, code, to.name, g(from, to))
    // Ingen annan än den som gissade har sett gissningen.
    for (const p of others(from)) await expectNoLeak(p, [g(from, to)], 'medan gissningen är öppen')
  }

  // Alla har gissat på alla: gissningen stängs av sig själv.
  for (const p of all) {
    await p.page.goto(`/spel/${code}`)
    await expect(p.page.getByRole('heading', { name: /Spelledaren bedömer/ })).toBeVisible()
  }

  // Fortfarande inga andras uppdrag, loggar eller gissningar hos någon.
  for (const p of all) {
    const secrets = others(p).flatMap((q) => [
      mission.get(q)!,
      note.get(q)!,
      ...plan.filter((x) => x.from === q).map((x) => g(x.from, x.to)),
    ])
    await expectNoLeak(p, secrets, 'när gissningen stängts')
  }

  // --- Bedöm ---
  await judgeAll(
    alva,
    code,
    all.map((t) => ({
      name: t.name,
      mission: mission.get(t)!,
      guesses: plan.filter((x) => x.to === t).map((x) => ({ from: x.from.name, text: g(x.from, x.to), correct: x.correct })),
    })),
  )

  // Bedömningen har inte läckt något till de andra deltagarna.
  for (const p of [bo, cleo]) {
    const secrets = others(p).flatMap((q) => [
      mission.get(q)!,
      note.get(q)!,
      ...plan.filter((x) => x.from === q).map((x) => g(x.from, x.to)),
    ])
    await expectNoLeak(p, secrets, 'under bedömningen')
  }

  // --- Avslöjande ---
  for (const p of [bo, cleo]) await p.page.goto(`/spel/${code}/avslojande`)
  await alva.page.getByRole('button', { name: /Börja avslöjandet/ }).click()
  await expect(alva.page).toHaveURL(new RegExp(`/spel/${code}/avslojande$`))
  for (const p of all) await expect(p.page.getByText('3 hemliga uppdrag ska avslöjas')).toBeVisible()
  await revealAll(
    alva,
    all,
    all.map((t) => ({
      name: t.name,
      mission: mission.get(t)!,
      notes: [note.get(t)!],
      guesses: plan.filter((x) => x.to === t).map((x) => g(x.from, x.to)),
    })),
  )

  // --- Topplista ---
  // Cleo: 2 (tvåa på Alva) + 3 (först på Bo) + 3 (smygbonus) = 8
  // Bo:   3 (först på Alva) + 3 (först i spelet) = 6
  // Alva: 0
  for (const p of all) {
    await expect(p.page.getByRole('heading', { name: /Cleo vinner!/ })).toBeVisible()
    expect(await leaderboard(p)).toEqual([
      { name: 'Cleo', points: 8 },
      { name: 'Bo', points: 6 },
      { name: 'Alva', points: 0 },
    ])
  }

  // Realtid gick via SSE till alla webbläsare.
  for (const p of all) expect(await p.rec.count('SSE'), `${p.name} fick SSE-händelser`).toBeGreaterThan(0)

  await closeAll(all)
})
