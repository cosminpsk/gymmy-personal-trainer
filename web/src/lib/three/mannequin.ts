// Poses the GDQuest mannequin from a move: every frame the skeleton goes back
// to its rest pose, each bone is turned to point where pose3d says, the hip
// and shoulder lines are rolled to match, and the figure is stood on the floor
// with its anchor joint where it started.
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js'
import { BODY_MESH, makePainter } from './muscleZones'
import { bodyAxes, segmentDirs, type J3, type V3 } from '../pose3d'
import { handAt, letGoTime, onForearm, PALM, place3, styleAt, swapHand } from '../place3d'
import { mirror, type BellStyle, type Hand, type Move } from '../rig'

// Mannequin bone names for each stick joint (used to anchor the figure).
const BONE: Record<J3, string> = {
  pelvis: 'pelvis', hipL: 'thighl', hipR: 'thighr', chest: 'spine_02', shoulderL: 'upperarml', shoulderR: 'upperarmr', head: 'head',
  kneeL: 'calfl', ankleL: 'footl', heelL: 'footl', toeL: 'balll', kneeR: 'calfr', ankleR: 'footr', heelR: 'footr', toeR: 'ballr',
  elbowL: 'lowerarml', wristL: 'handl', elbowR: 'lowerarmr', wristR: 'handr',
}

/** Height of the figure the move data is written for (pose3d's SEG_LEN). */
const DATA_HEIGHT = 1.75

export interface Instance {
  root: THREE.Object3D
  bell: THREE.Object3D
  props: THREE.Group
  height: number
  /** Body-frame vector (x forward, y up, z right) to world. */
  toWorld(v: V3): V3
  /** Unit vectors: where the figure faces and its left, in world. */
  facing: { fwd: THREE.Vector3; left: THREE.Vector3 }
  pose(m: Move, t: number, intensities: Record<string, number>, muscles: boolean): { effort: number; side: 0 | 1 }
  /** Lowest point of the posed body above the floor (≈ 0 once posed). */
  lowest(): number
  dispose(): void
}

export interface Mannequin {
  /** A posable copy; the bell wears its weight in kg if given. */
  instance(bellKg?: number): Instance
}

let cached: Promise<Mannequin> | null = null

/** Loads and parses the model; a URL is fetched once and shared. */
export function loadMannequin(source: string | ArrayBuffer = '/models/mannequin.glb'): Promise<Mannequin> {
  if (typeof source !== 'string') return build(new GLTFLoader().parseAsync(source, ''))
  if (!cached) {
    cached = build(new GLTFLoader().loadAsync(source))
    cached.catch(() => (cached = null)) // let a later visit retry
  }
  return cached
}

async function build(gltfP: Promise<{ scene: THREE.Group }>): Promise<Mannequin> {
  const gltf = await gltfP
  return { instance: (kg) => makeInstance(SkeletonUtils.clone(gltf.scene), kg) }
}

const v3 = () => new THREE.Vector3()
const wp = (o: THREE.Object3D) => o.getWorldPosition(v3())

