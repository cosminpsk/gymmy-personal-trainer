// Timers are computed from end timestamps, never from ticks, so a phone that
// was locked or a tab that slept still shows the right time when it wakes.

/** Seconds left until endAt (ms epoch), rounded up, never negative. */
export function remaining(endAt: number, now = Date.now()): number {
  return Math.max(0, Math.ceil((endAt - now) / 1000))
}

let ctx: AudioContext | null = null

/** Creates/resumes the audio context; call from a tap so iOS allows sound. */
export function unlockAudio() {
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
  } catch {
    ctx = null
  }
}

/** A short tone: 'tick' for the last seconds, 'done' when time is up. */
export function beep(kind: 'tick' | 'done' = 'done') {
  if (!ctx) return
  try {
    const t = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = kind === 'done' ? 880 : 660
    const len = kind === 'done' ? 0.45 : 0.12
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.exponentialRampToValueAtTime(0.35, t + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + len)
    osc.connect(gain).connect(ctx.destination)
    osc.start(t)
    osc.stop(t + len + 0.05)
  } catch {
    /* sound is a nicety */
  }
}

export function buzz(pattern: number | number[] = [200, 80, 200]) {
  try {
    navigator.vibrate?.(pattern)
  } catch {
    /* not supported (iOS) */
  }
}

/** Keeps the screen on; re-acquires after the page comes back. Returns release. */
export function keepAwake(): () => void {
  let lock: WakeLockSentinel | null = null
  let released = false
  const acquire = async () => {
    if (released || document.visibilityState !== 'visible' || !('wakeLock' in navigator)) return
    try {
      lock = await navigator.wakeLock.request('screen')
    } catch {
      lock = null
    }
  }
  const onVisible = () => void acquire()
  document.addEventListener('visibilitychange', onVisible)
  void acquire()
  return () => {
    released = true
    document.removeEventListener('visibilitychange', onVisible)
    void lock?.release().catch(() => {})
  }
}
