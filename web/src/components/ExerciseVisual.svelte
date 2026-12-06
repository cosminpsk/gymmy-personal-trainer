<script lang="ts" module>
  // Remembered while the app is open, so switching exercises keeps the choice.
  let view = $state<'movement' | 'muscles'>('movement')
</script>

<script lang="ts">
  // "Movement" (the 3D figure) and "Muscles" (the body map). Without WebGL, or
  // if the 3D figure can't load, only the map shows.
  import type { Component } from 'svelte'
  import { moveFor } from '../lib/moves'
  import { fromExercise } from '../lib/muscles'
  import type { Exercise } from '../lib/types'
  import { hasWebGL } from '../lib/webgl'
  import BodyMap from './BodyMap.svelte'

  let { ex, size = 'md' }: { ex: Exercise; size?: 'sm' | 'md' | 'lg' } = $props()

  const move = $derived(moveFor(ex.id))
  const muscles = $derived(fromExercise(ex))
  const gl = hasWebGL()
  let failed = $state(false)
  let Figure = $state<Component<any> | null>(null)
  const canMove = $derived(!!move && gl && !failed)

  $effect(() => {
    if (!canMove || view !== 'movement' || Figure) return
    import('./Figure3D.svelte').then((m) => (Figure = m.default)).catch(() => (failed = true))
  })
</script>

{#if canMove}
  <div class="seg" role="group" aria-label="Show">
    <button class="chip" aria-pressed={view === 'movement'} onclick={() => (view = 'movement')}>Movement</button>
    <button class="chip" aria-pressed={view === 'muscles'} onclick={() => (view = 'muscles')}>Muscles</button>
  </div>
  {#if view === 'movement'}
    {#if Figure}
      {#key ex.id}<Figure {move} intensities={muscles} label={ex.name} onfail={() => (failed = true)} />{/key}
    {:else}
      <div class="wait">Loading the 3D figure…</div>
    {/if}
  {:else}
    <BodyMap intensities={muscles} {size} />
  {/if}
{:else}
  <BodyMap intensities={muscles} {size} />
{/if}

<style>
  .seg {
    display: flex;
    justify-content: center;
    gap: 6px;
  }
  .seg .chip {
    min-height: 40px;
    font-size: var(--fs-sm);
  }
  .wait {
    display: grid;
    place-items: center;
    height: clamp(280px, 52vw, 380px);
    border-radius: var(--r-md);
    background: var(--iron);
    color: var(--dust);
    font-size: var(--fs-sm);
  }
</style>
