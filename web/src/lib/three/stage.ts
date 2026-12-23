// The studio every exercise figure stands in: a pale floor, soft light from
// above and one key light, so the dark figure, the iron bell and the red
// muscles read from across the room. Shared by the live figure, the stills
// (dev/stills.html) and the review sheet (dev/sheet.html).
import * as THREE from 'three'
import { cycleMs, type Move } from '../rig'
import type { Instance } from './mannequin'

export const STAGE_BG = '#e9e4d8'

export interface Stage {
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  /** Frames the whole move, with some room above and below, and lights it; returns the middle and the camera distance. */
  frame(inst: Instance, move: Move, aspect?: number, headroom?: number): { centre: THREE.Vector3; dist: number; pitch: number }
  /** Camera position for an angle round the figure: 0 in front, 90° at the working side. */
  spot(inst: Instance, centre: THREE.Vector3, dist: number, pitch: number, angle: number, side: 0 | 1): THREE.Vector3
  dispose(): void
}

export function makeRenderer(size?: number): THREE.WebGLRenderer {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: size !== undefined })
  if (size) r.setSize(size, size)
  r.shadowMap.enabled = true
  r.shadowMap.type = THREE.PCFShadowMap
  r.outputColorSpace = THREE.SRGBColorSpace
  r.toneMapping = THREE.NeutralToneMapping // keeps the red red
  r.toneMappingExposure = 1.05
  return r
}

export function makeStage(): Stage {
  const scene = new THREE.Scene()
  scene.add(new THREE.HemisphereLight('#ffffff', '#b9ae98', 1.9))
  const sun = new THREE.DirectionalLight('#fff6e6', 2.6)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.bias = -0.0005
  sun.shadow.radius = 5
  const rim = new THREE.DirectionalLight('#dfe9ff', 1.1)
  scene.add(sun, sun.target, rim, rim.target)

  const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 72), new THREE.MeshBasicMaterial({ color: '#cfc7b4', transparent: true, opacity: 0.55, toneMapped: false }))
  disc.rotation.x = -Math.PI / 2
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.ShadowMaterial({ color: '#4a3f2c', opacity: 0.3 }))
  floor.rotation.x = -Math.PI / 2
  floor.position.y = 0.001
  floor.receiveShadow = true
  scene.add(disc, floor)

  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 40)

  return {
    scene,
    camera,
    frame(inst, move, aspect = 1, headroom = 1.1) {
      // Where the figure and the bell go over a full cycle on each side.
      const box = new THREE.Box3()
      const p = new THREE.Vector3()
      const total = cycleMs(move) * (move.cyclesPerSide ?? 1) * (move.perSide ? 2 : 1)
      for (let i = 0; i < 16; i++) {
        inst.pose(move, (i / 16) * total, {}, false)
        for (const n of ['head', 'handl', 'handr', 'footl', 'footr', 'pelvis', 'balll', 'ballr']) {
          inst.root.getObjectByName(n)!.getWorldPosition(p)
          box.expandByPoint(p)
          if (n === 'head') box.expandByPoint(p.setY(p.y + 0.16 * (inst.height / 1.75))) // the bone sits at its base
        }
        if (inst.bell.visible) box.expandByPoint(inst.bell.position.clone().setY(inst.bell.position.y + 0.1))
      }
      box.min.y = 0
      const centre = box.getCenter(new THREE.Vector3())
      const size = box.getSize(new THREE.Vector3())
      const wide = Math.max(size.x, size.z)
      const span = Math.max(size.y * headroom, (wide * 1.12) / Math.max(aspect, 0.1), inst.height * 0.72)
      const dist = (span / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) * 1.04 + wide * 0.25
      const reach = Math.max(size.y, wide, inst.height) * 0.9
      disc.position.set(centre.x, 0, centre.z)
      disc.scale.setScalar(Math.max(0.6, wide * 0.72))
      sun.target.position.copy(centre)
      sun.position.copy(centre).add(new THREE.Vector3(1.6, 4.6, 2.4))
      rim.target.position.copy(centre)
      rim.position.copy(centre).add(new THREE.Vector3(-3, 2, -3))
      Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.5, far: 12 })
      sun.shadow.camera.updateProjectionMatrix()
      return { centre, dist, pitch: THREE.MathUtils.degToRad(move.camera?.pitch ?? 12) }
    },
    spot(inst, centre, dist, pitch, angle, side) {
      const { fwd, left } = inst.facing
      const toward = side ? left.clone().negate() : left
      const dir = fwd.clone().multiplyScalar(Math.cos(angle)).addScaledVector(toward, Math.sin(angle)).normalize()
      return centre.clone().addScaledVector(dir, dist * Math.cos(pitch)).add(new THREE.Vector3(0, dist * Math.sin(pitch), 0))
    },
    dispose() {
      for (const m of [disc, floor]) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
      sun.shadow.map?.dispose()
    },
  }
}
