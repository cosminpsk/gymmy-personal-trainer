// Renders a grid: one row per exercise and view, one column per moment.
import * as THREE from 'three'
import catalog from '../../internal/catalog/catalog.json'
import { moveFor } from '../src/lib/moves'
import { fromExercise } from '../src/lib/muscles'
import { cycleMs } from '../src/lib/rig'
import { loadMannequin } from '../src/lib/three/mannequin'

const q = new URLSearchParams(location.search)
const ids = (q.get('ids') ?? 'kb-deadlift').split(',')
const times = (q.get('times') ?? '0,0.25,0.5,0.75').split(',').map(Number)
const views = (q.get('views') ?? 'three,side').split(',')
const CELL = Number(q.get('cell') ?? 260)
const LABEL = 22
const ANGLES: Record<string, number> = { front: 0.3, three: 1.0, side: Math.PI / 2, back: Math.PI - 0.4, top: 1.0 }

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
renderer.setSize(CELL, CELL)
renderer.shadowMap.enabled = true
renderer.outputColorSpace = THREE.SRGBColorSpace
renderer.toneMapping = THREE.ACESFilmicToneMapping
const scene = new THREE.Scene()
scene.background = new THREE.Color('#222831')
scene.add(new THREE.HemisphereLight('#dfe6f0', '#2a2f36', 1.3))
const sun = new THREE.DirectionalLight('#ffffff', 2.4)
sun.castShadow = true
sun.shadow.mapSize.set(1024, 1024)
scene.add(sun, sun.target)
const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshStandardMaterial({ color: '#39414c' }))
floor.rotation.x = -Math.PI / 2
floor.receiveShadow = true
scene.add(floor)
const grid = new THREE.GridHelper(10, 40, '#4b5461', '#2f3742')
grid.position.y = 0.002
scene.add(grid)
const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 40)

const sheet = document.getElementById('sheet') as HTMLCanvasElement
sheet.width = CELL * times.length
sheet.height = (CELL + LABEL) * ids.length * views.length
const ctx = sheet.getContext('2d')!
ctx.fillStyle = '#171b21'
ctx.fillRect(0, 0, sheet.width, sheet.height)

const man = await loadMannequin()
const inst = man.instance()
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
  const box = new THREE.Box3()
  for (let i = 0; i < 12; i++) {
    inst.pose(move, (i / 12) * span, {}, false)
    for (const n of ['head', 'handl', 'handr', 'footl', 'footr', 'pelvis']) box.expandByPoint(inst.root.getObjectByName(n)!.getWorldPosition(new THREE.Vector3()))
  }
  const centre = box.getCenter(new THREE.Vector3())
  const size = box.getSize(new THREE.Vector3())
  const dist = Math.max(size.x, size.y, size.z, inst.height * 0.9) * 2.3
  sun.target.position.copy(centre)
  sun.position.copy(centre).add(new THREE.Vector3(2, 4.5, 3))
  for (const view of views) {
    ctx.fillStyle = '#ebe7de'
    ctx.font = '14px system-ui'
    ctx.fillText(`${id} · ${view}`, 6, row * (CELL + LABEL) + 16)
    times.forEach((f, col) => {
      const t = f * span
      const r = inst.pose(move, t, muscles, true)
      const { fwd, left } = inst.facing
      const toward = r.side ? left.clone().negate() : left
      const ang = ANGLES[view] ?? 1
      const pitch = view === 'top' ? 1.1 : THREE.MathUtils.degToRad(move.camera?.pitch ?? 14)
      const dir = fwd.clone().multiplyScalar(Math.cos(ang)).addScaledVector(toward, Math.sin(ang)).normalize()
      camera.position.copy(centre).addScaledVector(dir, dist * Math.cos(pitch)).add(new THREE.Vector3(0, dist * Math.sin(pitch), 0))
      camera.lookAt(centre)
      renderer.render(scene, camera)
      const y = row * (CELL + LABEL) + LABEL
      ctx.drawImage(renderer.domElement, col * CELL, y)
      ctx.fillStyle = '#9aa3ad'
      ctx.fillText(`${Math.round(t)}ms e${r.effort.toFixed(1)}${r.side ? ' R' : ''}`, col * CELL + 6, y + CELL - 8)
    })
    row++
  }
}
;(window as unknown as { done: boolean }).done = true
