<script lang="ts">
  import BodyMetricSheet from '../components/BodyMetricSheet.svelte'
  import Icon from '../components/Icon.svelte'
  import MoveThumb from '../components/MoveThumb.svelte'
  import PhaseCard from '../components/PhaseCard.svelte'
  import PlanHero from '../components/PlanHero.svelte'
  import PlanPath from '../components/PlanPath.svelte'
  import Reminder from '../components/Reminder.svelte'
  import WalkCard from '../components/WalkCard.svelte'
  import WeekDots from '../components/WeekDots.svelte'
  import { offer as offerAction } from '../lib/api'
  import { unlockVoice } from '../lib/coach'
  import { localDate, weekdayLong } from '../lib/format'
  import { outbox } from '../lib/outbox.svelte'
  import { player } from '../lib/player.svelte'
  import { pushSupport } from '../lib/push'
  import { go } from '../lib/router.svelte'
  import { app } from '../lib/state.svelte'
  import { unlockAudio } from '../lib/timer'
  import type { SessionPlan } from '../lib/types'

  const t = $derived(app.today!)
  let weighOpen = $state(false)
  let offerBusy = $state(false)
  let anyway = $state(false) // the next workout on an easy day

  $effect(() => {
    if (!player.active) player.resume()
    if (outbox.pending)
      outbox.flush().then((r) => {
        if (r.synced) void app.refresh()
      })
  })

  const trained = $derived(t.today.done.some((k) => k !== 'walk'))
  const walked = $derived(t.today.done.includes('walk'))
  const weekday = $derived(t.week.find((d) => d.date === t.date)?.weekday ?? 0)
  const nextNo = $derived(t.status.plan_done + 1)
  const nextDay = $derived(t.week.find((d) => d.date > t.date && d.planned)?.weekday ?? t.settings.strength_days[0])
  const kicker = $derived(`Workout ${nextNo} of ${t.status.plan_size} · ${t.phase.name}`)
  const nextPhase = $derived.by(() => {
    const ps = app.catalog?.phases ?? []
    return ps[ps.findIndex((p) => p.id === t.phase.id) + 1]
  })
  const headline = $derived.by(() => {
    if (trained) return 'Done for today'
    if (t.today.kind === 'easy') return 'Easy day'
    return t.status.plan_done === 0 ? 'Day one' : 'Time to train'
  })

  const NUDGE_KEY = 'gymmy.reminder-asked'
  let asked = $state(typeof localStorage !== 'undefined' && !!localStorage.getItem(NUDGE_KEY))
  const askReminder = $derived(!asked && !t.settings.remind_at && pushSupport() !== 'no')
  function dismissReminder() {
    asked = true
    localStorage.setItem(NUDGE_KEY, '1')
  }

  function start(plan: SessionPlan) {
    if (player.active && !confirm('You have a workout in progress. Start a new one instead?')) return
    unlockAudio()
    unlockVoice()
    player.start(plan, localDate(), (id) => app.exercise(id)?.per_side ?? false)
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

{#snippet mini(plan: SessionPlan, title: string, text: string)}
  <button class="mini" onclick={() => start(plan)}>
    <MoveThumb id={plan.exercises[0]?.exercise_id ?? ''} size={60} />
    <span><strong>{title}</strong><span class="muted">{text}</span></span>
    <Icon name="play" size={20} />
  </button>
{/snippet}

<main class="page today">
  <header class="top">
    <div>
      <p class="muted">{weekdayLong(weekday)}</p>
      <h1>{headline}</h1>
    </div>
    <button class="btn" onclick={() => (weighOpen = true)}><Icon name="scale" size={18} />Log weight</button>
  </header>

  {#if outbox.pending}
    <p class="banner"><Icon name="wifi-off" size={18} />{outbox.pending} workout{outbox.pending > 1 ? 's' : ''} saved on this phone, waiting to sync.</p>
  {/if}

  <div class="grid">
    <div class="col">
      {#if player.active}
        <section class="resume">
          <h2>{player.active.plan.name}, paused</h2>
          <div class="row">
            <button class="btn primary big" onclick={() => go('#/workout')}><Icon name="play" />Carry on</button>
            <button class="btn ghost" onclick={() => confirm('Throw this workout away?') && player.discard()}>Throw away</button>
          </div>
        </section>
      {/if}

      {#if t.status.complete}
        <PhaseCard phaseName={t.phase.name} next={nextPhase} />
      {/if}

      {#if trained}
        <section class="done">
          <Icon name="circle-check" size={34} />
          <div>
            <h2>That counts.</h2>
            <p class="muted">Next: {t.plan.name}, {weekdayLong(nextDay)}.</p>
          </div>
        </section>
        {#if !walked}
          <WalkCard title="Finish with a walk" text="Ten easy minutes while you're still warm." />
        {/if}
        {@render mini(t.plan, 'Go again', `${t.plan.name}, ${t.plan.est_minutes} min`)}
      {:else if t.today.kind === 'easy' && !anyway}
        <PlanHero plan={t.easy} kicker="Loosen up, then walk" onstart={() => start(t.easy)} />
        <button class="btn ghost block" onclick={() => (anyway = true)}>I'd rather train</button>
      {:else}
        <PlanHero plan={t.plan} {kicker} onstart={() => start(t.plan)} />
        {@render mini(t.short, 'Only got five minutes?', 'One quick round. It counts just the same.')}
      {/if}

      {#each t.complexes as c (c.template_id)}
        {#if c.template_id !== t.plan.template_id || trained}
          {@render mini(c, c.name, c.best_rounds ? `${c.amrap_mins} min. Your best: ${c.best_rounds} rounds. Beat it?` : `${c.amrap_mins} min, as many rounds as you can`)}
        {/if}
      {/each}
    </div>

    <div class="col">
      <section class="card">
        <div class="head">
          <h3>This week</h3>
          <p class="muted">{t.active} of {t.target} days</p>
        </div>
        <WeekDots week={t.week} today={t.date} />
        {#if t.streak_weeks > 0}
          <p class="streak"><Icon name="flame" size={18} /><span><span class="num">{t.streak_weeks}</span> week{t.streak_weeks > 1 ? 's' : ''} in a row on target</span></p>
        {/if}
      </section>

      {#if !trained && !walked}<WalkCard />{/if}

      {#if askReminder}
        <section class="card">
          <h3>Want a nudge?</h3>
          <Reminder ondismiss={dismissReminder} />
        </section>
      {/if}

      {#if t.offer}
        <section class="card">
          <h3>Ready for {t.offer.to} days a week?</h3>
          <p class="muted">You've kept {t.offer.from} going for a while. {weekdayLong(t.offer.weekday)} would fit well.</p>
          <div class="row">
            <button class="btn primary" disabled={offerBusy} onclick={() => answerOffer('accept')}>Add {weekdayLong(t.offer.weekday)}</button>
            <button class="btn ghost" disabled={offerBusy} onclick={() => answerOffer('dismiss')}>Not now</button>
          </div>
        </section>
      {/if}

      <section class="card">
        <div class="head">
          <h3>The plan</h3>
          <p class="muted">{t.status.plan_done} of {t.status.plan_size}</p>
        </div>
        <PlanPath status={t.status} />
        <p class="muted small">{t.phase.name}: {t.phase.blurb}</p>
      </section>
    </div>
  </div>
</main>

<BodyMetricSheet bind:open={weighOpen} units={t.settings.units} />

<style>
  .today {
    display: flex;
    flex-direction: column;
    gap: 18px;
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
  .col {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .card,
  .resume,
  .done {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 16px;
    border-radius: var(--r-lg);
    border: 1px solid var(--edge);
  }
  .resume {
    border: 2px solid var(--effort);
    background: var(--plate);
  }
  .done {
    flex-direction: row;
    align-items: center;
    gap: 14px;
    border: 0;
    background: var(--plate);
  }
  .done :global(.icon) {
    color: var(--ok);
  }
  .mini {
    display: flex;
    align-items: center;
    gap: 14px;
    width: 100%;
    padding: 10px 18px 10px 10px;
    border: 0;
    border-radius: var(--r-lg);
    background: var(--plate);
    text-align: left;
    touch-action: manipulation;
  }
  .mini > span:nth-child(2) {
    flex: 1;
    display: flex;
    flex-direction: column;
    line-height: 1.35;
  }
  .mini .muted {
    font-size: var(--fs-sm);
  }
  .mini > :global(.icon) {
    color: var(--effort);
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
  .head {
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
  .small {
    font-size: var(--fs-sm);
  }

  @media (min-width: 768px) {
    .grid {
      display: grid;
      grid-template-columns: minmax(0, 1.4fr) minmax(280px, 1fr);
      align-items: start;
      gap: 20px;
    }
  }
</style>
