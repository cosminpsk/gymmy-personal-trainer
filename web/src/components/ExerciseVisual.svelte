<script lang="ts" module>
  // Remembered while the app is open, so switching exercises keeps the choice.
  let view = $state<'movement' | 'muscles'>('movement')
</script>

<script lang="ts">
  // "Movement" (animated figure) when the exercise has an animation, and
  // "Muscles" (the body map). Exercises without an animation show the map only.
  import { MOVES } from '../lib/moves'
  import { fromExercise } from '../lib/muscles'
  import type { Exercise } from '../lib/types'
  import BodyMap from './BodyMap.svelte'
  import MoveFigure from './MoveFigure.svelte'

  let { ex, size = 'md' }: { ex: Exercise; size?: 'sm' | 'md' | 'lg' } = $props()

  const move = $derived(MOVES[ex.id])
  const muscles = $derived(fromExercise(ex))
</script>

{#if move}
  <div class="seg" role="group" aria-label="Show">
    <button class="chip" aria-pressed={view === 'movement'} onclick={() => (view = 'movement')}>Movement</button>
    <button class="chip" aria-pressed={view === 'muscles'} onclick={() => (view = 'muscles')}>Muscles</button>
  </div>
  {#if view === 'movement'}
    {#key ex.id}<MoveFigure {move} intensities={muscles} label={ex.name} />{/key}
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
</style>
