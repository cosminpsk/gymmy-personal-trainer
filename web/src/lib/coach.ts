// The coach's voice: the phone's own speech, so it works offline.
let on = true

/** Call from a tap: iOS only lets a page speak after one. */
export function unlockVoice() {
  try {
    const u = new SpeechSynthesisUtterance(' ')
    u.volume = 0
    speechSynthesis.speak(u)
  } catch {
    on = false
  }
}

export function say(text: string) {
  if (!on || typeof speechSynthesis === 'undefined') return
  try {
    speechSynthesis.cancel() // what matters now, not what was queued
    const u = new SpeechSynthesisUtterance(text)
    u.lang = 'en-US'
    u.rate = 1.05
    speechSynthesis.speak(u)
  } catch {
    /* the screen says it too */
  }
}

export function hush() {
  try {
    speechSynthesis.cancel()
  } catch {
    /* nothing to stop */
  }
}
