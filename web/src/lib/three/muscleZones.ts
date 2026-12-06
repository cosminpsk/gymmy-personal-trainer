// Which parts of the mannequin's body are which muscle, and the red tint.
//
// Every body vertex gets a weight per muscle, worked out once in the bind pose
// from the bones it is skinned to and which side of that bone it sits on
// (front/back, inner/outer, near the top or bottom of the bone). The painter
// then tints each vertex toward red by its most strongly worked muscle.
import * as THREE from 'three'
import type { MUSCLE_IDS } from '../muscles'

export type MuscleId = (typeof MUSCLE_IDS)[number]
export type Weights = Partial<Record<MuscleId, number>>

/** The mannequin's skinned body mesh (the others are joints and eyes). */
export const BODY_MESH = 'bony_body002'
export const BODY_GREY = '#9aa3ae'
export const RED = '#e11d48'

const ss = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

// Each bone's "next" joint, to know which way the bone runs.
const CHILD: Record<string, string> = {
  pelvis: 'spine_01', spine_01: 'spine_02', spine_02: 'neck_01', neck_01: 'head',
  thighl: 'calfl', thighr: 'calfr', calfl: 'footl', calfr: 'footr',
  upperarml: 'lowerarml', upperarmr: 'lowerarmr', lowerarml: 'handl', lowerarmr: 'handr',
  claviclel: 'upperarml', clavicler: 'upperarmr',
}

export function muscleWeights(mesh: THREE.SkinnedMesh): Weights[] {
  const sk = mesh.skeleton
  const bindPos = sk.boneInverses.map((m) => new THREE.Vector3().setFromMatrixPosition(m.clone().invert()))
  const idx = new Map(sk.bones.map((b, i) => [b.name, i]))
  const P = (n: string) => bindPos[idx.get(n)!]
  const up = P('head').clone().sub(P('pelvis')).normalize()
  const leftward = P('thighl').clone().sub(P('thighr')).normalize()
  const fwd = new THREE.Vector3().crossVectors(up, P('thighr').clone().sub(P('thighl'))).normalize()
  if (fwd.dot(P('balll').clone().sub(P('footl'))) < 0) fwd.negate()
  const mid = P('pelvis')

  const geo = mesh.geometry
  const pos = geo.attributes.position, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight
  const v = new THREE.Vector3(), d = new THREE.Vector3(), axis = new THREE.Vector3(), r = new THREE.Vector3()
  const out: Weights[] = []
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(mesh.bindMatrix)
    const w: Weights = {}
    const add = (m: MuscleId, x: number) => {
      if (x > 0) w[m] = (w[m] ?? 0) + x
    }
    for (let k = 0; k < 4; k++) {
      const bw = sw.getComponent(i, k)
      if (bw < 0.05) continue
      const bi = si.getComponent(i, k)
      const name = sk.bones[bi].name
      const h = bindPos[bi]
      const tail = CHILD[name] ? P(CHILD[name]) : null
      d.copy(v).sub(h)
      if (tail) axis.copy(tail).sub(h)
      else axis.copy(up)
      const len = axis.length() || 1
      axis.normalize()
      const s = d.dot(axis) / len // 0 at this joint, 1 at the next
      r.copy(d).addScaledVector(axis, -d.dot(axis))
      if (r.lengthSq() > 1e-8) r.normalize()
      const f = r.dot(fwd) // +1 front, -1 back
      const outward = Math.sign(h.clone().sub(mid).dot(leftward)) || 1
      const o = r.dot(leftward) * outward // +1 outer side, -1 inner side
      const front = ss(-0.2, 0.4, f)
      const back = ss(0.2, -0.4, f)
      switch (name.replace(/[lr]$/, '')) {
        case 'pelvis': {
          const ahead = d.dot(fwd) / 0.1
          add('glutes', bw * ss(0.1, -0.4, ahead))
          add('hip_flexors', bw * ss(0, 0.6, ahead) * ss(0.05, -0.05, d.dot(up)))
          add('abs', bw * front * ss(-0.03, 0.05, d.dot(up)))
          break
        }
        case 'thigh': {
          const inner = ss(-0.55, -0.9, o)
          add('glutes', bw * back * ss(0.3, 0.05, s) * (1 - inner))
          add('hamstrings', bw * back * (1 - inner) * ss(0.05, 0.3, s))
          add('quads', bw * ss(-0.45, 0.15, f) * (1 - inner))
          add('adductors', bw * inner)
          break
        }
        case 'calf':
          add('calves', bw * back * ss(0.75, 0.4, s))
          break
        case 'spine_01': {
          const side = ss(0.5, 0.9, Math.abs(o))
          add('abs', bw * front * (1 - side))
          add('obliques', bw * side * (0.5 + 0.5 * front))
          add('lower_back', bw * back * (1 - ss(0.6, 0.95, Math.abs(o))))
          break
        }
        case 'spine_02': {
          const hi = ss(0.1, 0.4, s)
          add('chest', bw * front * hi)
          add('abs', bw * front * (1 - hi))
          add('lats_upper_back', bw * back * (1 - ss(0.75, 1, s)))
          add('traps', bw * back * ss(0.7, 1, s))
          add('obliques', bw * (1 - hi) * ss(0.6, 0.95, Math.abs(o)))
          break
        }
        case 'neck_01':
          add('traps', bw * back)
          break
        case 'clavicle':
          add('traps', bw * ss(0, 0.5, -f + 0.3))
          add('front_delts', bw * front * ss(0.5, 0.9, s))
          break
        case 'upperarm': {
          const delt = ss(0.45, 0.2, s)
          add('front_delts', bw * delt * ss(0.2, 0.7, f))
          add('rear_delts', bw * delt * ss(-0.2, -0.7, f))
          add('side_delts', bw * delt * (1 - Math.abs(f)))
          add('biceps', bw * (1 - delt) * front)
          add('triceps', bw * (1 - delt) * back)
          break
        }
        case 'lowerarm':
          add('forearms', bw)
          break
      }
    }
    out.push(w)
  }
  return out
}

