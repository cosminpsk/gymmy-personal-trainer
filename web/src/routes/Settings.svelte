<script lang="ts">
  import Icon from '../components/Icon.svelte'
  import { phaseAction, putSettings } from '../lib/api'
  import { weekdayShort } from '../lib/format'
  import { hardReload } from '../lib/reload'
  import { app } from '../lib/state.svelte'
  import type { Settings } from '../lib/types'

  const s = $derived(app.today!.settings)
  let saving = $state(false)
  let error = $state('')
  let reloading = $state(false)
  const BELLS = [8, 10, 12, 14, 16, 20, 24]

  async function save(patch: Partial<Omit<Settings, 'onboarded' | 'offer_dismissed_week'>>) {
    saving = true
    error = ''
    try {
      await putSettings(patch)
      await app.refresh()
    } catch (e) {
      error = e instanceof Error ? e.message : String(e)
    } finally {
      saving = false
    }
  }

  function toggle(list: number[], d: number) {
    return list.includes(d) ? list.filter((x) => x !== d) : [...list, d].sort((a, b) => a - b)
  }

  async function restartPhase() {
    if (!confirm(`Start ${app.today!.phase.name} again from day one? Your workouts and targets stay; only the phase checklist restarts.`)) return
    saving = true
    try {
      await phaseAction('repeat')
      await app.refresh()
    } finally {
      saving = false
    }
  }
</script>

