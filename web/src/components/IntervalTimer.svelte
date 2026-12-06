<script lang="ts">
  // Work/rest intervals for a finisher. Phase ends are timestamps, so a locked
  // phone catches up when it wakes. Completed work rounds are reported upward
  // (and persisted there); the running clock itself is not.
  import Icon from './Icon.svelte'
  import { fmtDuration } from '../lib/format'
  import { beep, buzz, remaining } from '../lib/timer'

  let {
    rounds,
    workSecs,
    restSecs,
    done,
    sound = true,
    onround,
  }: { rounds: number; workSecs: number; restSecs: number; done: number; sound?: boolean; onround: () => void } = $props()

  let phase = $state<'idle' | 'work' | 'rest'>('idle')
  let endsAt = $state(0)
  let now = $state(Date.now())
  const left = $derived(phase === 'idle' ? workSecs : remaining(endsAt, now))
  let lastBeep = -1

  $effect(() => {
    if (phase === 'idle') return
    const t = setInterval(() => (now = Date.now()), 200)
    return () => clearInterval(t)
  })

  $effect(() => {
    if (phase === 'idle' || left === lastBeep) return
    lastBeep = left
    if (left > 0 && left <= 3 && sound) beep('tick')
    if (left > 0) return
    if (sound) beep('done')
    buzz(200)
    const t = Date.now()
    if (phase === 'work') {
      onround()
      if (done + 1 >= rounds) {
        phase = 'idle'
        return
      }
      phase = 'rest'
      endsAt = t + restSecs * 1000
    } else {
      phase = 'work'
      endsAt = t + workSecs * 1000
    }
    lastBeep = -1
  })

  function start() {
    phase = 'work'
    endsAt = Date.now() + workSecs * 1000
    now = Date.now()
    lastBeep = -1
  }
  function stop() {
    phase = 'idle'
  }
</script>

<div class="iv {phase}">
  <p class="round"><span class="num">{Math.min(done + (phase === 'work' ? 1 : 0), rounds)}</span> / {rounds} rounds</p>
  <p class="clock num" role="timer" aria-label="{phase === 'rest' ? 'Rest' : 'Work'} {fmtDuration(left)}">{fmtDuration(left)}</p>
  <p class="phase">{phase === 'work' ? 'Work' : phase === 'rest' ? 'Rest' : done >= rounds ? 'All rounds done' : `${workSecs} s on, ${restSecs} s off`}</p>
  {#if done < rounds}
    {#if phase === 'idle'}
      <button class="btn primary big block" onclick={start}><Icon name="play" />{done ? 'Continue' : 'Start intervals'}</button>
    {:else}
      <button class="btn big block" onclick={stop}><Icon name="pause" />Pause</button>
    {/if}
  {/if}
</div>

<style>
  .iv {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    padding: 20px 16px;
    border-radius: var(--r-lg);
    background: var(--plate);
    border: 2px solid transparent;
  }
  .iv.work {
    border-color: var(--effort);
  }
  .round {
    color: var(--dust);
    font-weight: 700;
  }
  .round .num {
    font-size: 1.6rem;
    color: var(--chalk);
  }
  .clock {
    font-size: 5.5rem;
  }
  .work .clock {
    color: var(--effort);
  }
  .phase {
    font-weight: 700;
    margin-bottom: 12px;
  }
</style>
