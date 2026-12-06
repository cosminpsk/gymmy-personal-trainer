import '@fontsource-variable/atkinson-hyperlegible-next'
import '@fontsource-variable/big-shoulders-display'
import './app.css'
import { mount } from 'svelte'
import { registerSW } from 'virtual:pwa-register'
import App from './App.svelte'

mount(App, { target: document.getElementById('app')! })

// With registerType "autoUpdate" the page reloads as soon as a new version
// is active. Browsers only look for one on navigation, and installed iOS apps
// resume without navigating, so also check whenever the app comes back to
// the foreground, and hourly while it stays open.
registerSW({
  immediate: true,
  onRegisteredSW(_url, reg) {
    if (!reg) return
    const check = () => {
      if (navigator.onLine) reg.update().catch(() => {})
    }
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') check()
    })
    setInterval(check, 60 * 60 * 1000)
  },
})
