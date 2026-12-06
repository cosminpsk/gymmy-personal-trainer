<script lang="ts">
  // Daily readings as dots plus a smoothed line (the 7-day average).
  import { linePath, niceTicks, scaleLinear } from '../lib/charts'

  type Pt = { date: string; value: number }
  let { dots, line, fmt, label }: { dots: Pt[]; line: Pt[]; fmt: (v: number) => string; label: string } = $props()

  const W = 360
  const H = 200
  const pad = { l: 40, r: 10, t: 12, b: 26 }

  const day = (d: string) => Date.parse(d + 'T00:00:00Z') / 86400000
  const all = $derived([...dots, ...line])
  const xs = $derived(all.map((p) => day(p.date)))
  const x0 = $derived(Math.min(...xs))
  const x1 = $derived(Math.max(...xs)) // equal to x0 when every reading is on one day: points sit in the middle
  const ticks = $derived(niceTicks(Math.min(...all.map((p) => p.value)), Math.max(...all.map((p) => p.value)), 4))
  const sx = $derived(scaleLinear([x0, x1], [pad.l, W - pad.r]))
  const sy = $derived(scaleLinear([ticks[0], ticks[ticks.length - 1]], [H - pad.b, pad.t]))
  const path = $derived(linePath(line.map((p) => ({ x: sx(day(p.date)), y: sy(p.value) }))))
  const fmtDay = (n: number) => new Date(n * 86400000).toLocaleDateString('en-US', { day: 'numeric', month: 'short', timeZone: 'UTC' })
</script>

{#if all.length}
  <svg viewBox="0 0 {W} {H}" role="img" aria-label={label}>
    {#each ticks as t (t)}
      <line x1={pad.l} x2={W - pad.r} y1={sy(t)} y2={sy(t)} class="grid" />
      <text x={pad.l - 6} y={sy(t)} class="ytick">{fmt(t)}</text>
    {/each}
    {#if x1 > x0}
      <text x={pad.l} y={H - 6} class="xtick">{fmtDay(x0)}</text>
      <text x={W - pad.r} y={H - 6} class="xtick end">{fmtDay(x1)}</text>
    {:else}
      <text x={sx(x0)} y={H - 6} class="xtick mid">{fmtDay(x0)}</text>
    {/if}
    {#each dots as p, i (i)}
      <circle cx={sx(day(p.date))} cy={sy(p.value)} r="3.5" class="dot" />
    {/each}
    {#if line.length > 1}<path d={path} class="avg" />{/if}
  </svg>
{/if}

<style>
  svg {
    display: block;
    width: 100%;
    height: auto;
    overflow: visible;
  }
  .grid {
    stroke: var(--edge);
    stroke-width: 1;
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
  .xtick.end {
    text-anchor: end;
  }
  .xtick.mid {
    text-anchor: middle;
  }
  .dot {
    fill: var(--dust-2);
  }
  .avg {
    fill: none;
    stroke: var(--effort);
    stroke-width: 3;
    stroke-linejoin: round;
    stroke-linecap: round;
  }
</style>
