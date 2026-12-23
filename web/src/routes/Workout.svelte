<script lang="ts">
  import ExerciseVisual from '../components/ExerciseVisual.svelte'
  import FinishScreen from '../components/FinishScreen.svelte'
  import HowTo from '../components/HowTo.svelte'
  import Icon from '../components/Icon.svelte'
  import MoveThumb from '../components/MoveThumb.svelte'
  import Sheet from '../components/Sheet.svelte'
  import WorkoutSummary from '../components/WorkoutSummary.svelte'
  import { hush, say, unlockVoice } from '../lib/coach'
  import { cuesFor, holdParts, segmentMove } from '../lib/flow'
  import { fmtDuration, fmtReps } from '../lib/format'
  import { player } from '../lib/player.svelte'
  import { go } from '../lib/router.svelte'
  import { app } from '../lib/state.svelte'
  import { beep, buzz, keepAwake, unlockAudio } from '../lib/timer'

  if (!player.active) player.resume()

  $effect(() => keepAwake())
  $effect(() => {
    if (!player.active && !player.result) go('#/')
  })
  $effect(() => {
    // Nobody trains with the screen off: stop the clock, don't run away with it.
    const onHide = () => {
      if (document.visibilityState !== 'hidden') return
      player.pause()
      hush()
    }
    document.addEventListener('visibilitychange', onHide)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      player.pause()
      hush()
    }
  })

  const a = $derived(player.active)
  const seg = $derived(player.segment)
  const sound = $derived(app.today?.settings.sound ?? true)
  let voice = $state(app.today?.settings.voice ?? true)
  let how = $state(false)

  let left = $state(player.leftMs())
  // Which cues have been given: everything up to `heard` seconds into segment `heardAt`.
  let heardAt = -1
  let heard = -1

  function step() {
    player.tick()
    left = player.leftMs()
    const s = player.active
    if (!s || !player.running) return
    if (s.at !== heardAt) {
      heardAt = s.at
      heard = -1
    }
    const now = player.elapsed()
    if (now < heard) heard = -1 // the slot was started again
    const reps = player.segment?.kind === 'work' ? player.repsNow() : undefined
    const due = cuesFor(s.segs, s.at, s.plan, app.exName.bind(app), reps).filter((c) => c.at > heard && c.at <= now)
    heard = now
    for (const c of due.slice(-2)) {
      if (c.beep && sound) beep(c.beep)
      if (c.beep === 'done' || c.beep === 'go') buzz(c.beep === 'go' ? 120 : [120, 80, 120])
      if (c.say && voice) say(c.say)
    }
  }
  $effect(() => {
    const t = setInterval(step, 100)
    return () => clearInterval(t)
  })
  $effect(() => {
    if (!player.finished) return
    if (sound) beep('done')
    if (voice) say('Done. Nice work.')
  })

  function toggle() {
    unlockAudio()
    unlockVoice()
    if (player.running) {
      player.pause()
      hush()
    } else {
      player.go()
    }
  }
  function skipTo(dir: 'next' | 'back') {
    unlockAudio()
    hush()
    player[dir]()
    left = player.leftMs()
  }

  const amrap = $derived(seg?.kind === 'amrap')
  let picked = $state(0) // in a complex: the move on the stage
  const shownId = $derived(a ? (amrap ? a.plan.exercises[picked].exercise_id : segmentMove(a.segs, a.at, a.plan)) : '')
  const ex = $derived(app.exercise(shownId))
  const planned = $derived(a && seg?.kind === 'work' ? a.plan.exercises[seg.ex] : null)
  const reps = $derived(a && planned ? player.repsNow() : 0)
  const elapsed = $derived(seg ? seg.secs - left / 1000 : 0)

  // A timed hold counts its own seconds inside the slot.
  const part = $derived(
    planned?.unit === 'secs' ? (holdParts({ ...planned, target: reps }).find((p) => elapsed < p.to) ?? null) : null,
  )
  const clock = $derived(Math.ceil(part ? part.to - elapsed : left / 1000))
  const drained = $derived(part ? (part.to - elapsed) / (part.to - part.from) : seg ? left / 1000 / seg.secs : 0)

  const status = $derived.by(() => {
    if (!a || !seg) return ''
    if (seg.kind === 'ready') return 'Get ready'
    if (seg.kind === 'warmup') return 'Warm-up'
    if (seg.kind === 'cooldown') return 'Cool-down'
    if (seg.kind === 'amrap') return '' // the panel counts them
    if (!('round' in seg)) return ''
    return a.plan.rounds > 1 ? `Round ${seg.round + 1} of ${a.plan.rounds}` : a.plan.name
  })
  const clockLabel = $derived.by(() => {
    if (!seg) return ''
    if (part) return { settle: 'get set', hold: planned?.per_side ? (part.side ? 'second side' : 'first side') : 'hold', switch: 'switch sides', rest: 'rest' }[part.kind]
    if (seg.kind === 'work') return 'to next move'
    if ((seg.kind === 'warmup' || seg.kind === 'cooldown') && seg.per_side) return elapsed < seg.secs / 2 ? 'first side' : 'second side'
    return ''
  })
  const cue = $derived.by(() => {
    if (!ex || !seg) return ''
    if (seg.kind === 'breather') return 'Breathe through your nose. Shake out your arms.'
    const n = seg.kind === 'work' ? seg.round : 0
    return ex.cues.length ? ex.cues[n % ex.cues.length] : ''
  })
  const upNext = $derived.by(() => {
    if (!a || !seg || seg.kind === 'ready' || seg.kind === 'breather' || amrap) return null
    const n = a.segs[a.at + 1]
    if (!n) return { id: '', text: 'Done after this' }
    if (n.kind === 'breather') return { id: '', text: `${n.secs} s breather` }
    const id = segmentMove(a.segs, a.at + 1, a.plan)
    return { id, text: app.exName(id) }
  })
  // The whole workout as one bar: a tick per segment, wider for longer ones.
  const ticks = $derived((a?.segs ?? []).map((s) => ({ w: s.secs, work: s.kind === 'work' || s.kind === 'amrap' })))

  async function done() {
    player.result = null
    await app.refresh()
    go('#/')
  }
