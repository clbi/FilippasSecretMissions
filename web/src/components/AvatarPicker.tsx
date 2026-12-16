import { avatarColors, avatarEmojis, avatarHats, type AvatarValue } from '../design/avatar'
import type { Theme } from '../design/theme'
import { Avatar } from './Avatar'
import { ChoiceGroup } from './Form'
import './components.css'

/** Välj figur: färg, hatt och emoji, med förhandsvisning. */
export function AvatarPicker({
  value,
  onChange,
  theme = 'space',
  takenColors = [],
}: {
  value: AvatarValue
  onChange: (v: AvatarValue) => void
  theme?: Theme
  /** Färger som andra deltagare redan valt. De går fortfarande att välja men markeras. */
  takenColors?: string[]
}) {
  const hats = avatarHats.filter((h) => theme === 'christmas' || !h.christmasOnly)
  return (
    <div className="fsm-avatar-picker">
      <div className="fsm-avatar-picker__preview">
        <Avatar avatar={value} size={140} bob />
      </div>

      <div className="fsm-field">
        <span className="fsm-field__label" id="fsm-color-label">
          🎨 Färg
        </span>
        <div className="fsm-swatches" role="radiogroup" aria-labelledby="fsm-color-label">
          {avatarColors.map((c) => (
            <button
              key={c.id}
              type="button"
              role="radio"
              aria-checked={value.color === c.id}
              aria-label={c.label + (takenColors.includes(c.id) ? ' (redan vald av någon)' : '')}
              className="fsm-swatch"
              style={{ background: c.main, opacity: takenColors.includes(c.id) && value.color !== c.id ? 0.4 : 1 }}
              onClick={() => onChange({ ...value, color: c.id })}
            />
          ))}
        </div>
      </div>

      <ChoiceGroup
        label="🎩 Hatt"
        value={value.hat ?? 'none'}
        onChange={(hat) => onChange({ ...value, hat })}
        options={hats.map((h) => ({
          value: h.id,
          label: h.label,
          icon: <Avatar avatar={{ color: value.color, hat: h.id }} size={36} />,
        }))}
      />

      <div className="fsm-field">
        <span className="fsm-field__label" id="fsm-emoji-label">
          ✨ Märke på bröstet
        </span>
        <div className="fsm-emoji-grid" role="radiogroup" aria-labelledby="fsm-emoji-label">
          {avatarEmojis.map((e) => (
            <button
              key={e}
              type="button"
              role="radio"
              aria-checked={value.emoji === e}
              aria-label={e}
              className="fsm-choice__option"
              onClick={() => onChange({ ...value, emoji: e })}
            >
              {e}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

/** Figur med namn under, för lobbyn och listor. */
export function PlayerChip({ name, avatar, size = 64, badge }: { name: string; avatar: AvatarValue; size?: number; badge?: string }) {
  return (
    <span className="fsm-player-chip">
      <Avatar avatar={avatar} size={size} />
      <span>
        {name}
        {badge && <span aria-label={badge}> {badge}</span>}
      </span>
    </span>
  )
}
