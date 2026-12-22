<script lang="ts">
  import Icon from './Icon.svelte'
  import { fmtTarget } from '../lib/format'
  import { app } from '../lib/state.svelte'
  import type { SessionPayload, SessionSaved } from '../lib/types'

  let { payload, saved, ondone }: { payload: SessionPayload; saved: SessionSaved | 'queued'; ondone: () => void } = $props()

  const done = $derived(payload.exercises.filter((e) => e.sets.length))
  const reps = $derived(done.reduce((n, e) => n + (e.unit === 'reps' ? e.sets.reduce((a, b) => a + b, 0) * (e.per_side ? 2 : 1) : 0), 0))
  const kg = $derived(done.reduce((n, e) => n + (e.unit === 'reps' ? e.sets.reduce((a, b) => a + b, 0) * (e.per_side ? 2 : 1) * e.load_kg : 0), 0))
  const minutes = $derived(Math.max(1, Math.round((Date.parse(payload.finished_at) - Date.parse(payload.started_at)) / 60000)))
  const changes = $derived(saved === 'queued' ? [] : saved.changes)
  const complex = $derived(payload.kind === 'complex')
  const rounds = $derived(Math.max(0, ...payload.exercises.map((e) => e.sets.length)))
  const ups = $derived(changes.filter((c) => c.mastered || c.to_sets !== c.from_sets || c.to_target !== c.from_target))
</script>

<section class="summary">
  <header>
    <Icon name="circle-check" size={36} />
    <h1>Workout done</h1>
    {#if saved === 'queued'}
      <p class="muted">Saved on this phone. It'll sync next time Gymmy can reach the Pi.</p>
    {/if}
  </header>

  <dl class="stats">
    {#if complex}
      <div><dt>Rounds</dt><dd class="num">{rounds}</dd></div>
    {:else}
      <div><dt>Minutes</dt><dd class="num">{minutes}</dd></div>
    {/if}
    <div><dt>Reps</dt><dd class="num">{reps}</dd></div>
    <div><dt>Moved</dt><dd class="num">{Math.round(kg).toLocaleString('en-US')}<small> kg</small></dd></div>
  </dl>

  {#if saved !== 'queued' && saved.swing_unlocked_now}
    <p class="unlock"><Icon name="trophy" size={22} />The swing is unlocked. It's in your next workout.</p>
  {/if}
  {#if saved !== 'queued' && saved.phase_complete_now}
    <p class="unlock"><Icon name="trophy" size={22} />You've hit every target for this phase.</p>
  {/if}

  <section>
    <h2>What you did</h2>
    <ul class="done-list">
      {#each payload.exercises as e (e.slot_id)}
        <li class:skipped={!e.sets.length}>
          <span>{app.exName(e.exercise_id)}</span>
          {#if complex}
            <span class="num">{e.sets.reduce((a, b) => a + b, 0)}{e.per_side ? ' / side' : ''}</span>
          {:else}
            <span class="num">{e.sets.length ? e.sets.join(', ') : 'Skipped'}</span>
          {/if}
        </li>
      {/each}
    </ul>
  </section>

  {#if ups.length}
    <section>
      <h2>Next time</h2>
      <ul class="next">
        {#each ups as c, i (i)}
          <li>
            <Icon name="arrow-up" size={18} />
            {#if c.mastered && c.next_exercise_id}
              <span>{app.exName(c.exercise_id)} mastered. Next: <strong>{app.exName(c.next_exercise_id)}</strong></span>
            {:else if c.mastered}
              <span>{app.exName(c.exercise_id)} maxed out with this bell</span>
            {:else}
              <span>{app.exName(c.exercise_id)} <strong class="num">{fmtTarget(c.to_sets, c.to_target, c.unit, c.per_side)}</strong></span>
            {/if}
          </li>
        {/each}
      </ul>
    </section>
  {:else if saved !== 'queued' && !complex}
    <p class="muted">Same targets next time. Rate an exercise "Just right" or "Too easy" when you hit every set and it'll go up.</p>
  {/if}

  <button class="btn primary big block" onclick={ondone}>Done</button>
</section>

<style>
  .summary {
    display: flex;
    flex-direction: column;
    gap: 22px;
  }
  header {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  header :global(.icon) {
    color: var(--ok);
  }
  .stats {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 10px;
    margin: 0;
  }
  .stats div {
    padding: 12px;
    border-radius: var(--r-md);
    background: var(--plate);
  }
  dt {
    color: var(--dust);
    font-size: var(--fs-sm);
  }
  dd {
    margin: 4px 0 0;
    font-size: 2.4rem;
  }
  dd small {
    font-size: 1rem;
    color: var(--dust);
  }
  .unlock {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 14px;
    border-radius: var(--r-md);
    border: 1px solid var(--effort);
    font-weight: 700;
  }
  .unlock :global(.icon) {
    color: var(--effort);
  }
  section {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  ul {
    list-style: none;
    padding: 0;
  }
  .done-list li {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    padding: 9px 0;
    border-bottom: 1px solid var(--edge);
  }
  .done-list .num {
    font-size: 1.3rem;
  }
  .skipped {
    color: var(--dust);
  }
  .next {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .next li {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .next :global(.icon) {
    color: var(--effort);
  }
  .next .num {
    font-size: 1.3rem;
  }
</style>
