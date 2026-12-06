// @vitest-environment happy-dom
import { flushSync, mount, unmount } from 'svelte'
import { afterEach, describe, expect, it, vi } from 'vitest'
import catalog from '../../../internal/catalog/catalog.json'
import type { Exercise } from '../lib/types'
import ExerciseVisual from './ExerciseVisual.svelte'
import { resetWebGLCheck } from '../lib/webgl'

const ex = catalog.exercises.find((e) => e.id === 'kb-deadlift') as unknown as Exercise

let app: ReturnType<typeof mount> | null = null
afterEach(() => {
  if (app) unmount(app)
  app = null
  document.body.innerHTML = ''
  resetWebGLCheck()
})

const chips = () => [...document.querySelectorAll('button.chip')].map((b) => b.textContent?.trim())

describe('ExerciseVisual', () => {
  it('falls back to the body map when the device has no WebGL', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    app = mount(ExerciseVisual, { target: document.body, props: { ex } })
    flushSync()
    expect(chips()).not.toContain('Movement')
    expect(document.querySelector('svg')).not.toBeNull() // the body map
  })

  it('offers the movement view when WebGL is there', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({} as never)
    app = mount(ExerciseVisual, { target: document.body, props: { ex } })
    flushSync()
    expect(chips()).toContain('Movement')
    expect(chips()).toContain('Muscles')
  })
})
