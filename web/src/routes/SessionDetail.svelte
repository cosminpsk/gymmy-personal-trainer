<script lang="ts">
  import Icon from '../components/Icon.svelte'
  import { deleteSession, getSession } from '../lib/api'
  import { fmtDate, fmtKg } from '../lib/format'
  import { go, router } from '../lib/router.svelte'
  import { app } from '../lib/state.svelte'
  import type { SessionDetail } from '../lib/types'

  const id = $derived(Number(router.route.path.split('/')[2]))
  let s = $state<SessionDetail | null>(null)
  let error = $state('')
  let deleting = $state(false)

  $effect(() => {
    const want = id
    s = null
    error = ''
    getSession(want)
      .then((x) => (s = x))
      .catch((e) => (error = e instanceof Error ? e.message : String(e)))
  })

  const minutes = $derived(s ? Math.max(1, Math.round((Date.parse(s.finished_at) - Date.parse(s.started_at)) / 60000)) : 0)
  const volume = $derived(
    s ? s.exercises.reduce((t, e) => t + (e.unit === 'reps' ? e.sets.reduce((a, b) => a + b, 0) * (e.per_side ? 2 : 1) * e.load_kg : 0), 0) : 0,
  )
  const complex = $derived(s?.kind === 'complex')
  const rounds = $derived(s ? Math.max(0, ...s.exercises.map((e) => e.sets.length)) : 0)
  const ratingText = { easy: 'Too easy', ok: 'Just right', hard: 'Too hard', '': '' } as const
  const finisherName = $derived(app.catalog?.finishers?.find((f) => f.id === s?.finisher?.finisher_id)?.name ?? 'Finisher')

  async function remove() {
    if (!confirm('Delete this workout? Your targets will be worked out again without it.')) return
    deleting = true
    try {
      await deleteSession(id)
      await app.refresh()
      go('#/progress')
    } catch (e) {
      error = e instanceof Error ? e.message : String(e)
      deleting = false
    }
  }
</script>

<main class="page detail">
  <a class="back" href="#/progress"><Icon name="chevron-left" size={20} />Progress</a>
  {#if error}
    <p class="error-line">{error}</p>
  {:else if !s}
    <p class="muted">Loading…</p>
  {:else}
    <header>
      <p class="muted">{fmtDate(s.date)}</p>
      <h1>{s.name}</h1>
      <p class="stats">
        {#if complex}<span><span class="num">{rounds}</span> rounds</span>{/if}
        <span><span class="num">{minutes}</span> min</span>
        {#if volume}<span><span class="num">{fmtKg(volume)}</span> moved</span>{/if}
      </p>
    </header>

    <ul class="exs">
      {#each s.exercises as e, i (i)}
        <li>
          <div class="row">
            <a href="#/library/{e.exercise_id}" class="name">{app.exName(e.exercise_id)}</a>
            {#if e.rating}<span class="rating {e.rating}">{ratingText[e.rating]}</span>{/if}
          </div>
          {#if complex}
            <p class="sets"><span class="num">{e.sets.reduce((a, b) => a + b, 0)}</span><span class="muted">{e.per_side ? 'per side, ' : ''}{e.target} a round{e.load_kg ? `, ${e.load_kg} kg` : ''}</span></p>
          {:else if e.sets.length}
            <p class="sets">
              {#each e.sets as v, j (j)}<span class="num" class:short={v < e.target}>{v}</span>{/each}
              <span class="muted">target {e.target_sets} × {e.target}{e.unit === 'secs' ? ' s' : ''}{e.per_side ? ' / side' : ''}{e.load_kg ? `, ${e.load_kg} kg` : ''}</span>
            </p>
          {:else}
            <p class="muted">Skipped</p>
          {/if}
        </li>
      {/each}
      {#if s.finisher}
        <li>
          <div class="row">
            <span class="name">{finisherName}</span>
            {#if s.finisher.rating}<span class="rating {s.finisher.rating}">{ratingText[s.finisher.rating]}</span>{/if}
          </div>
          <p class="muted">{s.finisher.rounds_done} of {s.finisher.rounds_planned} rounds</p>
        </li>
      {/if}
    </ul>

    <button class="btn ghost danger" disabled={deleting} onclick={remove}><Icon name="trash-2" size={18} />Delete workout</button>
  {/if}
</main>

<style>
  .detail {
    display: flex;
    flex-direction: column;
    gap: 18px;
    max-width: 760px;
  }
  .back {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-height: var(--tap);
    align-self: flex-start;
    color: var(--dust);
    font-weight: 700;
    text-decoration: none;
  }
  .stats {
    display: flex;
    gap: 18px;
    margin-top: 8px;
    color: var(--dust);
  }
  .stats .num {
    font-size: 1.6rem;
    color: var(--chalk);
  }
  .exs {
    list-style: none;
    padding: 0;
    display: flex;
    flex-direction: column;
  }
  .exs li {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 14px 0;
    border-top: 1px solid var(--edge);
  }
  .row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
  }
  .name {
    font-weight: 700;
    text-decoration: none;
  }
  .rating {
    font-size: var(--fs-sm);
    font-weight: 700;
    color: var(--dust);
  }
  .rating.hard {
    color: #ff8fa6;
  }
  .rating.easy {
    color: var(--ok);
  }
  .sets {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 8px;
  }
  .sets .num {
    display: inline-grid;
    place-items: center;
    min-width: 40px;
    height: 40px;
    border-radius: var(--r-sm);
    background: var(--effort);
    color: var(--effort-ink);
    font-size: 1.4rem;
  }
  .sets .num.short {
    background: var(--effort-faint);
    color: var(--chalk);
  }
  .sets .muted {
    font-size: var(--fs-sm);
    margin-left: 4px;
  }
  .danger {
    align-self: flex-start;
    color: #ff8fa6;
  }
</style>
