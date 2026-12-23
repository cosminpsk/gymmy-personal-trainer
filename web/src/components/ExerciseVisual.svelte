<script lang="ts">
  // An exercise on the chalk stage: a still picture at once, the moving 3D
  // figure as soon as it has loaded. Without WebGL the key poses take turns.
  import type { Component } from 'svelte'
  import { moveFor } from '../lib/moves'
  import { fromExercise } from '../lib/muscles'
  import { app } from '../lib/state.svelte'
  import { stills } from '../lib/stills'
  import type { Exercise } from '../lib/types'
  import { hasWebGL } from '../lib/webgl'

  let { ex, paused = false }: { ex: Exercise; paused?: boolean } = $props()

  const move = $derived(moveFor(ex.id))
  const pics = $derived(stills(ex.id))
  const gl = hasWebGL()
  let failed = $state(false)
  let ready = $state(false)
  let Figure = $state.raw<Component<any> | null>(null)
  const live = $derived(!!move && gl && !failed)

  $effect(() => {
    if (!live || Figure) return
    import('./Figure3D.svelte').then((m) => (Figure = m.default)).catch(() => (failed = true))
  })

  let shown = $state(0)
  $effect(() => {
    if (live || paused || pics.length < 2) return
    const t = setInterval(() => shown++, 1100)
    return () => clearInterval(t)
  })
</script>

<div class="stage">
  {#if !(live && ready) && pics.length}
    <img src={pics[live ? 0 : shown % pics.length]} alt="{ex.name}: how the movement looks" />
  {/if}
  {#if live && Figure}
    <Figure {move} intensities={fromExercise(ex)} label={ex.name} bellKg={app.today?.settings.bell_kg} {paused} onready={() => (ready = true)} onfail={() => (failed = true)} />
  {/if}
</div>

<style>
  .stage {
    position: relative;
    width: 100%;
    height: 100%;
    min-height: 200px;
    background: radial-gradient(ellipse 75% 60% at 50% 45%, var(--stage-lit), var(--stage) 75%);
    overflow: hidden;
  }
  img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
</style>