/** 0..1: worked muscles glow faintly at rest and fully at peak effort. */
export const glow = (intensity: number, effort: number) => Math.min(1, Math.max(0, intensity * (0.25 + 0.75 * effort)))

/**
 * Returns paint(intensities, effort): rewrites the body's vertex colours.
 * Takes over the mesh's material colour (set to white) so vertex colours carry
 * the grey and the red; the model's baked shading is kept as a multiplier.
 */
export function makePainter(mesh: THREE.SkinnedMesh): (intensities: Record<string, number>, effort: number) => void {
  const weights = muscleWeights(mesh)
  const col = mesh.geometry.attributes.color as THREE.BufferAttribute
  const shade = new Float32Array(col.count)
  for (let i = 0; i < col.count; i++) shade[i] = (col.getX(i) + col.getY(i) + col.getZ(i)) / 3
  const material = (mesh.material as THREE.MeshStandardMaterial).clone()
  material.color.set(1, 1, 1)
  material.vertexColors = true
  mesh.material = material
  const base = new THREE.Color(BODY_GREY)
  const red = new THREE.Color(RED)
  const c = new THREE.Color()
  let last: { key: string; effort: number } | null = null
  return (intensities, effort) => {
    const key = JSON.stringify(intensities)
    if (last && last.key === key && Math.abs(last.effort - effort) < 0.02) return
    last = { key, effort }
    for (let i = 0; i < weights.length; i++) {
      const w = weights[i]
      let g = 0
      for (const m in w) g = Math.max(g, Math.min(1, w[m as MuscleId]!) * glow(intensities[m] ?? 0, effort))
      c.copy(base)
      if (g > 0.01) c.lerp(red, 0.2 + 0.75 * g)
      col.setXYZ(i, c.r * shade[i], c.g * shade[i], c.b * shade[i])
    }
    col.needsUpdate = true
  }
}
