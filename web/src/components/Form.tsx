import { useId, useRef, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react'
import './components.css'

type FieldProps = { label: ReactNode; hint?: ReactNode; error?: ReactNode }

export function TextField({ label, hint, error, id, className, ...rest }: FieldProps & InputHTMLAttributes<HTMLInputElement>) {
  const auto = useId()
  const inputId = id ?? auto
  return (
    <div className="fsm-field">
      <label className="fsm-field__label" htmlFor={inputId}>
        {label}
      </label>
      <input
        id={inputId}
        className={['fsm-input', className].filter(Boolean).join(' ')}
        aria-invalid={error ? true : undefined}
        aria-describedby={hint || error ? `${inputId}-desc` : undefined}
        {...rest}
      />
      {(hint || error) && (
        <span id={`${inputId}-desc`} className={error ? 'fsm-field__error' : 'fsm-field__hint'}>
          {error ?? hint}
        </span>
      )}
    </div>
  )
}

export function TextArea({ label, hint, error, id, className, ...rest }: FieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const auto = useId()
  const inputId = id ?? auto
  return (
    <div className="fsm-field">
      <label className="fsm-field__label" htmlFor={inputId}>
        {label}
      </label>
      <textarea
        id={inputId}
        className={['fsm-input', className].filter(Boolean).join(' ')}
        aria-invalid={error ? true : undefined}
        aria-describedby={hint || error ? `${inputId}-desc` : undefined}
        {...rest}
      />
      {(hint || error) && (
        <span id={`${inputId}-desc`} className={error ? 'fsm-field__error' : 'fsm-field__hint'}>
          {error ?? hint}
        </span>
      )}
    </div>
  )
}

/** Fyra rutor för en 4-siffrig PIN. Hoppar automatiskt till nästa ruta. */
export function PinInput({
  value,
  onChange,
  label = 'PIN-kod',
  length = 4,
  error,
}: {
  value: string
  onChange: (pin: string) => void
  label?: string
  length?: number
  error?: ReactNode
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([])
  const digits = Array.from({ length }, (_, i) => value[i] ?? '')

  const set = (i: number, d: string) => {
    const next = digits.slice()
    next[i] = d
    onChange(next.join('').slice(0, length))
  }

  return (
    <fieldset className="fsm-field" style={{ border: 0, padding: 0, margin: 0 }}>
      <legend className="fsm-field__label" style={{ marginBottom: 8 }}>
        {label}
      </legend>
      <div className="fsm-pin">
        {digits.map((d, i) => (
          <input
            key={i}
            ref={(el) => {
              refs.current[i] = el
            }}
            className="fsm-input fsm-pin__digit"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="off"
            maxLength={1}
            aria-label={`Siffra ${i + 1} av ${length}`}
            value={d}
            onChange={(e) => {
              const pasted = e.target.value.replace(/\D/g, '')
              if (pasted.length > 1) {
                onChange(pasted.slice(0, length))
                refs.current[Math.min(pasted.length, length) - 1]?.focus()
                return
              }
              set(i, pasted)
              if (pasted && i < length - 1) refs.current[i + 1]?.focus()
            }}
            onKeyDown={(e) => {
              if (e.key === 'Backspace' && !d && i > 0) refs.current[i - 1]?.focus()
            }}
          />
        ))}
      </div>
      {error && <span className="fsm-field__error">{error}</span>}
    </fieldset>
  )
}

/** Ett val bland några få alternativ, som stora knappar med ikon (radiogrupp). */
export function ChoiceGroup<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: ReactNode
  options: { value: T; label: string; icon?: ReactNode }[]
  value: T
  onChange: (v: T) => void
}) {
  const labelId = useId()
  return (
    <div className="fsm-field">
      <span className="fsm-field__label" id={labelId}>
        {label}
      </span>
      <div className="fsm-choice" role="radiogroup" aria-labelledby={labelId}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={o.value === value}
            className="fsm-choice__option"
            onClick={() => onChange(o.value)}
          >
            {o.icon && (
              <span className="fsm-choice__icon" aria-hidden="true">
                {o.icon}
              </span>
            )}
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}
