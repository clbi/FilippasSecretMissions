import { useCallback, useState } from 'react'
import { Intro } from './Intro'
import { Phone } from './Phone'

const seenKey = 'fsm.mordgata.introSedd'

/** /mordgata: introt första gången, sedan offrets telefon. */
export default function MysteryPage() {
  const [intro, setIntro] = useState(() => localStorage.getItem(seenKey) !== '1')
  const done = useCallback(() => {
    localStorage.setItem(seenKey, '1')
    setIntro(false)
  }, [])
  return intro ? <Intro onDone={done} /> : <Phone onReplayIntro={() => setIntro(true)} />
}