</script>

<main class="workout" class:flat={!seg}>
  {#if !a && player.result}
    <div class="wrap"><WorkoutSummary payload={player.result.payload} saved={player.result.saved} ondone={done} /></div>
  {:else if a && !seg}
    <div class="wrap"><FinishScreen /></div>
  {:else if a && seg && ex}
    <section class="show">
      <ExerciseVisual {ex} paused={!player.running} />
      <header>
        <button class="round-btn" aria-label="Leave the workout; your place is kept" onclick={() => go('#/')}><Icon name="x" /></button>
        <p class="status" aria-live="polite">{status}</p>
        <button class="round-btn" aria-label="Coach voice" aria-pressed={voice} onclick={() => ((voice = !voice), voice ? unlockVoice() : hush())}>
          <Icon name={voice ? 'volume-2' : 'volume-x'} />
        </button>
      </header>
      <button class="how" onclick={() => (player.pause(), (how = true))}><Icon name="info" size={18} />How to</button>
      <div class="ticks" aria-hidden="true">
        {#each ticks as t, i (i)}
          <span class:work={t.work} class:past={i < a.at} style:flex-grow={t.w}>
            {#if i === a.at}<i style:width="{Math.min(100, (elapsed / t.w) * 100)}%"></i>{/if}
          </span>
        {/each}
      </div>
    </section>

    <section class="panel">
      {#if amrap}
        <div class="big-row">
          <p class="count lead"><span class="num huge">{fmtDuration(left / 1000)}</span></p>
          <div class="rounds">
            <span class="num">{player.rounds()}</span>
            <span class="muted">rounds{a.plan.best_rounds ? `, best ${a.plan.best_rounds}` : ''}</span>
          </div>
        </div>
        <ol class="complex">
          {#each a.plan.exercises as e, i (e.slot_id)}
            <li>
              <button aria-pressed={picked === i} onclick={() => (picked = i)}>
                <MoveThumb id={e.exercise_id} size={56} />
                <span class="num">{fmtReps(e.target, e.unit, false)}{#if e.per_side}<small>/side</small>{/if}</span>
                <span class="nm">{app.exName(e.exercise_id)}</span>
              </button>
            </li>
          {/each}
        </ol>
        <div class="controls amrap">
          <button class="ctl" aria-label="Take back a round" disabled={!player.rounds()} onclick={() => player.undoRound()}><Icon name="undo-2" size={26} /></button>
          {#if player.running}
            <button class="btn primary big" onclick={() => (player.roundDone(), buzz(80), sound && beep('go'))}><Icon name="check" />Round done</button>
          {:else}
            <button class="btn primary big" onclick={toggle}><Icon name="play" />Go</button>
          {/if}
          <button class="ctl" aria-label="Pause" disabled={!player.running} onclick={toggle}><Icon name="pause" size={26} /></button>
        </div>
      {:else}
        <div class="who">
          <h1>{seg.kind === 'breather' ? 'Breather' : ex.name}</h1>
          <p class="cue">{cue}</p>
        </div>
        <div class="big-row" class:solo={!planned}>
          {#if planned}
            <div class="reps">
              <button class="ctl small" aria-label="One less" onclick={() => player.adjustReps(planned.unit === 'secs' ? -5 : -1)}><Icon name="minus" /></button>
              <p><span class="num huge">{reps}</span><span class="muted">{planned.unit === 'secs' ? 'seconds' : 'reps'}{planned.per_side ? ' each side' : ''}</span></p>
              <button class="ctl small" aria-label="One more" onclick={() => player.adjustReps(planned.unit === 'secs' ? 5 : 1)}><Icon name="plus" /></button>
            </div>
          {/if}
          <p class="count" class:rest={part?.kind === 'rest' || part?.kind === 'switch'} class:lead={!planned}>
            <span class="num huge">{clock >= 60 ? fmtDuration(clock) : clock}</span><span class="muted">{clockLabel || 'seconds'}</span>
          </p>
        </div>
        <div class="drain" aria-hidden="true"><i style:transform="scaleX({Math.max(0, Math.min(1, drained))})"></i></div>
        <div class="next">
          {#if !player.running}
            {@render end()}
          {:else if upNext}
            <span class="muted">Next</span>
            {#if upNext.id}<MoveThumb id={upNext.id} size={40} />{/if}
            <strong>{upNext.text}</strong>
          {:else if seg.kind === 'breather' || seg.kind === 'ready'}
            <span class="muted">{seg.kind === 'ready' ? 'First up' : 'Next'}</span><strong>{ex.name}</strong>
          {/if}
        </div>
        <div class="controls">
          <button class="ctl" aria-label="Back" disabled={a.at === 0} onclick={() => skipTo('back')}><Icon name="skip-back" size={26} /></button>
          <button class="ctl main" aria-label={player.running ? 'Pause' : 'Go'} onclick={toggle}><Icon name={player.running ? 'pause' : 'play'} size={34} /></button>
          <button class="ctl" aria-label="Next" onclick={() => skipTo('next')}><Icon name="skip-forward" size={26} /></button>
        </div>
      {/if}
      {#if amrap && !player.running}{@render end()}{/if}
    </section>
    <Sheet bind:open={how} title={ex.name}><HowTo {ex} /></Sheet>
  {/if}
</main>

{#snippet end()}
  <button class="end" onclick={() => (player.anythingLogged ? player.stop() : confirm('Leave this workout? Nothing is logged yet.') && player.discard())}>
    {player.anythingLogged ? 'Finish here and save what I did' : 'Quit this workout'}
  </button>
{/snippet}

<style>
  .workout {
    display: grid;
    grid-template-rows: minmax(200px, 1fr) auto;
    height: 100dvh;
    background: var(--iron);
  }
  .workout.flat {
    display: block;
    height: auto;
    min-height: 100dvh;
  }
  .wrap {
    max-width: 640px;
    margin: 0 auto;
    padding: calc(env(safe-area-inset-top) + 24px) var(--gutter) calc(env(safe-area-inset-bottom) + 24px);
  }
  .show {
    position: relative;
    min-height: 0;
    color: var(--ink);
  }
  header {
    position: absolute;
    inset: calc(env(safe-area-inset-top) + 10px) 12px auto;
    display: flex;
    align-items: center;
    justify-content: space-between;
    pointer-events: none;
  }
  .round-btn {
    pointer-events: auto;
    display: grid;
    place-items: center;
    width: var(--tap);
    height: var(--tap);
    border: 0;
    border-radius: 50%;
    background: rgb(27 32 39 / 0.08);
    color: var(--ink);
  }
  .show :focus-visible {
    outline-color: var(--ink);
  }
  .status {
    font-family: var(--font-num);
    font-weight: 800;
    font-size: 1.5rem;
    line-height: 1;
    margin-right: auto;
    padding-left: 10px;
  }
  .how {
    position: absolute;
    right: 12px;
    bottom: 22px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 44px;
    padding: 0 14px;
    border: 0;
    border-radius: 999px;
    background: rgb(27 32 39 / 0.08);
    color: var(--ink);
    font-weight: 700;
    font-size: var(--fs-sm);
  }
  .ticks {
    position: absolute;
    inset: auto 0 0;
    display: flex;
    gap: 2px;
    height: 8px;
    background: var(--iron);
    padding-top: 2px;
  }
  .ticks span {
    flex: 1 1 0;
    background: var(--edge);
    overflow: hidden;
  }
  .ticks span.work {
    background: #4a5563;
  }
  .ticks span.past,
  .ticks i {
    background: var(--effort);
  }
  .ticks i {
    display: block;
    height: 100%;
  }

  .panel {
    display: flex;
    flex-direction: column;
    gap: 14px;
    width: 100%;
    max-width: 640px;
    margin: 0 auto;
    padding: 18px var(--gutter) calc(env(safe-area-inset-bottom) + 16px);
  }
  .who h1 {
    font-size: 1.8rem;
  }
  .cue {
    margin-top: 4px;
    color: var(--dust);
    min-height: 3em;
  }
  .huge {
    font-size: clamp(4.5rem, 21vw, 6.5rem);
    line-height: 0.85;
  }
  .big-row {
    display: grid;
    grid-template-columns: 1.35fr 1fr;
    align-items: end;
    gap: 12px;
  }
  .big-row.solo {
    grid-template-columns: 1fr;
  }
  .reps {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .reps p,
  .count,
  .rounds {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    text-align: center;
  }
  .reps p {
    flex: 1;
  }
  .count .huge {
    color: var(--dust);
  }
  .count.lead .huge {
    color: var(--chalk);
  }
  .count.rest .huge {
    color: var(--ok);
  }
  .reps .muted,
  .count .muted,
  .rounds .muted {
    font-size: var(--fs-sm);
    white-space: nowrap;
  }
  .rounds .num {
    font-size: 3.4rem;
    color: var(--effort);
  }
  .drain {
    height: 6px;
    border-radius: 3px;
    background: var(--plate-2);
    overflow: hidden;
  }
  .drain i {
    display: block;
    height: 100%;
    background: var(--chalk);
    transform-origin: left;
  }
  .next {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 40px;
  }
  .controls {
    display: flex;
    align-items: center;
    justify-content: space-evenly;
    gap: 12px;
  }
  .ctl {
    display: grid;
    place-items: center;
    flex: none;
    width: 60px;
    height: 60px;
    border: 1px solid var(--edge);
    border-radius: 50%;
    background: var(--plate);
    touch-action: manipulation;
  }
  .ctl.small {
    width: 48px;
    height: 48px;
  }
  .ctl.main {
    width: 76px;
    height: 76px;
    border: 0;
    background: var(--effort);
    color: var(--effort-ink);
  }
  .ctl:disabled {
    opacity: 0.35;
  }
  .controls.amrap .btn {
    flex: 1;
    min-height: 72px;
    font-size: var(--fs-lg);
  }
  .end {
    min-height: 40px;
    margin: 0 auto;
    border: 0;
    background: none;
    color: var(--dust);
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .complex {
    list-style: none;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 8px;
  }
  .complex button {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    width: 100%;
    height: 100%;
    padding: 6px 2px;
    border: 2px solid transparent;
    border-radius: var(--r-md);
    background: none;
  }
  .complex button[aria-pressed='true'] {
    border-color: var(--chalk);
  }
  .complex .num {
    font-size: 1.4rem;
  }
  .complex small {
    font-size: 0.6em;
    color: var(--dust);
  }
  .complex .nm {
    font-size: 0.75rem;
    line-height: 1.2;
    color: var(--dust);
  }

  @media (max-height: 740px) {
    .cue {
      min-height: 0;
    }
    .panel {
      gap: 10px;
    }
  }

  /* Tablet on its side: figure left, numbers right. */
  @media (min-width: 900px) and (orientation: landscape) {
    .workout:not(.flat) {
      grid-template-rows: none;
      grid-template-columns: 1.25fr minmax(400px, 1fr);
    }
    .panel {
      justify-content: center;
      gap: 24px;
      padding: 32px;
    }
    .who h1 {
      font-size: 2.4rem;
    }
    .huge {
      font-size: 7.5rem;
    }
  }
  @media (min-width: 700px) and (orientation: portrait) {
    .huge {
      font-size: 8rem;
    }
  }
</style>
