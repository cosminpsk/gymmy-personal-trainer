<script lang="ts">
  import BodyMap from '../components/BodyMap.svelte'
  import BodyMetricSheet from '../components/BodyMetricSheet.svelte'
  import Icon from '../components/Icon.svelte'
  import PhaseCard from '../components/PhaseCard.svelte'
  import WeekDots from '../components/WeekDots.svelte'
  import { offer as offerAction } from '../lib/api'
  import { fmtReps, fmtTarget, localDate, weekdayLong } from '../lib/format'
  import { outbox } from '../lib/outbox.svelte'
  import { player } from '../lib/player.svelte'
  import { go } from '../lib/router.svelte'
  import { app } from '../lib/state.svelte'
  import { unlockAudio } from '../lib/timer'
  import type { SessionPlan } from '../lib/types'

  const t = $derived(app.today!)
  let weighOpen = $state(false)
  let offerBusy = $state(false)

  $effect(() => {
    if (!player.active) player.resume()
    if (outbox.pending)
      outbox.flush().then((r) => {
        if (r.synced) void app.refresh()
      })
  })

  const doneStrength = $derived(t.today.done.includes('strength'))
  // Complexes are extra, every day: they don't stand in for the day's programme.
  const doneAny = $derived(t.today.done.some((k) => k !== 'complex'))
  const doneComplex = $derived(t.today.done.includes('complex'))
  const weekDone = $derived(t.week.reduce((n, d) => n + d.done.filter((k) => k !== 'complex').length, 0))
  const isRest = $derived(t.today.kind === 'rest')
  const nextPhase = $derived.by(() => {
    const ps = app.catalog?.phases ?? []
    const i = ps.findIndex((p) => p.id === t.phase.id)
    return ps[i + 1]?.name ?? ''
  })

  function start(plan: SessionPlan) {
    unlockAudio()
    if (player.active && !confirm('You have a workout in progress. Start a new one instead?')) return
    player.start(plan, localDate())
    go('#/workout')
  }

  async function answerOffer(a: 'accept' | 'dismiss') {
    offerBusy = true
    try {
      await offerAction(a)
      await app.refresh()
    } finally {
      offerBusy = false
    }
  }
</script>

