<script lang="ts">
  // After the clock runs out: one tap to say how it went, and it's saved.
  import MoveThumb from './MoveThumb.svelte'
  import { player } from '../lib/player.svelte'
  import { go } from '../lib/router.svelte'
  import { app } from '../lib/state.svelte'
  import type { Rating } from '../lib/types'

  const a = $derived(player.active!)
  const done = $derived(a.plan.exercises.map((e, i) => ({ e, i, sets: player.sets(i) })))
  const complex = $derived(!!a.plan.amrap_mins)
  let hard = $state<Record<number, boolean>>({})
  let saving = $state(false)
  let error = $state('')

  async function rate(r: Rating) {
    saving = true
    error = ''
    try {
      const own = Object.fromEntries(Object.entries(hard).filter(([, v]) => v).map(([i]) => [i, 'hard' as const]))
      await player.finish(r, own)
    } catch (e) {
      error = e instanceof Error ? e.message : String(e)
    } finally {
      saving = false
    }
  }
  function drop() {
    if (!confirm('Throw this workout away?')) return
    player.discard()
    go('#/')
  }
</script>

<section class="finish">
  {#if player.anythingLogged}
    <h1>{complex ? `${player.rounds()} rounds.` : 'That’s it.'} How was it?</h1>
    <ul>
      {#each done as { e, i, sets } (e.slot_id)}
        <li class:off={!sets.length}>
          <MoveThumb id={e.exercise_id} size={52} />
          <span class="what">
            <strong>{app.exName(e.exercise_id)}</strong>
            <span class="muted">{sets.length ? (complex ? `${sets.reduce((x, y) => x + y, 0)}` : sets.join(' + ')) + (e.unit === 'secs' ? ' s' : ' reps') + (e.per_side ? ' each side' : '') : 'Skipped'}</span>
          </span>
          {#if sets.length && !complex}
            <button class="chip" aria-pressed={!!hard[i]} aria-label="{app.exName(e.exercise_id)} was too hard" onclick={() => (hard[i] = !hard[i])}>Too hard</button>
          {/if}
        </li>
      {/each}
    </ul>
    {#if error}<p class="error-line">{error}</p>{/if}
    <div class="rate">
      <p class="muted">Overall. This saves it and sets your next reps.</p>
      <div class="opts">
        <button class="btn big" disabled={saving} onclick={() => rate('easy')}>Too easy</button>
        <button class="btn big primary" disabled={saving} onclick={() => rate('ok')}>Just right</button>
        <button class="btn big" disabled={saving} onclick={() => rate('hard')}>Too hard</button>
      </div>
    </div>
  {:else}
    <h1>Nothing logged</h1>
    <p class="muted">Every move was skipped, so there's nothing to save.</p>
  {/if}
  <div class="row">
    <button class="btn ghost" disabled={saving} onclick={() => player.back()}>Back to the workout</button>
    <button class="btn ghost" disabled={saving} onclick={drop}>Throw away</button>
  </div>
</section>

<style>
  .finish {
    display: flex;
    flex-direction: column;
    gap: 20px;
  }
  h1 {
    font-size: 2rem;
  }
  ul {
    list-style: none;
    padding: 0;
  }
  li {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 8px 0;
    border-bottom: 1px solid var(--edge);
  }
  li.off {
    opacity: 0.55;
  }
  .what {
    flex: 1;
    display: flex;
    flex-direction: column;
    line-height: 1.3;
  }
  li .chip {
    font-size: var(--fs-sm);
  }
  .rate {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .opts {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
  }
  .opts .btn {
    min-height: 76px;
    padding: 0 6px;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 10px;
  }
</style>
