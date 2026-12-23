// Dev only: draws the key poses of a move on a transparent background, all
// from one camera so they line up as a strip. See dev/stills.mjs.
import catalog from '../../internal/catalog/catalog.json'
import '@fontsource-variable/big-shoulders-display'
import { moveFor } from '../src/lib/moves'
import { fromExercise } from '../src/lib/muscles'
import { keyTimes } from '../src/lib/rig'
import { loadMannequin } from '../src/lib/three/mannequin'
import { makeRenderer, makeStage } from '../src/lib/three/stage'

const SIZE = 384
declare global {
  interface Window {
    ids: string[]
    ready?: boolean
    still(id: string): string[]
  }
}

const renderer = makeRenderer(SIZE)
renderer.setClearColor(0, 0)
await document.fonts.load("800 104px 'Big Shoulders Display Variable'")
const man = await loadMannequin()

window.ids = catalog.exercises.map((e) => e.id)
window.still = (id) => {
  const ex = catalog.exercises.find((e) => e.id === id)!
  const move = moveFor(id)
  if (!move) return []
  const stage = makeStage()
  const inst = man.instance(12)
  stage.scene.add(inst.root, inst.bell, inst.props)
  const { centre, dist, pitch } = stage.frame(inst, move)
  const out = keyTimes(move).map((t) => {
    const r = inst.pose(move, t, fromExercise(ex), true)
    stage.camera.position.copy(stage.spot(inst, centre, dist, pitch, 1, r.side))
    stage.camera.lookAt(centre)
    renderer.render(stage.scene, stage.camera)
    return renderer.domElement.toDataURL('image/webp', 0.86)
  })
  inst.dispose()
  stage.dispose()
  return out
}
window.ready = true
