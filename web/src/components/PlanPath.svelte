<script lang="ts">
  // All 36 workouts as ticks, twelve to a block; the last of each block is the test.
  import { app } from '../lib/state.svelte'
  import type { PhaseStatus } from '../lib/types'

  let { status }: { status: PhaseStatus } = $props()

  const blocks = $derived.by(() => {
    const ps = app.catalog?.phases ?? []
    const now = ps.findIndex((p) => p.id === status.phase)
    return ps.map((p, i) => ({
      id: p.id,
      name: p.name,
      size: p.sessions,
      done: i < now ? p.sessions : i === now ? Math.min(status.done, p.sessions) : 0,
      now: i === now,
    }))
  })
</script>

<div class="path" role="img" aria-label="{status.plan_done} of {status.plan_size} workouts done">
  {#each blocks as b (b.id)}
    <div class="block" class:now={b.now}>
      <div class="ticks">
        {#each Array(b.size) as _, i (i)}
          <span class:done={i < b.done} class:next={b.now && i === b.done} class:test={i === b.size - 1}></span>
        {/each}
      </div>
      <span class="name">{b.name}</span>
    </div>
  {/each}
</div>

<style>
  .path {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 14px;
  }
  .block {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .ticks {
    display: flex;
    align-items: flex-end;
    gap: 2px;
    height: 22px;
  }
  .ticks span {
    flex: 1;
    height: 12px;
    border-radius: 1px;
    background: var(--edge);
  }
  .ticks .test {
    height: 22px;
  }
  .ticks .done {
    background: var(--effort);
  }
  .ticks .next {
    background: var(--chalk);
  }
  .name {
    font-size: var(--fs-sm);
    font-weight: 700;
    color: var(--dust);
  }
  .now .name {
    color: var(--chalk);
  }
</style>
