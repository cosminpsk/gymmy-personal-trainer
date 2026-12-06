import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { beforeAll, describe, expect, it } from 'vitest'
import { MUSCLE_IDS } from '../muscles'
import { makePainter, muscleWeights, BODY_MESH } from './muscleZones'

let body: THREE.SkinnedMesh

beforeAll(async () => {
  const buf = readFileSync(new URL('../../../public/models/mannequin.glb', import.meta.url))
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
  const gltf = await new GLTFLoader().parseAsync(ab, '')
  body = gltf.scene.getObjectByName(BODY_MESH) as THREE.SkinnedMesh
})

const boneBind = (mesh: THREE.SkinnedMesh, name: string) => {
  const i = mesh.skeleton.bones.findIndex((b) => b.name === name)
  return new THREE.Vector3().setFromMatrixPosition(mesh.skeleton.boneInverses[i].clone().invert())
}

describe('muscleWeights', () => {
  it('gives every muscle a patch of the body', () => {
    const w = muscleWeights(body)
    for (const m of MUSCLE_IDS) {
      const n = w.filter((v) => (v[m] ?? 0) > 0.5).length
      expect(n, m).toBeGreaterThanOrEqual(20)
    }
  })

  it('puts the glutes behind the hips and the quads in front of the thighs', () => {
    const w = muscleWeights(body)
    const pos = body.geometry.attributes.position
    const v = new THREE.Vector3()
    // Forward in bind space: from the ankle toward the ball of the foot, level.
    const fwd = boneBind(body, 'balll').sub(boneBind(body, 'footl')).setY(0).normalize()
    const meanFwd = (m: string) => {
      let sum = 0, n = 0
      for (let i = 0; i < w.length; i++) {
        if ((w[i][m as keyof (typeof w)[number]] ?? 0) <= 0.5) continue
        sum += v.fromBufferAttribute(pos, i).applyMatrix4(body.bindMatrix).dot(fwd)
        n++
      }
      return sum / n
    }
    expect(meanFwd('glutes')).toBeLessThan(boneBind(body, 'pelvis').dot(fwd))
    expect(meanFwd('quads')).toBeGreaterThan(boneBind(body, 'thighl').dot(fwd))
    expect(meanFwd('hamstrings')).toBeLessThan(boneBind(body, 'thighl').dot(fwd))
  })
})

describe('makePainter', () => {
  it('tints worked muscles red and leaves the rest grey', () => {
    const mesh = body.clone() as THREE.SkinnedMesh
    mesh.geometry = body.geometry.clone()
    const w = muscleWeights(mesh)
    const paint = makePainter(mesh)
    paint({ glutes: 1 }, 1)
    const col = mesh.geometry.attributes.color
    const glute = w.findIndex((v) => (v.glutes ?? 0) > 0.9)
    const chest = w.findIndex((v) => (v.chest ?? 0) > 0.9)
    const redness = (i: number) => col.getX(i) - col.getZ(i)
    expect(redness(glute)).toBeGreaterThan(0.1)
    expect(redness(glute)).toBeGreaterThan(redness(chest) + 0.1)
  })
})
