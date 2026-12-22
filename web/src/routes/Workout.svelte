<script lang="ts">
  import ExerciseVisual from '../components/ExerciseVisual.svelte'
  import Icon from '../components/Icon.svelte'
  import IntervalTimer from '../components/IntervalTimer.svelte'
  import RatingPicker from '../components/RatingPicker.svelte'
  import RestTimer from '../components/RestTimer.svelte'
  import SetChips from '../components/SetChips.svelte'
  import WorkoutSummary from '../components/WorkoutSummary.svelte'
  import { moveOn } from '../lib/controls'
  import { fmtDuration, fmtReps, fmtTarget } from '../lib/format'
  import { player } from '../lib/player.svelte'
  import { go } from '../lib/router.svelte'
  import { app } from '../lib/state.svelte'
  import { beep, buzz, keepAwake } from '../lib/timer'

  if (!player.active) player.resume()

  $effect(() => keepAwake())
  $effect(() => {
    if (!player.active && !player.result) go('#/')
  })

  const a = $derived(player.active)
  const sound = $derived(app.today?.settings.sound ?? true)
  let showHow = $state(false)
  let saving = $state(false)
  let saveError = $state('')
  let circuitRestEnds = $state<number | null>(null)

  const amrap = $derived(!!a?.plan.amrap_mins)
  const totalSteps = $derived(a ? (a.plan.warmup?.length ? 1 : 0) + (amrap ? 1 : a.plan.exercises.length) + (a.plan.finisher ? 1 : 0) : 0)
  const stepNo = $derived.by(() => {
    if (!a) return 0
    const w = a.plan.warmup?.length ? 1 : 0
    switch (a.step.kind) {
      case 'warmup':
        return 0
      case 'exercise':
        return w + a.step.index
      case 'amrap':
        return w
      case 'finisher':
        return w + a.plan.exercises.length
      default:
        return totalSteps
    }
  })
  const exIndex = $derived(a?.step.kind === 'exercise' ? a.step.index : -1)
  const planned = $derived(a && exIndex >= 0 ? a.plan.exercises[exIndex] : null)
  const ex = $derived(planned ? app.exercise(planned.exercise_id) : undefined)
  const logged = $derived(a && exIndex >= 0 ? a.sets[exIndex] : [])
  const allLogged = $derived(!!planned && logged.length >= planned.sets)
  const forward = $derived(planned ? moveOn(logged.length, planned.sets) : 'skip')

  // The complex's clock. It runs from a timestamp kept with the workout, so it
  // carries on while the phone is locked; this only redraws it.
  let now = $state(Date.now())
  let shown = $state(0) // which move's figure shows
  const running = $derived(a?.amrap?.endsAt != null)
  const leftMs = $derived.by(() => {
    void now
    return a?.amrap ? player.amrapLeft() : 0
  })
  const left = $derived(Math.ceil(leftMs / 1000))
  const rounds = $derived(a ? Math.max(0, ...a.sets.map((x) => x.length)) : 0)
  const timeUp = $derived(!!a?.amrap && left === 0)
  const shownEx = $derived(a && amrap ? app.exercise(a.plan.exercises[shown]?.exercise_id ?? '') : undefined)
  let lastTick = -1

  $effect(() => {
    if (!running) return
    const t = setInterval(() => (now = Date.now()), 250)
    return () => clearInterval(t)
  })
  $effect(() => {
    if (!running || left === lastTick) return
    lastTick = left
    if (left > 0 && left <= 3 && sound) beep('tick')
    if (left > 0) return
    if (sound) beep('done')
    buzz([300, 100, 300])
    player.amrapPause() // stops the clock at 0:00
  })

  $effect(() => {
    // collapse the how-to when moving to another exercise
    void exIndex
    showHow = false
  })

  function leave() {
    go('#/')
  }

  async function save() {
    saving = true
    saveError = ''
    try {
      await player.finish()
    } catch (e) {
      saveError = e instanceof Error ? e.message : String(e)
    } finally {
      saving = false
    }
  }

  async function done() {
    player.result = null
    await app.refresh()
    go('#/')
  }

  function discard() {
    if (confirm('Discard this workout? Logged sets will be lost.')) {
      player.discard()
      go('#/')
    }
  }
</script>

