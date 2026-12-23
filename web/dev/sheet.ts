// Renders a grid: one row per exercise and view, one column per moment.
import catalog from '../../internal/catalog/catalog.json'
import { moveFor } from '../src/lib/moves'
import { fromExercise } from '../src/lib/muscles'
import { cycleMs } from '../src/lib/rig'
import { loadMannequin } from '../src/lib/three/mannequin'
import { makeRenderer, makeStage, STAGE_BG } from '../src/lib/three/stage'

const q = new URLSearchParams(location.search)
const ids = (q.get('ids') ?? 'kb-deadlift').split(',')
const times = (q.get('times') ?? '0,0.25,0.5,0.75').split(',').map(Number)
const views = (q.get('views') ?? 'three,side').split(',')
const CELL = Number(q.get('cell') ?? 260)
const LABEL = 22
const ANGLES: Record<string, number> = { front: 0.3, three: 1.0, side: Math.PI / 2, back: Math.PI - 0.4, top: 1.0 }

const renderer = makeRenderer(CELL)
renderer.setClearColor(STAGE_BG, 1)
const stage = makeStage()
const { scene, camera } = stage

const sheet = document.getElementById('sheet') as HTMLCanvasElement
sheet.width = CELL * times.length
sheet.height = (CELL + LABEL) * ids.length * views.length
const ctx = sheet.getContext('2d')!
ctx.fillStyle = '#171b21'
ctx.fillRect(0, 0, sheet.width, sheet.height)

const man = await loadMannequin()
const inst = man.instance(12)
scene.add(inst.root, inst.bell, inst.props)
const byId = new Map(catalog.exercises.map((e) => [e.id, e]))

let row = 0
for (const id of ids) {
  const move = moveFor(id)
  const ex = byId.get(id)
  if (!move || !ex) {
    row += views.length
    continue
  }
  const muscles = fromExercise(ex)
  const span = cycleMs(move) * (move.cyclesPerSide ?? 1) * (move.perSide ? 2 : 1)
  const { centre, dist, pitch: tilt } = stage.frame(inst, move)
  for (const view of views) {
    ctx.fillStyle = '#ebe7de'
    ctx.font = '14px system-ui'
    ctx.fillText(`${id} · ${view}`, 6, row * (CELL + LABEL) + 16)
    times.forEach((f, col) => {
      const t = f * span
      const r = inst.pose(move, t, muscles, true)
      const pitch = view === 'top' ? 1.1 : tilt
      camera.position.copy(stage.spot(inst, centre, dist, pitch, ANGLES[view] ?? 1, r.side))
      camera.lookAt(centre)
      renderer.render(scene, camera)
      const y = row * (CELL + LABEL) + LABEL
      ctx.drawImage(renderer.domElement, col * CELL, y)
      ctx.fillStyle = '#6b6250'
      ctx.fillText(`${Math.round(t)}ms e${r.effort.toFixed(1)}${r.side ? ' R' : ''}`, col * CELL + 6, y + CELL - 8)
    })
    row++
  }
}
;(window as unknown as { done: boolean }).done = true
