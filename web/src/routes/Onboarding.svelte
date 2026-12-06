<script lang="ts">
  import { setup } from '../lib/api'
  import { parseWeight, weekdayShort } from '../lib/format'
  import { app } from '../lib/state.svelte'
  import type { Units } from '../lib/types'

  let step = $state(0)
  let days = $state<number[]>([0, 2, 4])
  let units = $state<Units>('kg')
  let weightText = $state('')
  let saving = $state(false)
  let error = $state('')

  const weight = $derived(parseWeight(weightText))
  const weightInvalid = $derived(weightText.trim() !== '' && weight === null)

  function toggle(d: number) {
    days = days.includes(d) ? days.filter((x) => x !== d) : [...days, d].sort()
  }

  async function finish() {
    saving = true
    error = ''
    try {
      await setup({ strength_days: days, units, ...(weight ? { weight } : {}) })
      await app.refresh()
    } catch (e) {
      error = e instanceof Error ? e.message : String(e)
    } finally {
      saving = false
    }
  }
</script>

<main class="onboard">
  <div class="steps" aria-hidden="true">
    {#each [0, 1, 2, 3] as i}<span class:on={i <= step}></span>{/each}
  </div>

  {#if step === 0}
    <section>
      <h1>Which days can you train?</h1>
      <p class="muted">Start with three days and a rest day between them. You can add more days later.</p>
      <div class="days" role="group" aria-label="Training days">
        {#each [0, 1, 2, 3, 4, 5, 6] as d}
          <button class="chip" aria-pressed={days.includes(d)} onclick={() => toggle(d)}>{weekdayShort(d)}</button>
        {/each}
      </div>
      <p class="count"><span class="num">{days.length}</span> days a week</p>
      <button class="btn primary big block" disabled={days.length === 0} onclick={() => (step = 1)}>Next</button>
    </section>
  {:else if step === 1}
    <section>
      <h1>Kilograms or pounds?</h1>
      <p class="muted">For your body weight. Your bell is 12&nbsp;kg either way.</p>
      <div class="days" role="group" aria-label="Units">
        <button class="chip wide" aria-pressed={units === 'kg'} onclick={() => (units = 'kg')}>Kilograms</button>
        <button class="chip wide" aria-pressed={units === 'lb'} onclick={() => (units = 'lb')}>Pounds</button>
      </div>
      <div class="row">
        <button class="btn ghost" onclick={() => (step = 0)}>Back</button>
        <button class="btn primary big grow" onclick={() => (step = 2)}>Next</button>
      </div>
    </section>
  {:else if step === 2}
    <section>
      <h1>What do you weigh today?</h1>
      <p class="muted">Optional. It's the start of your weight trend. You can add it later, or from a smart scale.</p>
      <label class="weight">
        <input inputmode="decimal" autocomplete="off" placeholder="0.0" bind:value={weightText} aria-invalid={weightInvalid} />
        <span>{units}</span>
      </label>
      {#if weightInvalid}<p class="error-line">Enter a number, like 82.5</p>{/if}
      <div class="row">
        <button class="btn ghost" onclick={() => (step = 1)}>Back</button>
        <button class="btn primary big grow" disabled={weightInvalid} onclick={() => (step = 3)}>{weight ? 'Next' : 'Skip'}</button>
      </div>
    </section>
  {:else}
    <section>
      <h1>How your plan works</h1>
      <ol class="phases">
        <li><strong>Foundation</strong> <span class="muted">Full-body sessions that teach the key moves: deadlift, goblet squat, row, press and get-up.</span></li>
        <li><strong>Build</strong> <span class="muted">Still full body, with more work and harder versions like one-arm swings and full get-ups.</span></li>
        <li><strong>Split</strong> <span class="muted">Days that focus on lower body, push, hinge and pull.</span></li>
      </ol>
      <p class="muted">Rate each exercise when you finish it. Your ratings decide next session's reps. The swing unlocks once your deadlift is solid.</p>
      {#if error}<p class="error-line">{error}</p>{/if}
      <div class="row">
        <button class="btn ghost" onclick={() => (step = 2)}>Back</button>
        <button class="btn primary big grow" disabled={saving} onclick={finish}>Start training</button>
      </div>
    </section>
  {/if}
</main>

<style>
  .onboard {
    max-width: 560px;
    margin: 0 auto;
    min-height: 100dvh;
    padding: calc(env(safe-area-inset-top) + 24px) var(--gutter) calc(env(safe-area-inset-bottom) + 24px);
    display: flex;
    flex-direction: column;
    gap: 32px;
  }
  .steps {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 6px;
  }
  .steps span {
    height: 4px;
    border-radius: 2px;
    background: var(--edge);
  }
  .steps span.on {
    background: var(--effort);
  }
  section {
    display: flex;
    flex-direction: column;
    gap: 20px;
  }
  h1 {
    font-size: 2rem;
  }
  .days {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .chip.wide {
    flex: 1;
  }
  .count {
    color: var(--dust);
  }
  .count .num {
    font-size: 2.5rem;
    color: var(--chalk);
    margin-right: 4px;
  }
  .row {
    display: flex;
    gap: 12px;
    margin-top: 8px;
  }
  .grow {
    flex: 1;
  }
  .weight {
    display: flex;
    align-items: baseline;
    gap: 10px;
  }
  .weight input {
    width: 9ch;
    min-height: 72px;
    font-family: var(--font-num);
    font-size: 3rem;
    font-weight: 800;
    text-align: right;
  }
  .weight span {
    font-size: var(--fs-lg);
    color: var(--dust);
  }
  .phases {
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding-left: 1.4em;
  }
  .phases li::marker {
    color: var(--effort);
    font-family: var(--font-num);
    font-weight: 800;
  }
  .phases strong {
    display: block;
    font-size: var(--fs-md);
  }
</style>