{#snippet complexCard(plan: SessionPlan)}
  <section class="plan complex">
    <div class="plan-head">
      <div>
        <p class="kicker">Every day</p>
        <h2>{plan.name}</h2>
        <p class="muted">
          {plan.amrap_mins}-minute AMRAP: as many rounds as you can, resting when you need to.
          {#if plan.best_rounds}Best <span class="num">{plan.best_rounds}</span> rounds, last time <span class="num">{plan.last_rounds}</span>.{/if}
        </p>
      </div>
      <BodyMap intensities={plan.muscles} size="sm" captions={false} />
    </div>
    <ol class="moves">
      {#each plan.exercises as e (e.slot_id)}
        <li>
          <a href="#/library/{e.exercise_id}">{app.exName(e.exercise_id)}</a>
          <span class="target num">{fmtReps(e.target, e.unit, e.per_side)}</span>
        </li>
      {/each}
    </ol>
    {#if doneComplex}
      <p class="done-line"><Icon name="circle-check" size={20} />Done today.</p>
    {/if}
    <button class="btn big block" class:primary={!doneComplex} class:ghost={doneComplex} onclick={() => start(plan)}>
      <Icon name="play" />{doneComplex ? 'Go again' : `Start ${plan.name}`}
    </button>
  </section>
{/snippet}

{#snippet planCard(plan: SessionPlan, primary: boolean, cta: string)}
  <section class="plan" class:primary>
    <div class="plan-head">
      <div>
        <h2>{plan.name}</h2>
        <p class="muted">About {plan.est_minutes} minutes, {plan.exercises.length} exercises{plan.finisher ? ' and a finisher' : ''}</p>
      </div>
      <BodyMap intensities={plan.muscles} size="sm" captions={false} />
    </div>
    <ol class="moves">
      {#each plan.exercises as e (e.slot_id)}
        <li>
          <a href="#/library/{e.exercise_id}">{app.exName(e.exercise_id)}</a>
          <span class="target num">{fmtTarget(e.sets, e.target, e.unit, e.per_side)}</span>
        </li>
      {/each}
      {#if plan.finisher}
        <li class="fin">
          <span>{plan.finisher.name}</span>
          <span class="target num">{plan.finisher.rounds} rounds</span>
        </li>
      {/if}
    </ol>
    <button class="btn big block" class:primary onclick={() => start(plan)}><Icon name="play" />{cta}</button>
  </section>
{/snippet}

<main class="page today">
  <header class="top">
    <div>
      <p class="muted">{weekdayLong(t.week.find((d) => d.date === t.date)?.weekday ?? 0)}</p>
      <h1>{t.phase.name} <span class="wk">week {t.phase.week}</span></h1>
    </div>
    <button class="btn" onclick={() => (weighOpen = true)}><Icon name="scale" size={18} />Log weight</button>
  </header>

  {#if outbox.pending}
    <p class="banner"><Icon name="wifi-off" size={18} />{outbox.pending} workout{outbox.pending > 1 ? 's' : ''} saved on this phone, waiting to sync.</p>
  {/if}

  <div class="grid">
    <div class="main-col">
      {#if player.active}
        <section class="resume">
          <div>
            <h2>Workout in progress</h2>
            <p class="muted">{player.active.plan.name}, started {new Date(player.active.startedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</p>
          </div>
          <div class="row">
            <button class="btn primary big" onclick={() => go('#/workout')}><Icon name="play" />Resume</button>
            <button class="btn ghost" onclick={() => confirm('Discard this workout? Logged sets will be lost.') && player.discard()}>Discard</button>
          </div>
        </section>
      {/if}

      {#if t.phase_complete}
        <PhaseCard phaseName={t.phase.name} nextName={nextPhase} />
      {/if}

      {#if doneStrength}
        <section class="done">
          <Icon name="circle-check" size={28} />
          <div>
            <h2>Done for today</h2>
            <p class="muted">Rest and eat well. Next up: {t.plan.name}.</p>
          </div>
        </section>
        {#if !t.today.done.includes('practice')}
          {@render planCard(t.practice, false, 'Optional practice')}
        {/if}
      {:else if isRest}
        <section class="rest-note">
          <h2>Rest day</h2>
          <p class="muted">
            {#if doneAny}Practice done. Nice.{:else}Recovery is when you get stronger. A short practice keeps the habit going.{/if}
          </p>
        </section>
        {#if !doneAny}{@render planCard(t.practice, true, 'Start practice')}{/if}
        {@render planCard(t.plan, false, 'Train anyway')}
      {:else}
        {@render planCard(t.plan, true, 'Start workout')}
      {/if}

      {#each t.complexes ?? [] as c (c.template_id)}
        {@render complexCard(c)}
      {/each}
    </div>

    <div class="side-col">
      <section class="week-card">
        <div class="week-head">
          <h3>This week</h3>
          <p class="muted">
            {weekDone} of {t.target} sessions
          </p>
        </div>
        <WeekDots week={t.week} today={t.date} />
        {#if t.streak_weeks > 0}
          <p class="streak"><Icon name="flame" size={18} /><span><span class="num">{t.streak_weeks}</span> week{t.streak_weeks > 1 ? 's' : ''} on target</span></p>
        {/if}
      </section>

      {#if t.offer}
        <section class="offer">
          <h3>Ready for {t.offer.to} days a week?</h3>
          <p class="muted">
            Add a {t.offer.adds === 'practice' ? 'short practice day' : 'strength day'} on {weekdayLong(t.offer.weekday)}s.
            {t.offer.adds === 'practice' ? 'Practice days are 10–15 minutes of mobility and technique.' : ''}
            You can change days in Settings.
          </p>
          <div class="row">
            <button class="btn primary" disabled={offerBusy} onclick={() => answerOffer('accept')}>Add {weekdayLong(t.offer.weekday)}</button>
            <button class="btn ghost" disabled={offerBusy} onclick={() => answerOffer('dismiss')}>Not now</button>
          </div>
        </section>
      {/if}

      <section class="gate">
        <h3>Toward {t.gate.final ? 'your goals' : `the end of ${t.phase.name}`}</h3>
        {#if t.gate.final}
          <p class="muted">Split is the last phase. Keep rotating the days; the plan keeps making each move harder.</p>
        {:else}
          <ul>
            <li class:met={t.gate.sessions >= t.gate.min_sessions}><Icon name={t.gate.sessions >= t.gate.min_sessions ? 'circle-check' : 'dumbbell'} size={18} />{t.gate.sessions} of {t.gate.min_sessions} sessions</li>
            {#each t.gate.benchmarks as b (b.label)}
              <li class:met={b.met}><Icon name={b.met ? 'circle-check' : 'dumbbell'} size={18} />{b.label}{#if b.best && !b.met}<span class="muted">, best {b.best}</span>{/if}</li>
            {/each}
          </ul>
        {/if}
      </section>
    </div>
  </div>
</main>

<BodyMetricSheet bind:open={weighOpen} units={t.settings.units} />

<style>
  .today {
    display: flex;
    flex-direction: column;
    gap: 20px;
  }
  .top {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 12px;
  }
  .top h1 {
    font-size: 1.9rem;
  }
  .top .btn {
    flex: none;
    white-space: nowrap;
    padding: 0 14px;
  }
  .wk {
    display: block;
    font-size: var(--fs-md);
    font-weight: 700;
    color: var(--dust);
    letter-spacing: 0;
  }
  .banner {
    display: flex;
    gap: 8px;
    align-items: center;
    padding: 10px 14px;
    border-radius: var(--r-md);
    background: var(--plate);
    color: var(--dust);
    font-size: var(--fs-sm);
  }
  .grid,
  .main-col,
  .side-col {
    display: flex;
    flex-direction: column;
    gap: 20px;
  }
  section {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .plan {
    padding: 18px;
    border-radius: var(--r-lg);
    background: var(--plate);
  }
  .plan.primary {
    border: 1px solid var(--edge);
  }
  .plan.complex {
    border: 1px solid var(--effort);
  }
  .kicker {
    color: var(--effort);
    font-weight: 700;
    font-size: var(--fs-sm);
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }
  .done-line {
    display: flex;
    align-items: center;
    gap: 8px;
    font-weight: 700;
  }
  .done-line :global(.icon) {
    color: var(--ok);
  }
  .plan-head {
    display: flex;
    justify-content: space-between;
    gap: 12px;
  }
  .plan-head h2 {
    font-size: 1.6rem;
  }
  .moves {
    list-style: none;
    padding: 0;
    display: flex;
    flex-direction: column;
  }
  .moves li {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 12px;
    padding: 10px 0;
    border-top: 1px solid var(--edge);
  }
  .moves a {
    text-decoration: none;
    font-weight: 700;
  }
  .moves .fin {
    color: var(--dust);
  }
  .target {
    font-size: 1.35rem;
    white-space: nowrap;
  }
  .resume {
    padding: 18px;
    border-radius: var(--r-lg);
    border: 2px solid var(--effort);
    background: var(--plate);
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
  .done {
    flex-direction: row;
    align-items: center;
    gap: 14px;
    padding: 18px;
    border-radius: var(--r-lg);
    background: var(--plate);
  }
  .done :global(.icon) {
    color: var(--ok);
  }
  .rest-note {
    gap: 4px;
  }
  .week-card,
  .offer,
  .gate {
    padding: 16px;
    border-radius: var(--r-lg);
    border: 1px solid var(--edge);
  }
  .week-head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
  }
  .streak {
    display: flex;
    align-items: center;
    gap: 8px;
    color: var(--dust);
  }
  .streak :global(.icon) {
    color: var(--effort);
  }
  .streak .num {
    font-size: 1.4rem;
    color: var(--chalk);
  }
  .gate ul {
    list-style: none;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .gate li {
    display: flex;
    align-items: center;
    gap: 10px;
    color: var(--dust);
  }
  .gate li.met {
    color: var(--chalk);
  }
  .gate li.met :global(.icon) {
    color: var(--ok);
  }

  @media (min-width: 768px) {
    .grid {
      display: grid;
      grid-template-columns: minmax(0, 1.4fr) minmax(280px, 1fr);
      align-items: start;
      gap: 24px;
    }
  }
</style>
