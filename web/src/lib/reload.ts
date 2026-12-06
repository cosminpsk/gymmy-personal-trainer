// "Reload app": drop the service worker and its caches, then load the latest
// version from the server (index.html and sw.js are served no-cache).
// localStorage is left alone: it holds entries waiting to sync and settings.

interface Deps {
  serviceWorker: { getRegistrations(): Promise<readonly { unregister(): Promise<boolean> }[]> } | undefined
  caches: { keys(): Promise<string[]>; delete(key: string): Promise<boolean> } | undefined
  reload: () => void
}

export async function hardReload(
  deps: Deps = {
    serviceWorker: navigator.serviceWorker,
    caches: globalThis.caches,
    reload: () => location.reload(),
  },
) {
  const regs = (await deps.serviceWorker?.getRegistrations()) ?? []
  await Promise.all(regs.map((r) => r.unregister()))
  const keys = (await deps.caches?.keys()) ?? []
  await Promise.all(keys.map((k) => deps.caches!.delete(k)))
  deps.reload()
}