<main class="page settings">
  <h1>Settings</h1>
  {#if error}<p class="error-line">{error}</p>{/if}

  <div class="grid">
    <section class="card">
      <h2>Training days</h2>
      <p class="muted">Full workouts, about 30 minutes. Leave a day off between them while you're starting out.</p>
      <div class="days week" role="group" aria-label="Training days">
        {#each Array(7) as _, d (d)}
          <button
            class="chip"
            aria-pressed={s.strength_days.includes(d)}
            disabled={saving || s.practice_days.includes(d) || (s.strength_days.length === 1 && s.strength_days.includes(d))}
            onclick={() => save({ strength_days: toggle(s.strength_days, d) })}>{weekdayShort(d)}</button
          >
        {/each}
      </div>
      <h3>Practice days</h3>
      <p class="muted">Short mobility or technique sessions, 10–15 minutes. A gentle way to train more often.</p>
      <div class="days week" role="group" aria-label="Practice days">
        {#each Array(7) as _, d (d)}
          <button
            class="chip"
            aria-pressed={s.practice_days.includes(d)}
            disabled={saving || s.strength_days.includes(d)}
            onclick={() => save({ practice_days: toggle(s.practice_days, d) })}>{weekdayShort(d)}</button
          >
        {/each}
      </div>
      <p class="muted small"><span class="num">{s.strength_days.length + s.practice_days.length}</span> days a week.</p>
    </section>

    <section class="card">
      <h2>Kettlebell</h2>
      <p class="muted">The weight you train with. Change it when you buy a heavier bell.</p>
      <div class="days" role="group" aria-label="Kettlebell weight">
        {#each BELLS as kg (kg)}
          <button class="chip" aria-pressed={s.bell_kg === kg} disabled={saving} onclick={() => save({ bell_kg: kg })}>{kg} kg</button>
        {/each}
      </div>

      <h3>Units for body weight</h3>
      <div class="days" role="group" aria-label="Units">
        <button class="chip" aria-pressed={s.units === 'kg'} disabled={saving} onclick={() => save({ units: 'kg' })}>kg and cm</button>
        <button class="chip" aria-pressed={s.units === 'lb'} disabled={saving} onclick={() => save({ units: 'lb' })}>lb and inches</button>
      </div>

      <label class="switch">
        <span>
          <strong>Timer sounds</strong>
          <span class="muted">Beep and vibrate when rest ends</span>
        </span>
        <input type="checkbox" role="switch" checked={s.sound} disabled={saving} onchange={(e) => save({ sound: e.currentTarget.checked })} />
      </label>
    </section>

    <section class="card">
      <h2>Your data</h2>
      <p class="muted">Download everything as spreadsheets (CSV).</p>
      <div class="row">
        <a class="btn" href="/api/export/sets.csv" download><Icon name="download" size={18} />Workouts</a>
        <a class="btn" href="/api/export/body.csv" download><Icon name="download" size={18} />Body measurements</a>
      </div>
      <h3>Phase</h3>
      <p class="muted">You're in {app.today!.phase.name}, week {app.today!.phase.week}.</p>
      <button class="btn ghost" disabled={saving} onclick={restartPhase}><Icon name="rotate-ccw" size={18} />Restart this phase</button>
    </section>

    <section class="card">
      <h2>App</h2>
      <p class="muted">If something looks out of date, reload to get the latest version. Workouts waiting to sync are kept.</p>
      <button
        class="btn"
        disabled={reloading}
        onclick={() => {
          reloading = true
          hardReload()
        }}><Icon name="refresh-cw" size={18} />Reload app</button
      >
      <details>
        <summary>How the programme works</summary>
        <div class="about">
          <p>
            <strong>Foundation</strong> teaches the basic patterns with full-body workouts three days a week: hinge, squat, push, pull, carry and core.
            <strong>Build</strong> swaps in harder versions of each move. <strong>Split</strong> trains lower body, push, hinge and pull on separate days.
          </p>
          <p>
            Each exercise climbs a ladder: more reps first, then another set, then a harder version. Rate each one honestly. "Too hard" twice and the
            plan steps back; it never adds weight you don't have.
          </p>
          <p>
            A phase ends when you've done enough sessions, spent enough days in it and hit its checkpoints. Then the app offers to add a training day,
            working up toward every day.
          </p>
          <p>The kettlebell swing unlocks once your deadlift is solid: two sessions of 3 × 10 that didn't feel too hard.</p>
          <p class="muted small">Not medical advice. Stop if anything hurts beyond normal muscle effort.</p>
        </div>
      </details>
      <p class="muted small credit">
        Mannequin: <a href="https://github.com/gdquest-demos/godot-3d-mannequin" target="_blank" rel="noopener">GDQuest and contributors</a>, CC-BY 4.0
      </p>
    </section>
  </div>
</main>

<style>
  .settings {
    display: flex;
    flex-direction: column;
    gap: 20px;
  }
  .grid {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  .card {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 18px;
    border-radius: var(--r-lg);
    background: var(--plate);
  }
  h3 {
    margin-top: 8px;
  }
  .days,
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .days .chip {
    min-width: 56px;
  }
  .days.week {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    gap: 6px;
  }
  .days.week .chip {
    min-width: 0;
    padding: 0;
    font-size: var(--fs-sm);
  }
  .chip:disabled:not([aria-pressed='true']) {
    opacity: 0.35;
  }
  .small {
    font-size: var(--fs-sm);
  }
  .small .num {
    font-size: 1.2rem;
    color: var(--chalk);
  }
  .switch {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-top: 8px;
    min-height: var(--tap);
  }
  .switch > span {
    display: flex;
    flex-direction: column;
  }
  .switch input {
    appearance: none;
    flex: none;
    position: relative;
    width: 52px;
    height: 32px;
    min-height: 0;
    padding: 0;
    border-radius: 999px;
    background: var(--muscle-idle);
    border: 0;
    cursor: pointer;
  }
  .switch input::after {
    content: '';
    position: absolute;
    top: 4px;
    left: 4px;
    width: 24px;
    height: 24px;
    border-radius: 50%;
    background: var(--chalk);
    transition: transform 0.15s;
  }
  .switch input:checked {
    background: var(--effort);
  }
  .switch input:checked::after {
    transform: translateX(20px);
  }
  details {
    border-top: 1px solid var(--edge);
    padding-top: 10px;
  }
  summary {
    min-height: var(--tap);
    display: flex;
    align-items: center;
    font-weight: 700;
    cursor: pointer;
  }
  .about {
    display: flex;
    flex-direction: column;
    gap: 10px;
    max-width: 62ch;
  }

  @media (min-width: 768px) {
    .grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      align-items: start;
    }
  }
</style>
