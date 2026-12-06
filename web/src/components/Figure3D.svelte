<script lang="ts">
  // The 3D mannequin doing an exercise. Drag to turn the camera, pinch or
  // scroll to zoom, two fingers (or right-click) to move it; buttons swing the
  // camera to the front, side or back. Loaded on demand: it pulls in three.js.
  import { onMount, untrack } from 'svelte'
  import * as THREE from 'three'
  import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
  import { loadMannequin, type Instance } from '../lib/three/mannequin'
  import { cycleMs, peakTime, type Move } from '../lib/rig'

  let {
    move,
    intensities,
    label,
    onfail,
  }: { move: Move; intensities: Record<string, number>; label: string; onfail: () => void } = $props()

  const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
  let playing = $state(!reduced)
  let muscles = $state(true)
  let status = $state<'loading' | 'ready'>('loading')
  let stage: HTMLDivElement

  // Named views: angle round the figure from straight in front toward the working side.
  const VIEWS = { front: 0.3, side: Math.PI / 2, back: Math.PI - 0.4 } as const
  type View = keyof typeof VIEWS
  let goTo: (v: View) => void = () => {}

  onMount(() => {
    let disposed = false
    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    } catch {
      onfail()
      return
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    const canvas = renderer.domElement
    canvas.setAttribute('role', 'img')
    canvas.setAttribute('aria-label', `${label}: how the movement looks`)
    stage.prepend(canvas)

    const scene = new THREE.Scene()
    scene.add(new THREE.HemisphereLight('#dfe6f0', '#2a2f36', 1.3))
    const sun = new THREE.DirectionalLight('#ffffff', 2.4)
    sun.castShadow = true
    sun.shadow.mapSize.set(1024, 1024)
    sun.shadow.bias = -0.0005
    scene.add(sun, sun.target)
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.MeshBasicMaterial({ color: '#7f8a99', transparent: true, opacity: 0.14 }))
    disc.rotation.x = -Math.PI / 2
    const shadowFloor = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.ShadowMaterial({ opacity: 0.35 }))
    shadowFloor.rotation.x = -Math.PI / 2
    shadowFloor.position.y = 0.001
    shadowFloor.receiveShadow = true
    scene.add(disc, shadowFloor)

    const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 40)
    const controls = new OrbitControls(camera, canvas)
    controls.enableDamping = true
    controls.maxPolarAngle = Math.PI / 2 - 0.04 // stay above the floor
    let userMoved = false
    controls.addEventListener('start', () => {
      userMoved = true
      fly = null
    })

    const resize = () => {
      const w = stage.clientWidth || 300
      const h = stage.clientHeight || 340
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
    }
    const ro = new ResizeObserver(resize)
    ro.observe(stage)
    resize()

    let inst: Instance | null = null
    let t = untrack(() => (reduced ? peakTime(move) : 0))
    let side: 0 | 1 = 0
    let fly: { from: THREE.Vector3; to: THREE.Vector3; start: number } | null = null
    let dist = 4
    let pitch = 0.32

    const spot = (ang: number, s: 0 | 1) => {
      const { fwd, left } = inst!.facing
      const toward = s ? left.clone().negate() : left // the working side
      const dir = fwd.clone().multiplyScalar(Math.cos(ang)).addScaledVector(toward, Math.sin(ang)).normalize()
      return controls.target.clone().addScaledVector(dir, dist * Math.cos(pitch)).add(new THREE.Vector3(0, dist * Math.sin(pitch), 0))
    }
    goTo = (v) => {
      if (!inst) return
      fly = { from: camera.position.clone(), to: spot(VIEWS[v], side), start: performance.now() }
    }

    let visible = true
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting))
    io.observe(stage)

    let last = performance.now()
    const frame = (now: number) => {
      const dt = Math.min(100, now - last)
      last = now
      if (!inst || !visible || document.hidden) return
      if (playing) t += dt
      const r = inst.pose(move, t, intensities, muscles)
      if (r.side !== side) {
        side = r.side
        if (!userMoved) fly = { from: camera.position.clone(), to: spot(1.0, side), start: now }
      }
      if (fly) {
        const k = Math.min(1, (now - fly.start) / 700)
        const e = 0.5 - Math.cos(Math.PI * k) / 2
        // Swing round the target rather than cutting through the figure.
        const a = new THREE.Spherical().setFromVector3(fly.from.clone().sub(controls.target))
        const b = new THREE.Spherical().setFromVector3(fly.to.clone().sub(controls.target))
        let dth = b.theta - a.theta
        if (dth > Math.PI) dth -= 2 * Math.PI
        if (dth < -Math.PI) dth += 2 * Math.PI
        const s = new THREE.Spherical(a.radius + (b.radius - a.radius) * e, a.phi + (b.phi - a.phi) * e, a.theta + dth * e)
        camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(s))
        if (k === 1) fly = null
      }
      controls.update()
      renderer.render(scene, camera)
    }

    loadMannequin()
      .then((man) => {
        if (disposed) return
        inst = man.instance()
        scene.add(inst.root, inst.bell, inst.props)
        // Frame the whole move: where the figure goes over a cycle on each side.
        const box = new THREE.Box3()
        const total = cycleMs(move) * (move.cyclesPerSide ?? 1) * (move.perSide ? 2 : 1)
        for (let i = 0; i < 12; i++) {
          inst.pose(move, (i / 12) * total, {}, false)
          for (const n of ['head', 'handl', 'handr', 'footl', 'footr', 'pelvis', 'balll', 'ballr']) {
            box.expandByPoint(inst.root.getObjectByName(n)!.getWorldPosition(new THREE.Vector3()))
          }
        }
        box.expandByPoint(new THREE.Vector3(box.min.x, 0, box.min.z))
        const centre = box.getCenter(new THREE.Vector3())
        const size = box.getSize(new THREE.Vector3())
        const span = Math.max(size.x, size.y, size.z, inst.height * 0.9)
        controls.target.copy(centre)
        dist = span * (move.camera?.dist ?? 2.3)
        pitch = THREE.MathUtils.degToRad(move.camera?.pitch ?? 14)
        controls.minDistance = dist * 0.35
        controls.maxDistance = dist * 2.2
        disc.position.set(centre.x, 0, centre.z)
        disc.scale.setScalar(Math.max(0.8, span * 0.75))
        sun.target.position.copy(centre)
        sun.position.copy(centre).add(new THREE.Vector3(2, 4.5, 3))
        Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 0.5, far: 12 })
        sun.shadow.camera.updateProjectionMatrix()
        inst.pose(move, t, intensities, muscles)
        side = 0
        camera.position.copy(spot(1.0, 0))
        status = 'ready'
        renderer.setAnimationLoop(frame)
      })
      .catch(() => {
        if (!disposed) onfail()
      })

    return () => {
      disposed = true
      renderer.setAnimationLoop(null)
      ro.disconnect()
      io.disconnect()
      controls.dispose()
      inst?.dispose()
      disc.geometry.dispose()
      shadowFloor.geometry.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
    }
  })
