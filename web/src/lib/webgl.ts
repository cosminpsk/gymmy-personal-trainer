// Whether this device can draw the 3D figure. Checked once, cheaply, without
// loading three.js.
let known: boolean | null = null

export function hasWebGL(): boolean {
  if (known !== null) return known
  try {
    const c = document.createElement('canvas')
    known = !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    known = false
  }
  return known
}

/** Tests only: forget the cached answer. */
export function resetWebGLCheck() {
  known = null
}
