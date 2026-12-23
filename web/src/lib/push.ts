// Training-day reminders: a notification from the Pi, through the browser's
// own push service.
import { getPushKey, pushSubscribe } from './api'

/** 'install': an iPhone or iPad where Gymmy isn't on the Home Screen yet; only installed apps can be notified. */
export type PushSupport = 'yes' | 'install' | 'no'

export function pushSupport(): PushSupport {
  if (typeof window === 'undefined') return 'no'
  if ('PushManager' in window && 'serviceWorker' in navigator && 'Notification' in window) return 'yes'
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  return apple && !matchMedia('(display-mode: standalone)').matches ? 'install' : 'no'
}

const bytes = (b64url: string) => Uint8Array.from(atob(b64url.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
const same = (a: ArrayBuffer | null | undefined, b: Uint8Array) => {
  const x = new Uint8Array(a ?? new ArrayBuffer(0))
  return x.length === b.length && x.every((v, i) => v === b[i])
}

/** Asks for permission and signs this device up. Call from a tap. Throws with a message to show. */
export async function subscribeDevice(): Promise<void> {
  if ((await Notification.requestPermission()) !== 'granted') {
    throw new Error('Notifications are blocked for Gymmy. Allow them in your phone’s settings, then try again.')
  }
  const reg = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, no) => setTimeout(() => no(new Error('The app is still installing. Try again in a moment.')), 8000)),
  ])
  const key = bytes((await getPushKey()).key)
  let sub = await reg.pushManager.getSubscription()
  if (sub && !same(sub.options.applicationServerKey, key)) {
    await sub.unsubscribe()
    sub = null
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
  const { endpoint, keys } = sub.toJSON()
  await pushSubscribe({ endpoint: endpoint!, keys: { p256dh: keys!.p256dh, auth: keys!.auth } })
}
