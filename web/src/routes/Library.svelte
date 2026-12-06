<script lang="ts" module>
  // Kept outside the component so filters survive opening an exercise and coming back.
  let keptMuscle = ''
  let keptPattern = ''
</script>

<script lang="ts">
  import BodyMap from '../components/BodyMap.svelte'
  import Icon from '../components/Icon.svelte'
  import { fromExercise } from '../lib/muscles'
  import { router } from '../lib/router.svelte'
  import { app } from '../lib/state.svelte'
  import ExerciseDetail from './ExerciseDetail.svelte'

  let muscle = $state(keptMuscle)
  let pattern = $state(keptPattern)
  $effect(() => {
    keptMuscle = muscle
    keptPattern = pattern
  })

  const patterns = [
    ['', 'All'], ['hinge', 'Hinge'], ['squat', 'Squat'], ['lunge', 'Lunge'], ['push', 'Push'], ['pull', 'Pull'],
    ['core', 'Core'], ['getup', 'Get-up'], ['carry', 'Carry'], ['mobility', 'Mobility'], ['conditioning', 'Conditioning'],
  ]
  const swings = ['two-hand-swing', 'one-arm-swing', 'hand-to-hand-swing']

  const selectedId = $derived(router.route.path.startsWith('/library/') ? decodeURIComponent(router.route.path.slice(9)) : '')
  const list = $derived(
    (app.catalog?.exercises ?? []).filter(
      (e) => (!pattern || e.pattern === pattern) && (!muscle || e.primary.includes(muscle) || e.secondary.includes(muscle)),
    ),
  )
  const filterMap = $derived(muscle ? { [muscle]: 1 } : {})
  const locked = (id: string) => swings.includes(id) && !app.today?.swing_unlocked
</script>

<main class="page lib" class:has-detail={!!selectedId}>
  <div class="browse">
    <h1>Library</h1>
    <section class="filter" aria-label="Filter by muscle">
      <BodyMap intensities={filterMap} size="md" selected={muscle} onselect={(id) => (muscle = muscle === id ? '' : id)} />
      <p class="hint">
        {#if muscle}
          Showing exercises for <strong>{app.muscles.get(muscle)?.name}</strong>
          <button class="clear" onclick={() => (muscle = '')}><Icon name="x" size={16} /> Clear</button>
        {:else}
          <span class="muted">Tap a muscle to see exercises that work it.</span>
        {/if}
      </p>
    </section>
    <div class="patterns" role="group" aria-label="Movement">
      {#each patterns as [id, label] (id)}
        <button class="chip" aria-pressed={pattern === id} onclick={() => (pattern = id)}>{label}</button>
      {/each}
    </div>

    <ul class="list">
      {#each list as e (e.id)}
        <li>
          <a href="#/library/{e.id}" aria-current={selectedId === e.id ? 'page' : undefined}>
            <BodyMap intensities={fromExercise(e)} size="sm" captions={false} />
            <span class="name">
              <strong>{e.name}</strong>
              <span class="muted">{e.primary.map((m) => app.muscles.get(m)?.name ?? m).join(', ')}</span>
            </span>
            {#if locked(e.id)}<span class="badge" title="Unlocks after the deadlift"><Icon name="lock" size={16} /></span>{/if}
          </a>
        </li>
      {:else}
        <li class="muted empty">No exercises match. Clear a filter to see more.</li>
      {/each}
    </ul>
  </div>

  <div class="detail">
    {#if selectedId}
      <ExerciseDetail id={selectedId} />
    {:else}
      <p class="muted pick">Pick an exercise to see how to do it.</p>
    {/if}
  </div>
</main>

<style>
  .browse {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  .filter {
    padding: 16px 0 10px;
    border-radius: var(--r-lg);
    background: var(--plate);
  }
  .hint {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    min-height: var(--tap);
    padding: 0 12px;
    text-align: center;
  }
  .clear {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-height: 40px;
    padding: 0 12px;
    border: 1px solid var(--edge);
    border-radius: 999px;
    background: transparent;
    font-size: var(--fs-sm);
  }
  .patterns {
    display: flex;
    gap: 8px;
    overflow-x: auto;
    margin: 0 calc(-1 * var(--gutter));
    padding: 0 var(--gutter) 4px;
    scrollbar-width: none;
  }
  .patterns .chip {
    flex: none;
  }
  .list {
    list-style: none;
    padding: 0;
    display: flex;
    flex-direction: column;
  }
  .list a {
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    gap: 14px;
    padding: 10px 4px;
    border-bottom: 1px solid var(--edge);
    text-decoration: none;
  }
  .list a[aria-current='page'] {
    background: var(--plate);
    border-radius: var(--r-sm);
  }
  .name {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .name .muted {
    font-size: var(--fs-sm);
  }
  .badge {
    color: var(--dust);
    padding-right: 6px;
  }
  .empty {
    padding: 24px 0;
  }
  .detail {
    display: none;
  }

  /* Phone: an open exercise replaces the list. */
  @media (max-width: 767px) {
    .has-detail .browse {
      display: none;
    }
    .has-detail .detail {
      display: block;
    }
  }

  /* Tablet and up: list and detail side by side. */
  @media (min-width: 768px) {
    .lib {
      display: grid;
      grid-template-columns: minmax(300px, 380px) 1fr;
      gap: 32px;
      align-items: start;
    }
    .detail {
      display: block;
      position: sticky;
      top: 20px;
      max-height: calc(100dvh - 40px);
      overflow-y: auto;
      padding-right: 4px;
    }
    .detail :global(.back) {
      display: none;
    }
    .pick {
      padding-top: 64px;
    }
  }
</style>
