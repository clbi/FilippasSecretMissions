/** Text att bjuda in med. */
export function inviteText(gameName: string, url: string) {
  return `Du är inbjuden till hemliga uppdrag i "${gameName}"! 🚀 Gå med här: ${url}`
}

/** sms:-länk med färdig text. Fungerar på både iPhone och Android. */
export function smsHref(text: string) {
  return `sms:?&body=${encodeURIComponent(text)}`
}

export const canShare = () => typeof navigator !== 'undefined' && typeof navigator.share === 'function'

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

/** Länkarna från servern pekar på produktionsdomänen; i utveckling använder vi den aktuella. */
export function localUrl(url: string) {
  try {
    const u = new URL(url, window.location.origin)
    return `${window.location.origin}${u.pathname}${u.search}${u.hash}`
  } catch {
    return url
  }
}
