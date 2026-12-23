<script lang="ts">
  // The 3D mannequin doing an exercise, filling its parent. Drag sideways to
  // walk round it; tap to pause. One canvas serves every exercise shown in its
  // place, so the workout can change moves without starting over. Loaded on
  // demand: it pulls in three.js.
  import { onMount } from 'svelte'
  import * as THREE from 'three'
  import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
  import { peakTime, type Move } from '../lib/rig'
  import { loadMannequin, type Instance } from '../lib/three/mannequin'
  import { makeRenderer, makeStage } from '../lib/three/stage'

  let {
    move,
    intensities,
    label,
    bellKg = 12,
    paused = false,
    onready,
    onfail,
  }: {
    move: Move
    intensities: Record<string, number>
    label: string
    bellKg?: number
    paused?: boolean
    onready?: () => void
    onfail: () => void
  } = $props()

  const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
  const FRONT = 1 // the resting view: a third of the way round from the front to the working side
  let stopped = $state(reduced)
  let host: HTMLDivElement
  let inst = $state.raw<Instance | null>(null)
  let setMove: (m: Move) => void = () => {}

  $effect(() => {
    if (inst) setMove(move)
  })

  onMount(() => {
    let disposed = false
    let renderer: THREE.WebGLRenderer
    try {
      renderer = makeRenderer()
    } catch {
      onfail()
      return
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    const canvas = renderer.domElement
    canvas.setAttribute('role', 'img')
    host.prepend(canvas)

    const stage = makeStage()
    const { scene, camera } = stage
    const controls = new OrbitControls(camera, canvas)
    controls.enableDamping = true
    controls.enableZoom = controls.enablePan = false
    controls.minPolarAngle = 0.5
    controls.maxPolarAngle = Math.PI / 2 - 0.04 // stay above the floor
    canvas.style.touchAction = 'pan-y' // sideways turns the figure, up and down scrolls the page

    let userMoved = false
    let fly: { from: number; to: number; start: number } | null = null
    controls.addEventListener('start', () => {
      userMoved = true
      fly = null
    })

    let current: Move | null = null
    let t = 0
    let side: 0 | 1 = 0
    let view = { centre: new THREE.Vector3(), dist: 4, pitch: 0.2 }

    const place = (angle: number) => {
      camera.position.copy(stage.spot(inst!, view.centre, view.dist, view.pitch, angle, side))
      camera.lookAt(view.centre)
    }
    const reframe = () => {
      if (!inst || !current) return
      const keep = userMoved ? new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target)) : null
      view = stage.frame(inst, current, camera.aspect, 1.2)
      controls.target.copy(view.centre)
      if (keep) camera.position.setFromSpherical(new THREE.Spherical(view.dist, keep.phi, keep.theta)).add(view.centre)
      else place(FRONT)
    }

    const resize = () => {
      const w = host.clientWidth || 300
      const h = host.clientHeight || 300
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      reframe()
    }
    const ro = new ResizeObserver(resize)
    ro.observe(host)
    resize()

    setMove = (m) => {
      if (m === current) return
      current = m
      t = reduced ? peakTime(m) : 0
      side = 0
      userMoved = false
      fly = null
      reframe()
    }

    let visible = true
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting))
    io.observe(host)

    let last = performance.now()
    const frame = (now: number) => {
      const dt = Math.min(100, now - last)
      last = now
      if (!inst || !current || !visible || document.hidden) return
      if (!stopped && !paused) t += dt
      const r = inst.pose(current, t, intensities, true)
      if (r.side !== side) {
        side = r.side
        // The other side works now: swing round the front to face it.
        if (!userMoved) fly = { from: -FRONT, to: FRONT, start: now }
      }
      if (fly) {
        const k = Math.min(1, (now - fly.start) / 800)
        place(fly.from + (fly.to - fly.from) * (0.5 - Math.cos(Math.PI * k) / 2))
        if (k === 1) fly = null
      }
      controls.update()
      renderer.render(scene, camera)
    }

    loadMannequin()
      .then((man) => {
        if (disposed) return
        const made = man.instance(bellKg)
        scene.add(made.root, made.bell, made.props)
        inst = made
        setMove(move)
        renderer.setAnimationLoop(frame)
        onready?.()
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
      stage.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
    }
  })

  // A tap, not the end of a drag.
  let downAt: [number, number] = [0, 0]
  function tap(e: MouseEvent) {
    if (Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) < 6) stopped = !stopped
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions (the button inside is for the keyboard) -->
<div class="host" bind:this={host} onpointerdowncapture={(e) => (downAt = [e.clientX, e.clientY])} onclick={tap}>
  <button class="tap" aria-label="{stopped ? 'Play' : 'Pause'}: {label}" onclick={(e) => (e.stopPropagation(), (stopped = !stopped))}></button>
</div>
{#if stopped && inst}<span class="badge" aria-hidden="true">Tap to play</span>{/if}

<style>
  .host {
    position: absolute;
    inset: 0;
  }
  .host :global(canvas) {
    display: block;
    width: 100%;
    height: 100%;
    cursor: grab;
  }
  /* Keyboard and screen readers; fingers use the canvas. */
  .tap {
    position: absolute;
    inset: 0;
    border: 0;
    background: none;
    pointer-events: none;
    border-radius: inherit;
  }
  .badge {
    position: absolute;
    left: 50%;
    bottom: 12px;
    transform: translateX(-50%);
    padding: 4px 12px;
    border-radius: 999px;
    background: var(--ink);
    color: var(--chalk);
    font-size: var(--fs-sm);
    font-weight: 700;
    pointer-events: none;
  }
</style>
