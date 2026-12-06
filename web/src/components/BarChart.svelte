<script lang="ts">
  // Weekly bars; the last bar (this week) is highlighted.
  import { niceTicks, scaleLinear } from '../lib/charts'

  let {
    bars,
    fmt,
    label,
    counts = false,
  }: { bars: { label: string; value: number }[]; fmt: (v: number) => string; label: string; counts?: boolean } = $props()

  const W = 360
  const H = 180
  const pad = { l: 40, r: 6, t: 10, b: 24 }
  // counts (sessions) get whole-number ticks: at least 0–4
  const ticks = $derived(niceTicks(0, Math.max(counts ? 4 : 1, ...bars.map((b) => b.value)), counts ? 2 : 3))
  const sy = $derived(scaleLinear([0, ticks[ticks.length - 1]], [H - pad.b, pad.t]))
  const slot = $derived((W - pad.l - pad.r) / Math.max(1, bars.length))
  const bw = $derived(Math.max(4, slot * 0.62))
</script>

<svg viewBox="0 0 {W} {H}" role="img" aria-label={label}>
  {#each ticks as t (t)}
    <line x1={pad.l} x2={W - pad.r} y1={sy(t)} y2={sy(t)} class="grid" />
    <text x={pad.l - 6} y={sy(t)} class="ytick">{fmt(t)}</text>
  {/each}
  {#each bars as b, i (b.label)}
    {@const x = pad.l + i * slot + (slot - bw) / 2}
    {#if b.value > 0}
      <rect {x} y={sy(b.value)} width={bw} height={Math.max(2, sy(0) - sy(b.value))} rx="3" class:now={i === bars.length - 1} />
    {/if}
    {#if i % 3 === bars.length % 3 || i === bars.length - 1}
      <text x={x + bw / 2} y={H - 6} class="xtick">{b.label}</text>
    {/if}
  {/each}
</svg>

<style>
  svg {
    display: block;
    width: 100%;
    height: auto;
  }
  .grid {
    stroke: var(--edge);
  }
  text {
    fill: var(--dust);
    font-size: 11px;
    font-family: var(--font-text);
  }
  .ytick {
    text-anchor: end;
    dominant-baseline: middle;
  }
  .xtick {
    text-anchor: middle;
  }
  rect {
    fill: var(--muscle-idle);
  }
  rect.now {
    fill: var(--effort);
  }
</style>