</script>

<div class="fig">
  <div class="stage" bind:this={stage}>
    {#if status === 'loading'}<p class="status">Loading the 3D figure…</p>{/if}
  </div>
  <div class="bar">
    <div class="views" role="group" aria-label="Camera">
      <button class="chip" onclick={() => goTo('front')}>Front</button>
      <button class="chip" onclick={() => goTo('side')}>Side</button>
      <button class="chip" onclick={() => goTo('back')}>Behind</button>
    </div>
    <div class="views">
      <button class="chip" aria-pressed={muscles} onclick={() => (muscles = !muscles)}>Muscles</button>
      <button class="chip" aria-pressed={!playing} onclick={() => (playing = !playing)}>{playing ? 'Pause' : 'Play'}</button>
    </div>
  </div>
  <p class="note">Drag to turn, pinch to zoom.{#if move.perSide} Shows one side, then the other.{/if}</p>
</div>

<style>
  .fig {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .stage {
    position: relative;
    height: clamp(280px, 52vw, 380px);
    border-radius: var(--r-md);
    background: radial-gradient(ellipse at 50% 85%, var(--plate-2), var(--iron) 70%);
    overflow: hidden;
    touch-action: none;
  }
  .stage :global(canvas) {
    display: block;
    width: 100%;
    height: 100%;
    cursor: grab;
  }
  .status {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    color: var(--dust);
    font-size: var(--fs-sm);
  }
  .bar {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 6px;
  }
  .views {
    display: flex;
    gap: 6px;
  }
  .bar .chip {
    min-height: 40px;
    font-size: var(--fs-sm);
  }
  .note {
    color: var(--dust);
    font-size: var(--fs-sm);
    text-align: center;
  }
</style>
