<script lang="ts">
  import Icon from './Icon.svelte'
  import { fmtDuration } from '../lib/format'
  import { beep, buzz, remaining } from '../lib/timer'

  let {
    endsAt,
    total,
    sound = true,
    label = 'Rest',
    onadjust,
    onend,
  }: { endsAt: number; total: number; sound?: boolean; label?: string; onadjust?: (delta: number | null) => void; onend?: () => void } = $props()

  let now = $state(Date.now())
  const left = $derived(remaining(endsAt, now))
  let lastBeep = -1

  $effect(() => {
    const t = setInterval(() => (now = Date.now()), 250)
    return () => clearInterval(t)
  })

  $effect(() => {
    if (left === lastBeep) return
    lastBeep = left
    if (left <= 3 && left > 0 && sound) beep('tick')
    if (left === 0) {
      if (sound) beep('done')
      buzz()
      onend?.()
    }
  })

  const pct = $derived(total > 0 ? Math.min(1, left / total) : 0)
</script>

<div class="rest" role="timer" aria-live="off" aria-label="{label}: {fmtDuration(left)}">
  <div class="ring" style:--p={pct}>
    <span class="num">{fmtDuration(left)}</span>
    <span class="lbl">{label}</span>
  </div>
  {#if onadjust}
    <div class="ctl">
      <button class="btn" onclick={() => onadjust(-15)} aria-label="15 seconds less"><Icon name="minus" size={18} />15 s</button>
      <button class="btn" onclick={() => onadjust(15)} aria-label="15 seconds more"><Icon name="plus" size={18} />15 s</button>
      <button class="btn" onclick={() => onadjust(null)}><Icon name="skip-forward" size={18} />Skip</button>
    </div>
  {/if}
</div>

<style>
  .rest {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 14px;
  }
  .ring {
    --size: 168px;
    width: var(--size);
    height: var(--size);
    border-radius: 50%;
    display: grid;
    place-content: center;
    text-align: center;
    background:
      radial-gradient(closest-side, var(--iron) calc(100% - 8px), transparent calc(100% - 7px)),
      conic-gradient(var(--chalk) calc(var(--p) * 360deg), var(--edge) 0);
  }
  .num {
    font-size: 3.5rem;
  }
  .lbl {
    color: var(--dust);
    font-size: var(--fs-sm);
    font-weight: 700;
  }
  .ctl {
    display: flex;
    gap: 8px;
  }
  .ctl .btn {
    padding: 0 14px;
  }
</style>
