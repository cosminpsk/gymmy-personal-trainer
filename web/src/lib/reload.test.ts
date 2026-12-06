import { describe, expect, it, vi } from 'vitest'
import { hardReload } from './reload'

describe('hardReload', () => {
  it('unregisters every service worker and deletes every cache before reloading', async () => {
    const log: string[] = []
    const reg = (name: string) => ({ unregister: vi.fn(async () => (log.push(`unregister ${name}`), true)) })
    const names = ['workbox-precache-v2', 'api', 'api-search']
    await hardReload({
      serviceWorker: { getRegistrations: async () => [reg('a'), reg('b')] },
      caches: { keys: async () => names, delete: vi.fn(async (k: string) => (log.push(`delete ${k}`), true)) },
      reload: () => log.push('reload'),
    })
    expect(log.slice(0, 2).sort()).toEqual(['unregister a', 'unregister b'])
    expect(log.slice(2, 5).sort()).toEqual(['delete api', 'delete api-search', 'delete workbox-precache-v2'])
    expect(log.at(-1)).toBe('reload')
    expect(log).toHaveLength(6)
  })

  it('still reloads where service workers or caches are unavailable', async () => {
    const reload = vi.fn()
    await hardReload({ serviceWorker: undefined, caches: undefined, reload })
    expect(reload).toHaveBeenCalledOnce()
  })
})