function makeInstance(root: THREE.Object3D, bellKg?: number): Instance {
  const B = (n: string) => root.getObjectByName(n)!
  root.updateMatrixWorld(true)
  const rest: [THREE.Object3D, THREE.Vector3, THREE.Quaternion][] = []
  root.traverse((o) => rest.push([o, o.position.clone(), o.quaternion.clone()]))

  const meshes: THREE.SkinnedMesh[] = []
  root.traverse((o) => {
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) {
      const m = o as THREE.SkinnedMesh
      m.castShadow = true
      m.frustumCulled = false
      meshes.push(m)
    }
  })
  const body = root.getObjectByName(BODY_MESH) as THREE.SkinnedMesh
  body.geometry = body.geometry.clone() // each instance paints its own colours
  const paint = makePainter(body)

  // The figure's own frame in its rest pose.
  const up = new THREE.Vector3(0, 1, 0)
  const left = wp(B('thighl')).sub(wp(B('thighr'))).setY(0).normalize()
  const fwd = v3().crossVectors(up, left.clone().negate()).normalize()
  if (fwd.dot(wp(B('balll')).sub(wp(B('footl')))) < 0) fwd.negate()
  left.crossVectors(up, fwd).normalize()
  const right = left.clone().negate()
  const toWorld = (v: V3): V3 => {
    const w = v3().addScaledVector(fwd, v[0]).addScaledVector(up, v[1]).addScaledVector(right, v[2])
    return [w.x, w.y, w.z]
  }
  const W = (v: V3) => new THREE.Vector3(...toWorld(v))

  // Rest height, feet on the floor.
  const sampleIdx = (m: THREE.SkinnedMesh) => {
    const n = m.geometry.attributes.position.count
    const step = n > 500 ? 8 : 1
    return Array.from({ length: Math.ceil(n / step) }, (_, i) => i * step)
  }
  const samples = meshes.map((m) => [m, sampleIdx(m)] as const)
  const tmp = v3()
  const lowestY = () => {
    let low = Infinity, high = -Infinity
    for (const [m, idx] of samples) {
      for (const i of idx) {
        m.getVertexPosition(i, tmp)
        tmp.applyMatrix4(m.matrixWorld)
        if (tmp.y < low) low = tmp.y
        if (tmp.y > high) high = tmp.y
      }
    }
    return { low, high }
  }
  const restSpan = lowestY()
  const height = restSpan.high - restSpan.low
  const k = height / DATA_HEIGHT // data metres → model metres

  const bell = makeBell(k, bellKg)
  const props = new THREE.Group() // world-space props: add to the scene beside root and bell
  let boxMesh: THREE.Mesh | null = null // sized and placed by pose()

  // Point a bone's child along dir (world); then roll it about that line so
  // its own left/right line (from rightRef to leftRef) matches `lat`.
  const q = new THREE.Quaternion(), wq = new THREE.Quaternion(), pq = new THREE.Quaternion()
  const aim = (bone: THREE.Object3D, child: THREE.Object3D, dir: THREE.Vector3, lat?: { leftRef: THREE.Object3D; rightRef: THREE.Object3D; want: THREE.Vector3 }) => {
    bone.updateWorldMatrix(true, false)
    const cur = wp(child).sub(wp(bone)).normalize()
    q.setFromUnitVectors(cur, dir.clone().normalize())
    bone.getWorldQuaternion(wq)
    bone.parent!.getWorldQuaternion(pq)
    bone.quaternion.copy(pq.clone().invert().multiply(q.clone().multiply(wq)))
    bone.updateMatrixWorld(true)
    if (lat) {
      const axis = dir.clone().normalize()
      const flat = (v: THREE.Vector3) => v.addScaledVector(axis, -v.dot(axis)).normalize()
      const have = flat(wp(lat.leftRef).sub(wp(lat.rightRef)))
      const want = flat(lat.want.clone())
      if (have.lengthSq() < 0.5 || want.lengthSq() < 0.5) return
      const angle = Math.atan2(v3().crossVectors(have, want).dot(axis), have.dot(want))
      q.setFromAxisAngle(axis, angle)
      bone.getWorldQuaternion(wq)
      bone.quaternion.copy(pq.clone().invert().multiply(q.clone().multiply(wq)))
      bone.updateMatrixWorld(true)
    }
  }

  const refs = new WeakMap<Move, [THREE.Vector3 | null, THREE.Vector3 | null]>()
  let current: Move | null = null

  function shape(m: Move, t: number) {
    for (const [o, p, qq] of rest) {
      o.position.copy(p)
      o.quaternion.copy(qq)
    }
    root.updateMatrixWorld(true)
    const placed = place3(m, t)
    const d = segmentDirs(placed.pose)
    const ax = bodyAxes(placed.pose)
    const torso = W(d.torso)
    aim(B('pelvis'), B('spine_01'), torso, { leftRef: B('thighl'), rightRef: B('thighr'), want: W(ax.hipLeft) })
    aim(B('spine_01'), B('spine_02'), torso)
    aim(B('spine_02'), B('neck_01'), torso, { leftRef: B('upperarml'), rightRef: B('upperarmr'), want: W(ax.shoulderLeft) })
    aim(B('neck_01'), B('head'), W(d.neck))
    for (const s of ['l', 'r'] as const) {
      const S = s === 'l' ? 'L' : 'R'
      aim(B('upperarm' + s), B('lowerarm' + s), W(d[`arm${S}`]))
      aim(B('lowerarm' + s), B('hand' + s), W(d[`forearm${S}`]))
      aim(B('thigh' + s), B('calf' + s), W(d[`thigh${S}`]))
      aim(B('calf' + s), B('foot' + s), W(d[`shin${S}`]))
      aim(B('foot' + s), B('ball' + s), W(d[`foot${S}`]))
    }
    return placed
  }

  // Where a box sits under the joints that rest on it (Move.box.on), relative to the anchor.
  const supports = new WeakMap<Move, [Support | null, Support | null]>()

  function anchorRef(m: Move, side: 0 | 1): THREE.Vector3 {
    let r = refs.get(m)
    if (!r) refs.set(m, (r = [null, null]))
    if (!r[side]) {
      // Pose the move's first frame on this side and remember where the anchor sat.
      const first: Move = { ...m, perSide: false, frames: [{ ...m.frames[0], pose: side ? mirror(m.frames[0].pose) : m.frames[0].pose, hold: 1, move: 0 }] }
      root.position.set(0, 0, 0)
      shape(first, 0)
      const ref = wp(B(BONE[anchorJoint(m, side)]))
      r[side] = ref
      if (m.box?.on) {
        // The mesh's limbs are not the stick figure's lengths, so measure the posed mesh.
        const low = lowestY().low
        const js = m.box.on.map((j) => swapJ(j, side))
        const mid = v3()
        let top = Infinity
        for (const j of js) {
          const p = wp(B(BONE[j]))
          mid.add(p)
          top = Math.min(top, p.y - low - (CLEARANCE[j.replace(/[LR]$/, '')] ?? 0.05) * k)
        }
        mid.divideScalar(js.length).sub(ref)
        let sup = supports.get(m)
        if (!sup) supports.set(m, (sup = [null, null]))
        sup[side] = { fwd: mid.dot(fwd), left: mid.dot(left), top }
      }
    }
    return r[side]!
  }

  // Pose the mesh for time t: anchored where the move started and standing on the floor.
  function placeMesh(m: Move, t: number) {
    const side = place3(m, t).side
    const ref = anchorRef(m, side)
    root.position.set(0, 0, 0)
    const placed = shape(m, t)
    const a = wp(B(BONE[anchorJoint(m, side)]))
    root.position.x += ref.x - a.x
    root.position.z += ref.z - a.z
    root.updateMatrixWorld(true)
    root.position.y -= lowestY().low
    root.updateMatrixWorld(true)
    return { placed, side, ref }
  }

  // Put the bell in hand(s) for the posed mesh, blending between frames' grips as place3 does.
  function holdBell(m: Move, placed: ReturnType<typeof place3>) {
    const next = (placed.frame + 1) % m.frames.length
    const h0 = swapHand(handAt(m, placed.frame), placed.side)
    const h1 = swapHand(handAt(m, next), placed.side)
    const held = (i: number) => styleAt(m, i) as Exclude<BellStyle, 'floor'> // place3 routes 'floor' frames elsewhere
    const a = bellCentre(held(placed.frame), h0)
    const b = placed.blend > 0 ? bellCentre(held(next), h1) : a
    bell.position.copy(a.lerp(b, placed.blend))
    // Handle toward the gripping hand(s), the bell's face toward the figure's side.
    const hand = placed.blend > 0.5 ? h1 : h0
    const grip = gripPoint(hand)
    // Racked or pressed, the handle lies in the palm, past the wrist.
    const palm = (i: number) => (hand !== 'both' && ['rack', 'stack'].includes(styleAt(m, i)) ? PALM * k : 0)
    const past = palm(placed.frame) * (1 - placed.blend) + palm(next) * placed.blend
    if (past) grip.addScaledVector(wp(B(hand === 'R' ? 'handr' : 'handl')).sub(wp(B(hand === 'R' ? 'lowerarmr' : 'lowerarml'))).normalize(), past)
    const handleUp = grip.sub(bell.position).normalize()
    if (handleUp.lengthSq() > 0.5) {
      bell.quaternion.setFromUnitVectors(up, handleUp)
      bell.rotateY(Math.atan2(fwd.x, fwd.z) + Math.PI / 2)
    }
  }

  // Where the mesh let go of a bell that now sits on the floor, by let-go time.
  const drops = new WeakMap<Move, Map<number, [THREE.Vector3, THREE.Quaternion]>>()
  function droppedBell(m: Move, at: number): [THREE.Vector3, THREE.Quaternion] {
    let byTime = drops.get(m)
    if (!byTime) drops.set(m, (byTime = new Map()))
    let d = byTime.get(at)
    if (!d) {
      holdBell(m, placeMesh(m, at).placed)
      d = [bell.position.clone().setY(0.1 * k), bell.quaternion.clone()] // resting on its base
      byTime.set(at, d)
    }
    return d
  }

  function pose(m: Move, t: number, intensities: Record<string, number>, muscles: boolean) {
    if (m !== current) {
      current = m
      buildProps(props, m, k)
    }
    const onFloor = !!m.bell && place3(m, t).bellHand === null
    const drop = onFloor ? droppedBell(m, letGoTime(m, t)) : null // poses the mesh: do it first
    const { placed, side, ref } = placeMesh(m, t)

    paint(muscles ? intensities : {}, placed.effort)

    bell.visible = !!m.bell
    if (drop) {
      bell.position.copy(drop[0])
      bell.quaternion.copy(drop[1])
    } else if (m.bell) holdBell(m, placed)
    // Props sit relative to where the anchor rests, in the figure's own frame.
    props.position.set(ref.x, 0, ref.z)
    if (boxMesh && m.box) {
      const sup = supports.get(m)?.[side]
      const w = (m.box.w ?? 0.35) * k
      const h = sup ? sup.top : m.box.h * k
      // Under the resting joints the near edge sits just behind them; otherwise at box.x.
      const c = sup ? v3().addScaledVector(fwd, sup.fwd + w / 2 - 0.08 * k).addScaledVector(left, sup.left) : v3().addScaledVector(fwd, m.box.x * k)
      boxMesh.scale.set(w, h, (m.box.across ?? 0.45) * k)
      boxMesh.position.set(c.x, h / 2, c.z)
    }
    return { effort: placed.effort, side: placed.side }
  }

  return {
    root,
    bell,
    props,
    height,
    toWorld,
    facing: { fwd, left },
    pose,
    lowest: () => lowestY().low,
    dispose() {
      body.geometry.dispose()
      ;(body.material as THREE.Material).dispose()
      bell.traverse((o) => {
        const m = o as THREE.Mesh
        m.geometry?.dispose()
        const mat = m.material as THREE.MeshStandardMaterial | undefined
        mat?.map?.dispose()
        mat?.dispose()
      })
      props.clear()
    },
  }

  function gripPoint(hand: Hand): THREE.Vector3 {
    const h = (s: 'l' | 'r') => wp(B('hand' + s))
    return hand === 'both' ? h('l').add(h('r')).multiplyScalar(0.5) : h(hand === 'L' ? 'l' : 'r')
  }

  function bellCentre(style: Exclude<BellStyle, 'floor'>, hand: Hand): THREE.Vector3 {
    const h = (s: 'l' | 'r') => wp(B('hand' + s))
    const w = gripPoint(hand)
    const foreDir = (s: 'l' | 'r') => h(s).sub(wp(B('lowerarm' + s))).normalize()
    switch (style) {
      case 'hang':
        return w.addScaledVector(up, -0.17 * k)
      case 'swing': {
        const f = hand === 'both' ? foreDir('l').add(foreDir('r')).normalize() : foreDir(hand === 'L' ? 'l' : 'r')
        return w.addScaledVector(f, 0.17 * k)
      }
      case 'goblet':
      case 'horns':
        return w.addScaledVector(up, -0.07 * k)
      case 'bottomUp':
        return w.addScaledVector(up, 0.07 * k)
      case 'stack':
      case 'rack': {
        if (hand === 'both') return w.addScaledVector(foreDir('l'), 0.07 * k)
        const left = wp(B('upperarml')).sub(wp(B('upperarmr')))
        const torso = wp(B('neck_01')).sub(wp(B('pelvis'))).normalize()
        const off = onForearm(style, hand, foreDir(hand === 'R' ? 'r' : 'l').toArray(), left.toArray(), torso.toArray())
        return w.addScaledVector(new THREE.Vector3(...off), k)
      }
    }
  }

  function buildProps(group: THREE.Group, m: Move, s: number) {
    group.clear()
    const mat = new THREE.MeshStandardMaterial({ color: '#c9a978', roughness: 0.8 }) // plywood
    boxMesh = null
    if (m.box) {
      // A unit cube: pose() sizes and places it (it can depend on the side being shown).
      const box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat)
      box.castShadow = box.receiveShadow = true
      box.rotation.y = Math.atan2(fwd.x, fwd.z)
      group.add(box)
      boxMesh = box
    }
    if (m.wall) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(1.2 * s, 1.6 * s, 0.06 * s), mat)
      wall.receiveShadow = true
      const c = v3().addScaledVector(fwd, m.wall.x * s)
      wall.position.set(c.x, 0.8 * s, c.z)
      wall.rotation.y = Math.atan2(fwd.x, fwd.z) // its face toward the figure's back
      group.add(wall)
    }
  }
}

