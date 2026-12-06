<script lang="ts">
  import BarChart from '../components/BarChart.svelte'
  import BodyMap from '../components/BodyMap.svelte'
  import BodyMetricSheet from '../components/BodyMetricSheet.svelte'
  import Icon from '../components/Icon.svelte'
  import LineChart from '../components/LineChart.svelte'
  import { deleteBody, getBody, getProgress, listSessions, phaseAction } from '../lib/api'
  import { fmtDate, fmtKg, toUnit } from '../lib/format'
  import { normalise } from '../lib/muscles'
  import { app } from '../lib/state.svelte'
  import type { BodyMetric, Progress, SessionSummary } from '../lib/types'

  const units = $derived(app.today?.settings.units ?? 'kg')
  let progress = $state<Progress | null>(null)
  let body = $state<{ metrics: BodyMetric[]; avg7: { date: string; weight_kg: number }[] } | null>(null)
  let sessions = $state<SessionSummary[]>([])
  let more = $state(true)
  let loadingMore = $state(false)
  let error = $state('')
  let weighOpen = $state(false)
  let barMode = $state<'sessions' | 'volume'>('sessions')
  let busy = $state(false)

  async function load() {
    try {
      const [p, b, s] = await Promise.all([getProgress(), getBody(180), listSessions()])
      progress = p
      body = b
      sessions = s.sessions
      more = s.sessions.length === 20
      error = ''
    } catch (e) {
      error = e instanceof Error ? e.message : String(e)
    }
  }
  $effect(() => {
    load()
  })

  async function loadMore() {
    loadingMore = true
    try {
      const s = await listSessions(sessions[sessions.length - 1]?.id)
      sessions = [...sessions, ...s.sessions]
      more = s.sessions.length === 20
    } finally {
      loadingMore = false
    }
  }

  async function reloadBody() {
    body = await getBody(180)
  }

  async function removeMetric(m: BodyMetric) {
    if (!confirm(`Delete the ${fmtDate(m.measured_at.slice(0, 10))} entry?`)) return
    await deleteBody(m.id)
    await reloadBody()
  }

  async function moveOn(early: boolean) {
    const msg = early
      ? "Move on before ticking everything off? The next phase uses harder moves. If one feels like too much, rate it 'Too hard' twice and the plan steps it back."
      : 'Start the next phase?'
    if (!confirm(msg)) return
    busy = true
    try {
      await phaseAction(early ? 'early' : 'advance')
      await Promise.all([app.refresh(), load()])
    } finally {
      busy = false
    }
  }

  const g = $derived(progress?.gate)
  const phaseName = $derived(app.catalog?.phases.find((p) => p.id === g?.phase)?.name ?? '')
  const weekLabel = (d: string) => {
    const [, m, day] = d.split('-').map(Number)
    return `${day}/${m}`
  }
  const bars = $derived(
    (progress?.weeks ?? []).map((w) => ({ label: weekLabel(w.week_start), value: barMode === 'sessions' ? w.sessions : w.volume_kg })),
  )
  const weights = $derived((body?.metrics ?? []).filter((m) => m.weight_kg !== null))
  const waists = $derived((body?.metrics ?? []).filter((m) => m.waist_cm !== null))
  const dots = $derived(weights.map((m) => ({ date: m.measured_at.slice(0, 10), value: toUnit(m.weight_kg!, units) })))
  const avgLine = $derived((body?.avg7 ?? []).map((a) => ({ date: a.date, value: toUnit(a.weight_kg, units) })))
  const latestAvg = $derived(avgLine[avgLine.length - 1]?.value)
  const firstAvg = $derived(avgLine[0]?.value)
  const waistIn = (cm: number) => (units === 'lb' ? `${(cm / 2.54).toFixed(1)} in` : `${cm.toFixed(1)} cm`)
  const fmtBest = (v: number, unit: string, perSide: boolean) => `${v}${unit === 'secs' ? ' s' : ''}${perSide ? ' / side' : ''}`
  const recent = $derived([...(body?.metrics ?? [])].reverse().slice(0, 6))
</script>

