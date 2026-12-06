import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { beforeAll, describe, expect, it } from 'vitest'
import { moveFor } from '../moves'
import { segmentDirs } from '../pose3d'
import { sample } from '../rig'
import { loadMannequin, type Mannequin } from './mannequin'

let man: Mannequin

beforeAll(async () => {
  const buf = readFileSync(new URL('../../../public/models/mannequin.glb', import.meta.url))
  man = await loadMannequin(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength))
})

const wp = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3())

describe('mannequin', () => {
  it('points the thigh the way the pose says', () => {
    const inst = man.instance()
    const dl = moveFor('kb-deadlift')!
    const t = 2050 // bottom of the hinge
    inst.pose(dl, t, {}, true)
    const B = (n: string) => inst.root.getObjectByName(n)!
    const got = wp(B('calfl')).sub(wp(B('thighl'))).normalize()
    const want = new THREE.Vector3(...inst.toWorld(segmentDirs(sample(dl, t).pose).thighL))
    expect(THREE.MathUtils.radToDeg(got.angleTo(want))).toBeLessThan(3)
  })

  it('keeps the planted foot still and stands on the floor', () => {
    const inst = man.instance()
    const dl = moveFor('kb-deadlift')!
    inst.pose(dl, 0, {}, true)
    const a = wp(inst.root.getObjectByName('footl')!)
    const lowA = inst.lowest()
    inst.pose(dl, 2050, {}, true)
    const b = wp(inst.root.getObjectByName('footl')!)
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(0.01)
    expect(Math.abs(lowA)).toBeLessThan(0.005)
    expect(Math.abs(inst.lowest())).toBeLessThan(0.005)
  })

  it('shows the bell only for kettlebell moves', () => {
    const inst = man.instance()
    inst.pose(moveFor('kb-deadlift')!, 0, {}, true)
    expect(inst.bell.visible).toBe(true)
    inst.pose(moveFor('dead-bug')!, 0, {}, true)
    expect(inst.bell.visible).toBe(false)
  })

  it('puts both hands on the box for an incline push-up', () => {
    const inst = man.instance()
    const m = moveFor('incline-push-up')!
    for (const t of [0, 1500]) {
      inst.pose(m, t, {}, true)
      inst.props.updateMatrixWorld(true)
      const box = new THREE.Box3().setFromObject(inst.props)
      for (const h of ['handl', 'handr']) {
        const p = wp(inst.root.getObjectByName(h)!)
        expect(box.min.x < p.x && p.x < box.max.x && box.min.z < p.z && p.z < box.max.z, `${h} over the box at ${t}`).toBe(true)
        expect(Math.abs(p.y - box.max.y), `${h} on the top at ${t}`).toBeLessThan(0.08)
      }
    }
  })

  it('leaves a bell on the floor where the hand let go, for the next side to pick up', () => {
    const inst = man.instance()
    const m = moveFor('plank-pull-through')!
    const at = (t: number) => {
      inst.pose(m, t, {}, true)
      return inst.bell.getWorldPosition(new THREE.Vector3())
    }
    const letGo = at(2300) // still holding, end of the drag
    for (const t of [2500, 2900, 3150]) {
      const b = at(t) // hand moving away, then the other side's plank
      expect(b.distanceTo(new THREE.Vector3(letGo.x, b.y, letGo.z)), `t ${t}`).toBeLessThan(0.001)
      expect(b.y, `on the floor at ${t}`).toBeLessThan(0.15)
    }
    const hand = at(4200) // the other side has reached under to it
    expect(Math.hypot(hand.x - letGo.x, hand.z - letGo.z)).toBeLessThan(0.08)
  })
})