interface Support {
  fwd: number // along the figure's facing, from the anchor
  left: number // toward the figure's left, from the anchor
  top: number // height of the box top
}
/** How far below a resting joint's bone the box top sits (data metres). */
const CLEARANCE: Record<string, number> = { wrist: 0.035, knee: 0.055 }
const swapJ = (j: J3, side: 0 | 1): J3 => (side ? (j.replace(/[LR]$/, (s) => (s === 'L' ? 'R' : 'L')) as J3) : j)

const anchorJoint = (m: Move, side: 0 | 1): J3 => {
  const j = m.anchor3 ?? 'pelvis'
  return side ? (j.replace(/[LR]$/, (s) => (s === 'L' ? 'R' : 'L')) as J3) : j
}

/** A cast-iron bell: flat base, thick handle and, if known, its weight on both faces. */
function makeBell(k: number, kg?: number): THREE.Group {
  const g = new THREE.Group()
  const iron = new THREE.MeshStandardMaterial({ color: '#23262b', roughness: 0.5, metalness: 0.35 })
  const profile = [[0, -0.1], [0.055, -0.1], [0.072, -0.088], [0.098, -0.045], [0.106, 0], [0.098, 0.042], [0.072, 0.078], [0.04, 0.095], [0, 0.1]]
  const body = new THREE.Mesh(new THREE.LatheGeometry(new THREE.SplineCurve(profile.map(([x, y]) => new THREE.Vector2(x * k, y * k))).getPoints(28), 40), iron)
  const arch = new THREE.CatmullRomCurve3(
    [[-0.05, 0.06], [-0.068, 0.115], [-0.05, 0.158], [0, 0.17], [0.05, 0.158], [0.068, 0.115], [0.05, 0.06]].map(([x, y]) => new THREE.Vector3(x * k, y * k, 0)),
  )
  const handle = new THREE.Mesh(new THREE.TubeGeometry(arch, 36, 0.0165 * k, 12), iron)
  body.castShadow = handle.castShadow = true
  g.add(body, handle)
  const map = kg ? weightLabel(kg) : null
  if (map) {
    const paint = new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 })
    for (const turn of [0, Math.PI]) {
      // A patch of sphere just proud of the iron.
      const patch = new THREE.Mesh(new THREE.SphereGeometry(0.1075 * k, 20, 14, Math.PI / 2 - 0.62, 1.24, Math.PI / 2 - 0.55, 1.1), paint)
      patch.rotation.y = turn
      g.add(patch)
    }
  }
  g.visible = false
  return g
}

function weightLabel(kg: number): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const x = c.getContext('2d')
  if (!x) return null
  x.fillStyle = '#f3efe4'
  x.font = "800 104px 'Big Shoulders Display Variable', 'Arial Narrow', sans-serif"
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  x.fillText(String(kg), 64, 70)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}
