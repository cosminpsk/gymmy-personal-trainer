// @vitest-environment happy-dom
import { flushSync, mount, unmount } from 'svelte'
import { afterEach, describe, expect, it, vi } from 'vitest'
import catalog from '../../../internal/catalog/catalog.json'
import type { Exercise } from '../lib/types'
import ExerciseVisual from './ExerciseVisual.svelte'
import { resetWebGLCheck } from '../lib/webgl'

const ex = catalog.exercises.find((e) => e.id === 'kb-deadlift') as unknown as Exercise
const src = () => document.querySelector('img')?.getAttribute('src')

let app: ReturnType<typeof mount> | null = null
afterEach(() => {
  if (app) unmount(app)
  app = null
  document.body.innerHTML = ''
  resetWebGLCheck()
  vi.useRealTimers()
})

describe('ExerciseVisual', () => {
  it('steps through the key poses when the device has no WebGL', () => {
    vi.useFakeTimers()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    app = mount(ExerciseVisual, { target: document.body, props: { ex } })
    flushSync()
    expect(src()).toBe('/moves/kb-deadlift-0.webp')
    vi.advanceTimersByTime(1100)
    flushSync()
    expect(src()).toBe('/moves/kb-deadlift-1.webp')
  })

  it('shows the first pose while the 3D figure loads', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({} as never)
    app = mount(ExerciseVisual, { target: document.body, props: { ex } })
    flushSync()
    expect(src()).toBe('/moves/kb-deadlift-0.webp')
  })
})