<main class="workout">
  {#if !a && player.result}
    <div class="wrap">
      <WorkoutSummary payload={player.result.payload} saved={player.result.saved} ondone={done} />
    </div>
  {:else if a}
    <header class="bar">
      <button class="icon-btn plain" aria-label="Leave workout (progress is kept)" onclick={leave}><Icon name="x" /></button>
      <div class="progress" aria-label="Step {Math.min(stepNo + 1, totalSteps)} of {totalSteps}">
        {#each Array(totalSteps) as _, i}<span class:on={i < stepNo} class:cur={i === stepNo}></span>{/each}
      </div>
      <span class="title">{a.plan.name}</span>
    </header>

    <div class="wrap">
      {#if a.step.kind === 'warmup'}
        <section class="stack">
          <h1>Warm up</h1>
          <p class="muted">Five easy minutes. Tick each one off as you go.</p>
          <ul class="checklist">
            {#each a.plan.warmup ?? [] as w, i (w.exercise_id)}
              <li>
                <button class="check" aria-pressed={a.warmupDone[i]} onclick={() => player.toggleWarmup(i)}>
                  <span class="box">{#if a.warmupDone[i]}<Icon name="check" size={18} stroke={3} />{/if}</span>
                  <span class="what"><strong>{app.exName(w.exercise_id)}</strong><span class="muted">{w.prescription}</span></span>
                </button>
                <a class="how" href="#/library/{w.exercise_id}" aria-label="How to do {app.exName(w.exercise_id)}"><Icon name="info" /></a>
              </li>
            {/each}
          </ul>
          <button class="btn primary big block" onclick={() => player.next()}>Start the workout</button>
        </section>
      {:else if a.step.kind === 'exercise' && planned && ex}
        <div class="two">
          <section class="look">
            <ExerciseVisual {ex} />
            <button class="btn ghost block how-toggle" aria-expanded={showHow} onclick={() => (showHow = !showHow)}>
              <Icon name="info" size={18} />How to do it<Icon name="chevron-down" size={18} />
            </button>
            <div class="howto" class:open={showHow}>
              <ol>
                {#each ex.steps as s}<li>{s}</li>{/each}
              </ol>
              <p class="cues">{#each ex.cues as c}<span>{c}</span>{/each}</p>
              <a href={ex.video} target="_blank" rel="noopener noreferrer" class="muted">Watch demo videos <Icon name="external-link" size={14} /></a>
            </div>
          </section>

          <section class="do stack">
            <div>
              <p class="muted">Exercise {exIndex + 1} of {a.plan.exercises.length}</p>
              <h1>{ex.name}</h1>
              <p class="goal">
                <span class="num">{fmtTarget(planned.sets, planned.target, planned.unit, planned.per_side)}</span>
                {#if planned.load_kg}<span class="muted">with {planned.load_kg} kg</span>{/if}
              </p>
              {#if planned.per_side}<p class="muted small">Do every set on both sides.</p>{/if}
              {#if planned.maxed}<p class="tip">You've maxed this with {planned.load_kg} kg. A 16 kg bell is the next step.</p>{/if}
            </div>

            {#if a.restEndsAt}
              <RestTimer endsAt={a.restEndsAt} total={planned.rest_secs} {sound} onadjust={(d) => player.adjustRest(d)} onend={() => player.adjustRest(null)} />
            {/if}

            <SetChips
              sets={planned.sets}
              target={planned.target}
              unit={planned.unit}
              {logged}
              onlog={() => player.logSet()}
              onedit={(i, v) => player.editSet(i, v)}
            />
            {#if logged.length}
              <button class="link" onclick={() => player.undoSet()}><Icon name="undo-2" size={16} />Undo last set</button>
            {/if}

            {#if allLogged}
              <RatingPicker value={a.ratings[exIndex]} onrate={(r) => player.rate(r)} />
            {/if}

            <div class="nav">
              <button class="btn" onclick={() => player.back()}><Icon name="chevron-left" />Back</button>
              {#if forward === 'next'}
                <button class="btn primary grow" onclick={() => player.next()}>Next<Icon name="chevron-right" /></button>
              {:else if forward === 'early'}
                <button class="btn grow" onclick={() => player.next()}>Move on with {logged.length} set{logged.length > 1 ? 's' : ''}<Icon name="chevron-right" /></button>
              {:else}
                <button class="btn ghost grow" onclick={() => player.skip()}>Skip exercise</button>
              {/if}
            </div>
          </section>
        </div>
      {:else if a.step.kind === 'amrap' && a.amrap}
        {@const best = a.plan.best_rounds ?? 0}
        <div class="two">
          <section class="look">
            {#if shownEx}
              <ExerciseVisual ex={shownEx} />
              <p class="shown-cap"><a href="#/library/{shownEx.id}">{shownEx.name}</a><span class="muted">Tap a move to see it</span></p>
            {/if}
          </section>

          <section class="do stack">
            <div>
              <p class="muted">{a.plan.amrap_mins}-minute AMRAP</p>
              <h1>{a.plan.name}</h1>
              <p class="muted">Go through the moves in order, then start again. Rest whenever you need to.</p>
            </div>

            <div class="clock-card" class:running class:up={timeUp}>
              <p class="clock num" role="timer" aria-label="{fmtDuration(left)} left">{fmtDuration(left)}</p>
              {#if timeUp}
                <p class="phase">Time! Log the round if you finished it.</p>
              {:else if running}
                <button class="btn big block" onclick={() => player.amrapPause()}><Icon name="pause" />Pause</button>
              {:else}
                <button class="btn primary big block" onclick={() => player.amrapGo()}><Icon name="play" />{leftMs < a.plan.amrap_mins! * 60_000 ? 'Resume' : 'Start the clock'}</button>
              {/if}
            </div>

            <ol class="circuit complex">
              {#each a.plan.exercises as e, i (e.slot_id)}
                <li class:shown={i === shown}>
                  <button class="move" onclick={() => (shown = i)}>
                    <span class="name">{app.exName(e.exercise_id)}</span>
                    <span class="num">{fmtReps(e.target, e.unit, e.per_side)}</span>
                  </button>
                </li>
              {/each}
            </ol>

            <div class="round-row">
              <p class="rounds"><span class="num">{rounds}</span> round{rounds === 1 ? '' : 's'}{#if best}<span class="muted">, best {best}</span>{/if}</p>
              <button class="btn primary big block" onclick={() => player.amrapRound()}><Icon name="check" />Round {rounds + 1} done</button>
              {#if rounds}
                <button class="link" onclick={() => player.amrapUndo()}><Icon name="undo-2" size={16} />Undo last round</button>
              {/if}
            </div>

            {#if rounds}
              <RatingPicker value={a.ratings[0]} onrate={(r) => player.rateAll(r)} label="How was it?" />
            {/if}

            <div class="nav">
              <button class="btn" onclick={() => player.back()}><Icon name="chevron-left" />Back</button>
              <button class="btn grow" class:primary={rounds > 0} onclick={() => { player.amrapPause(); player.next() }}>
                Finish<Icon name="chevron-right" />
              </button>
            </div>
          </section>
        </div>
      {:else if a.step.kind === 'finisher' && a.plan.finisher && a.finisher}
        {@const f = a.plan.finisher}
        <section class="stack">
          <p class="muted">Finisher</p>
          <h1>{f.name}</h1>
          {#if f.format === 'intervals'}
            <p class="muted">
              {f.rounds} rounds: {app.exName(f.exercise_ids[0]).toLowerCase()} for {f.work_secs} s, rest {f.rest_secs} s. Keep good form; stop a round early if it slips.
            </p>
            <IntervalTimer rounds={f.rounds} workSecs={f.work_secs} restSecs={f.rest_secs} done={a.finisher.roundsDone} {sound} onround={() => player.finisherRound()} />
          {:else}
            <p class="muted">Do each move in order, rest {fmtDuration(f.rest_secs)} between rounds.</p>
            <ol class="circuit">
              {#each f.exercise_ids as id, i (id)}
                <li><a href="#/library/{id}">{app.exName(id)}</a><span class="num">{f.notes?.[i] ?? ''}</span></li>
              {/each}
            </ol>
            <p class="rounds"><span class="num">{a.finisher.roundsDone}</span> of {f.rounds} rounds done</p>
            {#if circuitRestEnds}
              <RestTimer endsAt={circuitRestEnds} total={f.rest_secs} {sound} onadjust={() => (circuitRestEnds = null)} onend={() => (circuitRestEnds = null)} />
            {/if}
            {#if a.finisher.roundsDone < f.rounds}
              <button
                class="btn primary big block"
                onclick={() => {
                  player.finisherRound()
                  if (a.finisher && a.finisher.roundsDone < f.rounds) circuitRestEnds = Date.now() + f.rest_secs * 1000
                }}><Icon name="check" />Round {a.finisher.roundsDone + 1} done</button
              >
            {/if}
          {/if}
          {#if a.finisher.roundsDone > 0}
            <RatingPicker value={a.finisher.rating} onrate={(r) => player.rateFinisher(r)} label="How was the finisher?" />
          {/if}
          <div class="nav">
            <button class="btn" onclick={() => player.back()}><Icon name="chevron-left" />Back</button>
            <button class="btn grow" class:primary={a.finisher.roundsDone > 0} onclick={() => player.next()}>
              {a.finisher.roundsDone > 0 ? 'Next' : 'Skip finisher'}<Icon name="chevron-right" />
            </button>
          </div>
        </section>
      {:else if a.step.kind === 'summary'}
        <section class="stack">
          <h1>Finish workout</h1>
          {#if amrap}
            <p class="rounds"><span class="num">{rounds}</span> round{rounds === 1 ? '' : 's'} in {a.plan.amrap_mins} minutes</p>
          {/if}
          <ul class="review">
            {#each a.plan.exercises as e, i (e.slot_id)}
              <li>
                <button class="row-btn" onclick={() => player.goTo(amrap ? { kind: 'amrap' } : { kind: 'exercise', index: i })}>
                  <span>{app.exName(e.exercise_id)}</span>
                  {#if amrap}
                    <span class="num">{a.sets[i].reduce((x, y) => x + y, 0)}{e.per_side ? ' / side' : ''}</span>
                  {:else}
                    <span class="num">{a.sets[i].length ? `${a.sets[i].length} of ${e.sets} sets` : 'Skipped'}</span>
                  {/if}
                </button>
              </li>
            {/each}
          </ul>
          {#if saveError}<p class="error-line">{saveError}</p>{/if}
          <button class="btn primary big block" disabled={saving} onclick={save}><Icon name="check" />Save workout</button>
          <div class="nav">
            <button class="btn" onclick={() => player.back()}><Icon name="chevron-left" />Back</button>
            <button class="btn ghost grow" onclick={discard}><Icon name="trash-2" size={18} />Discard</button>
          </div>
        </section>
      {:else}
        <p class="muted">This exercise isn't in the library any more. <button class="link" onclick={() => player.next()}>Skip it</button></p>
      {/if}
    </div>
  {/if}
</main>

<style>
  .workout {
    min-height: 100dvh;
    padding-bottom: calc(env(safe-area-inset-bottom) + 24px);
  }
  .bar {
    position: sticky;
    top: 0;
    z-index: 5;
    display: grid;
    grid-template-columns: auto 1fr;
    grid-template-areas: 'x title' 'x progress';
    align-items: center;
    column-gap: 8px;
    padding: calc(env(safe-area-inset-top) + 6px) var(--gutter) 10px 8px;
    background: rgb(23 27 33 / 0.94);
    backdrop-filter: blur(10px);
  }
  .bar .icon-btn {
    grid-area: x;
  }
  .title {
    grid-area: title;
    font-weight: 700;
    color: var(--dust);
    font-size: var(--fs-sm);
  }
  .progress {
    grid-area: progress;
    display: flex;
    gap: 4px;
  }
  .progress span {
    flex: 1;
    height: 5px;
    border-radius: 3px;
    background: var(--edge);
  }
  .progress .on {
    background: var(--chalk);
  }
  .progress .cur {
    background: var(--effort);
  }
  .wrap {
    max-width: 1100px;
    margin: 0 auto;
    padding: 12px var(--gutter) 0;
  }
  .stack {
    display: flex;
    flex-direction: column;
    gap: 18px;
  }
  h1 {
    font-size: 2rem;
  }
  .checklist {
    list-style: none;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .checklist li {
    display: flex;
    gap: 8px;
  }
  .check {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 14px;
    min-height: 64px;
    padding: 8px 14px;
    border: 1px solid var(--edge);
    border-radius: var(--r-md);
    background: var(--plate);
    text-align: left;
  }
  .box {
    flex: none;
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    border-radius: 8px;
    border: 2px solid var(--dust-2);
  }
  .check[aria-pressed='true'] .box {
    border-color: var(--effort);
    background: var(--effort);
    color: var(--effort-ink);
  }
  .what {
    display: flex;
    flex-direction: column;
  }
  .how {
    display: grid;
    place-items: center;
    width: var(--tap);
    color: var(--dust);
  }
  .two {
    display: flex;
    flex-direction: column;
    gap: 20px;
  }
  .look {
    display: flex;
    flex-direction: column;
    gap: 8px;
    order: 2;
  }
  .do {
    order: 1;
  }
  .goal {
    display: flex;
    align-items: baseline;
    gap: 10px;
    flex-wrap: wrap;
    margin-top: 4px;
  }
  .goal .num {
    font-size: 3.2rem;
  }
  .small {
    font-size: var(--fs-sm);
  }
  .tip {
    margin-top: 8px;
    padding: 10px 12px;
    border-radius: var(--r-sm);
    background: var(--plate);
    font-size: var(--fs-sm);
  }
  .how-toggle {
    justify-content: space-between;
  }
  .howto {
    display: none;
    flex-direction: column;
    gap: 12px;
    padding: 4px 4px 8px;
  }
  .howto.open {
    display: flex;
  }
  .howto ol {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding-left: 1.4em;
  }
  .cues {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .cues span {
    padding: 4px 10px;
    border-radius: 999px;
    background: var(--plate-2);
    font-weight: 700;
    font-size: var(--fs-sm);
  }
  .link {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    align-self: flex-start;
    min-height: 40px;
    border: 0;
    background: none;
    color: var(--dust);
    font-weight: 700;
    padding: 0;
  }
  .nav {
    display: flex;
    gap: 10px;
  }
  .grow {
    flex: 1;
  }
  .circuit {
    display: flex;
    flex-direction: column;
    padding-left: 1.4em;
  }
  .circuit li {
    padding: 8px 0;
    border-bottom: 1px solid var(--edge);
  }
  .circuit li a {
    font-weight: 700;
    text-decoration: none;
    margin-right: 10px;
  }
  .circuit .num {
    font-size: 1.3rem;
    color: var(--dust);
  }
  .rounds {
    color: var(--dust);
  }
  .rounds .num {
    font-size: 2.6rem;
    color: var(--chalk);
  }
  .clock-card {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    padding: 16px;
    border-radius: var(--r-lg);
    background: var(--plate);
    border: 2px solid transparent;
  }
  .clock-card.running {
    border-color: var(--effort);
  }
  .clock-card .clock {
    font-size: 5.5rem;
    line-height: 1;
  }
  .clock-card.running .clock,
  .clock-card.up .clock {
    color: var(--effort);
  }
  .clock-card .phase {
    font-weight: 700;
  }
  .circuit.complex {
    padding-left: 0;
    list-style: none;
    counter-reset: move;
  }
  .circuit.complex li {
    padding: 0;
    counter-increment: move;
  }
  .move {
    width: 100%;
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 10px;
    min-height: var(--tap);
    padding: 8px 4px;
    border: 0;
    background: none;
    text-align: left;
  }
  .move .name::before {
    content: counter(move) '. ';
    color: var(--dust);
  }
  .move .name {
    font-weight: 700;
  }
  .circuit.complex li.shown .name {
    color: var(--effort);
  }
  .round-row {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .shown-cap {
    display: flex;
    justify-content: space-between;
    gap: 10px;
    font-size: var(--fs-sm);
  }
  .shown-cap a {
    font-weight: 700;
    text-decoration: none;
  }
  .review {
    list-style: none;
    padding: 0;
  }
  .row-btn {
    width: 100%;
    display: flex;
    justify-content: space-between;
    gap: 10px;
    min-height: var(--tap);
    padding: 8px 0;
    border: 0;
    border-bottom: 1px solid var(--edge);
    background: none;
    text-align: left;
  }
  .row-btn .num {
    font-size: 1.2rem;
    color: var(--dust);
  }

  @media (min-width: 768px) {
    .two {
      display: grid;
      grid-template-columns: minmax(260px, 0.9fr) 1.1fr;
      gap: 32px;
      align-items: start;
    }
    .look {
      order: 0;
      position: sticky;
      top: 80px;
      padding: 16px;
      border-radius: var(--r-lg);
      background: var(--plate);
    }
    .howto {
      display: flex;
    }
    .how-toggle {
      display: none;
    }
  }
</style>
