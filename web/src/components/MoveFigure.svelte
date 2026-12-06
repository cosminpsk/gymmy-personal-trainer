<script lang="ts">
  // Animated side-view figure doing the exercise. Tap to pause.
  import { untrack } from 'svelte'
  import { figure } from '../lib/figure'
  import { FLOOR, VIEW, peakTime, type Move } from '../lib/rig'
  import Icon from './Icon.svelte'

  let { move, intensities, label }: { move: Move; intensities: Record<string, number>; label: string } = $props()

  const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
  let playing = $state(!reduced)
  // Starts at the beginning, or paused on the hardest moment when motion is reduced.
  // (The parent re-creates this component for each exercise.)
  let t = $state(untrack(() => (reduced ? peakTime(move) : 0)))

  $effect(() => {
    if (!playing) return
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      t += Math.min(now - last, 100) // don't jump after the tab was hidden
      last = now
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  })

  const shapes = $derived(figure(move, intensities, t))
</script>

<div class="fig">
  <button class="stage" onclick={() => (playing = !playing)} aria-label={playing ? `Pause the ${label} animation` : `Play the ${label} animation`}>
    <svg viewBox="0 0 {VIEW.w} {VIEW.h}" role="img" aria-label="{label}: how the movement looks">
      {#each shapes as s, i (i)}
        {#if s.k === 'floor'}
          <line x1="0" x2={VIEW.w} y1={FLOOR + 1} y2={FLOOR + 1} class="floor" />
        {:else if s.k === 'rect'}
          <rect x={s.x} y={s.y} width={s.w} height={s.h} rx="3" class="box" />
        {:else if s.k === 'seg'}
          <line x1={s.a.x} y1={s.a.y} x2={s.b.x} y2={s.b.y} stroke={s.fill} stroke-width={s.w} stroke-linecap="round" />
        {:else if s.k === 'dot'}
          <circle cx={s.c.x} cy={s.c.y} r={s.r} fill={s.fill} />
        {:else if s.k === 'bell'}
          <path class="handle" d="M{s.c.x - 6} {s.c.y - 6} C {s.c.x - 7} {s.c.y - 19}, {s.c.x + 7} {s.c.y - 19}, {s.c.x + 6} {s.c.y - 6}" />
          <circle cx={s.c.x} cy={s.c.y} r={s.r} class="bell" />
        {/if}
      {/each}
    </svg>
    <span class="ctl" aria-hidden="true"><Icon name={playing ? 'pause' : 'play'} size={16} /></span>
  </button>
  {#if move.perSide}<p class="note">Shows one side, then the other.</p>{/if}
</div>

<style>
  .fig {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .stage {
    position: relative;
    display: block;
    width: 100%;
    padding: 0;
    border: 0;
    background: none;
    touch-action: manipulation;
  }
  svg {
    display: block;
    width: 100%;
    height: auto;
    max-height: 340px;
  }
  .floor {
    stroke: var(--edge);
    stroke-width: 2;
  }
  .box {
    fill: var(--edge);
  }
  .bell {
    fill: #0e1115;
    stroke: #7d8793;
    stroke-width: 1.5;
  }
  .handle {
    fill: none;
    stroke: #7d8793;
    stroke-width: 3;
  }
  .ctl {
    position: absolute;
    top: 4px;
    right: 4px;
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    border-radius: 50%;
    background: var(--plate-2);
    color: var(--dust);
  }
  .note {
    color: var(--dust);
    font-size: var(--fs-sm);
    text-align: center;
  }
</style>