<main class="page progress">
  <header class="top">
    <h1>Progress</h1>
    <button class="btn" onclick={() => (weighOpen = true)}><Icon name="scale" size={18} />Log weight</button>
  </header>

  {#if error}
    <p class="error-line">Couldn't load progress: {error} <button class="btn" onclick={load}>Try again</button></p>
  {:else if !progress || !body}
    <p class="muted">Loading…</p>
  {:else}
    <div class="grid">
      {#if g}
        <section class="card phase">
          <h2>{phaseName}</h2>
          {#if g.final}
            <p class="muted">The last phase. Keep rotating the four days; each move keeps getting harder.</p>
          {:else}
            <div class="meters">
              <div>
                <span class="num big">{g.sessions}<small>/{g.min_sessions}</small></span>
                <span class="muted">sessions</span>
              </div>
              <div>
                <span class="num big">{Math.min(g.days, g.min_days)}<small>/{g.min_days}</small></span>
                <span class="muted">days in phase</span>
              </div>
            </div>
            <ul class="bench">
              {#each g.benchmarks as b (b.label)}
                <li class:met={b.met}>
                  <Icon name={b.met ? 'circle-check' : 'dumbbell'} size={18} />
                  <span>{b.label}{#if !b.met && b.best}<span class="muted">, best so far {b.best}</span>{/if}</span>
                </li>
              {/each}
            </ul>
            {#if g.met}
              <button class="btn primary block" disabled={busy} onclick={() => moveOn(false)}>Start the next phase</button>
            {:else}
              <button class="btn ghost block" disabled={busy} onclick={() => moveOn(true)}>Move on early</button>
              <p class="muted small">Only if this feels easy. Most people need the full phase.</p>
            {/if}
          {/if}
        </section>
      {/if}

      <section class="card">
        <div class="head">
          <h2>Last 12 weeks</h2>
          <div class="seg" role="group" aria-label="Show">
            <button class="chip" aria-pressed={barMode === 'sessions'} onclick={() => (barMode = 'sessions')}>Sessions</button>
            <button class="chip" aria-pressed={barMode === 'volume'} onclick={() => (barMode = 'volume')}>Weight moved</button>
          </div>
        </div>
        <BarChart {bars} counts={barMode === 'sessions'} fmt={(v) => (barMode === 'sessions' ? String(v) : v >= 1000 ? `${v / 1000}t` : String(v))} label="{barMode === 'sessions' ? 'Sessions' : 'Kilograms moved'} per week" />
        <p class="muted small">
          <span class="num tot">{progress.totals.sessions}</span> session{progress.totals.sessions === 1 ? "" : "s"} and <span class="num tot">{fmtKg(progress.totals.volume_kg)}</span> moved in total.
          {#if progress.streak_weeks > 0}{progress.streak_weeks} week{progress.streak_weeks > 1 ? 's' : ''} on target in a row.{/if}
        </p>
      </section>

      <section class="card">
        <h2>Worked this week</h2>
        {#if Object.keys(progress.muscles_week).length}
          <BodyMap intensities={normalise(progress.muscles_week)} size="md" />
        {:else}
          <p class="muted">Nothing yet this week. Your first workout lights up the muscles it trains.</p>
        {/if}
      </section>

      <section class="card">
        <div class="head">
          <h2>Body weight</h2>
          {#if latestAvg !== undefined}
            <p><span class="num big">{latestAvg.toFixed(1)}</span> <span class="muted">{units}, 7-day average</span></p>
          {/if}
        </div>
        {#if weights.length}
          <LineChart {dots} line={avgLine} fmt={(v) => v.toFixed(v % 1 ? 1 : 0)} label="Body weight in {units}" />
          {#if firstAvg !== undefined && latestAvg !== undefined && avgLine.length > 1}
            <p class="muted small">
              {latestAvg - firstAvg <= 0 ? 'Down' : 'Up'} {Math.abs(latestAvg - firstAvg).toFixed(1)} {units} since {fmtDate(avgLine[0].date)}. Dots are single days; the line is the average.
            </p>
          {/if}
        {:else}
          <p class="muted">Log your weight a few mornings a week to see the trend.</p>
        {/if}
        {#if recent.length}
          <ul class="entries">
            {#each recent as m (m.id)}
              <li>
                <span>{fmtDate(m.measured_at.slice(0, 10))}{#if m.source === 'scale'} <span class="muted">(scale)</span>{/if}</span>
                <span class="num">{m.weight_kg !== null ? `${toUnit(m.weight_kg, units).toFixed(1)} ${units}` : ''}</span>
                <span class="muted">{m.waist_cm !== null ? `waist ${waistIn(m.waist_cm)}` : ''}</span>
                <button class="icon-btn plain" aria-label="Delete entry" onclick={() => removeMetric(m)}><Icon name="trash-2" size={18} /></button>
              </li>
            {/each}
          </ul>
        {/if}
        {#if waists.length > 1}
          <p class="muted small">Waist: {waistIn(waists[0].waist_cm!)} on {fmtDate(waists[0].measured_at.slice(0, 10))}, now {waistIn(waists[waists.length - 1].waist_cm!)}.</p>
        {/if}
      </section>

      <section class="card">
        <h2>Personal bests</h2>
        {#if progress.bests.length}
          <ul class="bests">
            {#each progress.bests as b (b.exercise_id)}
              <li>
                <a href="#/library/{b.exercise_id}">
                  <span class="name">{app.exName(b.exercise_id)}</span>
                  <span class="muted small">{b.sessions} session{b.sessions > 1 ? 's' : ''}, last {fmtDate(b.last_date)}</span>
                </a>
                <span class="val"><span class="num">{fmtBest(b.best_set, b.unit, b.per_side)}</span><span class="muted small">best set</span></span>
              </li>
            {/each}
          </ul>
        {:else}
          <p class="muted">Your best sets show up here after your first workout.</p>
        {/if}
      </section>

      <section class="card history">
        <h2>History</h2>
        {#if sessions.length}
          <ul>
            {#each sessions as s (s.id)}
              <li>
                <a href="#/history/{s.id}">
                  <span>
                    <span class="name">{s.name}</span>
                    <span class="muted small">{fmtDate(s.date)}, {s.exercises} exercise{s.exercises === 1 ? '' : 's'}</span>
                  </span>
                  <span class="num">{s.volume_kg ? fmtKg(s.volume_kg) : ''}</span>
                  <Icon name="chevron-right" size={18} />
                </a>
              </li>
            {/each}
          </ul>
          {#if more}<button class="btn ghost block" disabled={loadingMore} onclick={loadMore}>Show older workouts</button>{/if}
        {:else}
          <p class="muted">No workouts yet. Your first one is on the Today tab.</p>
        {/if}
      </section>
    </div>
  {/if}
</main>

<BodyMetricSheet bind:open={weighOpen} {units} onsaved={reloadBody} />

<style>
  .progress {
    display: flex;
    flex-direction: column;
    gap: 20px;
  }
  .top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
  }
  .top .btn {
    white-space: nowrap;
    padding: 0 14px;
  }
  .grid {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  .card {
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 18px;
    border-radius: var(--r-lg);
    background: var(--plate);
    min-width: 0;
  }
  .head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 8px;
  }
  .seg {
    display: flex;
    gap: 6px;
  }
  .seg .chip {
    min-height: 40px;
    font-size: var(--fs-sm);
  }
  .small {
    font-size: var(--fs-sm);
  }
  .big {
    font-size: 2.6rem;
  }
  .big small {
    font-size: 1.4rem;
    color: var(--dust);
  }
  .tot {
    font-size: 1.15rem;
    color: var(--chalk);
  }
  .meters {
    display: flex;
    gap: 28px;
  }
  .meters > div {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .bench,
  .bests,
  .entries,
  .history ul {
    list-style: none;
    padding: 0;
    display: flex;
    flex-direction: column;
  }
  .bench {
    gap: 8px;
  }
  .bench li {
    display: flex;
    gap: 10px;
    align-items: flex-start;
    color: var(--dust);
  }
  .bench li :global(.icon) {
    flex: none;
    margin-top: 3px;
  }
  .bench li.met {
    color: var(--chalk);
  }
  .bench li.met :global(.icon) {
    color: var(--ok);
  }
  .entries li {
    display: grid;
    grid-template-columns: 1fr auto 1fr auto;
    align-items: center;
    gap: 10px;
    border-top: 1px solid var(--edge);
  }
  .entries .num {
    font-size: 1.25rem;
  }
  .bests li {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    padding: 10px 0;
    border-top: 1px solid var(--edge);
  }
  .bests a,
  .history a {
    display: flex;
    flex-direction: column;
    text-decoration: none;
    min-width: 0;
  }
  .name {
    font-weight: 700;
    display: block;
  }
  .val {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    white-space: nowrap;
  }
  .val .num {
    font-size: 1.5rem;
  }
  .history a {
    flex-direction: row;
    align-items: center;
    gap: 12px;
    min-height: 60px;
    border-top: 1px solid var(--edge);
  }
  .history a > span:first-child {
    flex: 1;
    display: flex;
    flex-direction: column;
  }
  .history .num {
    font-size: 1.2rem;
    color: var(--dust);
  }

  @media (min-width: 768px) {
    .grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      align-items: start;
    }
  }
</style>
