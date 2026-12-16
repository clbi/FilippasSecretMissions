// /demo: visar designsystemet med påhittade data, så att Claes kan godkänna
// stilen och de andra arbetsströmmarna ser vilka komponenter som finns.
import { useState } from 'react'
import { randomAvatar, type AvatarValue } from '../design/avatar'
import { ThemeProvider, themes, type Theme } from '../design/theme'
import { AvatarPicker, PlayerChip } from './AvatarPicker'
import { Button } from './Button'
import { Confetti } from './Confetti'
import { Countdown } from './Countdown'
import { Badge, Notice, ProgressBar, Spinner, Stat } from './Feedback'
import { ChoiceGroup, PinInput, TextArea, TextField } from './Form'
import { Card, Screen, Stack } from './Layout'
import { Leaderboard } from './Leaderboard'
import { TapToReveal } from './TapToReveal'

const crew: { name: string; avatar: AvatarValue; badge?: string }[] = [
  { name: 'Filippa', avatar: { color: 'pink', hat: 'crown', emoji: '🦄' }, badge: '⭐' },
  { name: 'Claes', avatar: { color: 'blue', hat: 'cap', emoji: '🚀' } },
  { name: 'Mormor', avatar: { color: 'purple', hat: 'wizard', emoji: '🐱' } },
  { name: 'Kalle', avatar: { color: 'green', hat: 'propeller', emoji: '⚽' } },
  { name: 'Moa', avatar: { color: 'yellow', hat: 'bow', emoji: '🌙' } },
  { name: 'Ebbe', avatar: { color: 'red', hat: 'antenna', emoji: '👽' } },
]

const xmasCrew = crew.map((c, i) => ({ ...c, avatar: { ...c.avatar, hat: i % 2 ? 'reindeer' : 'santa' } }))

export default function DemoPage() {
  const [theme, setTheme] = useState<Theme>('space')
  const [me, setMe] = useState<AvatarValue>(() => ({ ...randomAvatar(), hat: 'antenna' }))
  const [pin, setPin] = useState('')
  const [level, setLevel] = useState<'easy' | 'medium' | 'hard'>('medium')
  const [burst, setBurst] = useState(0)
  const [done, setDone] = useState(3)
  const players = theme === 'christmas' ? xmasCrew : crew
  const inThreeDays = new Date(Date.now() + (3 * 86400 + 5 * 3600 + 12 * 60) * 1000)

  return (
    <ThemeProvider theme={theme}>
      {burst > 0 && <Confetti burstKey={burst} />}
      <Screen
        kicker="Uppdragskontroll"
        title="Designdemo"
        aside={<PlayerChip name="Du" avatar={me} size={56} />}
      >
        <ChoiceGroup
          label="Tema"
          value={theme}
          onChange={setTheme}
          options={themes.map((t) => ({ value: t.id, label: t.label, icon: t.icon }))}
        />

        <Card title="Ditt hemliga uppdrag" icon="🕵️" glow>
          <Stack>
            <TapToReveal>Säg ordet ”rymdraket” tre gånger under middagen utan att någon märker det.</TapToReveal>
            <Button icon="✅" block large onClick={() => setDone((d) => d + 1)}>
              Jag gjorde det!
            </Button>
            <ProgressBar value={done} max={5} label="Mot målet" />
          </Stack>
        </Card>

        <Card title="Tid kvar till Krismötet" icon="⏳">
          <Countdown to={inThreeDays} label="Tid kvar till Krismötet" />
        </Card>

        <Card title="Besättningen" icon="👩‍🚀">
          <div style={{ display: 'flex', justifyContent: 'space-around', marginBottom: 16 }}>
            <Stat value={27} label="utföranden totalt" />
            <Stat value={players.length} label="deltagare" />
          </div>
          <div className="fsm-player-grid">
            {players.map((p) => (
              <PlayerChip key={p.name} {...p} />
            ))}
          </div>
        </Card>

        <Card title="Märken och meddelanden" icon="📡">
          <Stack>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Badge icon="🟢">Aktiv</Badge>
              <Badge tone="primary" icon="🔒">Låst gissning</Badge>
              <Badge tone="warning" icon="🚨">Krismöte</Badge>
              <Badge tone="danger" icon="⏰">Sista dagen</Badge>
            </div>
            <Notice>5 av 6 har tittat på sitt uppdrag.</Notice>
            <Notice tone="success">Din gissning är inskickad och låst.</Notice>
            <Notice tone="warning">Gissningen stänger i kväll klockan 20.</Notice>
            <Spinner />
          </Stack>
        </Card>

        <Card title="Krismötet: gissa Kalles uppdrag" icon="🚨">
          <Stack>
            <TextArea label="Vad tror du att Kalle ska göra?" hint="Skriv med egna ord. Gissningen låses när du skickar." placeholder="Jag tror att Kalle ska…" />
            <Button icon="🔒" block>
              Skicka och lås
            </Button>
          </Stack>
        </Card>

        <Card title="Gå med" icon="🛸">
          <Stack>
            <TextField label="Ditt namn" placeholder="T.ex. Filippa" />
            <PinInput value={pin} onChange={setPin} label="Välj en hemlig PIN-kod (4 siffror)" />
            <ChoiceGroup
              label="Svårighetsgrad"
              value={level}
              onChange={setLevel}
              options={[
                { value: 'easy', label: 'Lätt', icon: '🌱' },
                { value: 'medium', label: 'Medel', icon: '🌟' },
                { value: 'hard', label: 'Svår', icon: '🔥' },
              ]}
            />
          </Stack>
        </Card>

        <Card title="Bygg din figur" icon="🎨">
          <AvatarPicker value={me} onChange={setMe} theme={theme} takenColors={players.map((p) => p.avatar.color)} />
        </Card>

        <Card title="Knappar" icon="🕹️">
          <Stack>
            <Button icon="🚀" large block>
              Starta spelet
            </Button>
            <Button variant="secondary" icon="📤" block>
              Bjud in
            </Button>
            <Button variant="danger" icon="🚨" block>
              Avsluta gissningen
            </Button>
            <Button variant="ghost" icon="⬅️" block>
              Tillbaka
            </Button>
            <Button icon="⏳" block disabled>
              Väntar på spelledaren
            </Button>
          </Stack>
        </Card>

        <Card title="Topplista" icon="🏆">
          <Stack>
            <Leaderboard
              entries={players.slice(0, 5).map((p, i) => ({
                id: p.name,
                name: p.name,
                avatar: p.avatar,
                points: [14, 11, 9, 9, 4][i],
                place: [1, 2, 3, 3, 5][i],
              }))}
            />
            <Button icon="🎉" block onClick={() => setBurst((b) => b + 1)}>
              Fira med konfetti
            </Button>
          </Stack>
        </Card>
      </Screen>
    </ThemeProvider>
  )
}
