<script lang="ts">
  import { BACK, FRONT, SILHOUETTE } from './bodymap-paths'
  import { colourFor } from '../lib/muscles'
  import { app } from '../lib/state.svelte'

  let {
    intensities = {},
    size = 'md',
    onselect,
    selected,
    captions = size !== 'sm',
  }: {
    intensities?: Record<string, number>
    size?: 'sm' | 'md' | 'lg'
    onselect?: (muscleId: string) => void
    selected?: string
    captions?: boolean
  } = $props()

  const views = [
    { name: 'Front', regions: FRONT },
    { name: 'Back', regions: BACK },
  ]

  const worked = $derived(
    Object.entries(intensities)
      .filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => app.muscles.get(id)?.name ?? id),
  )
  const label = $derived(worked.length ? `Muscles worked: ${worked.join(', ')}` : 'Body map')

  function key(e: KeyboardEvent, id: string) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onselect?.(id)
    }
  }
</script>

<div class="map {size}" role={onselect ? 'group' : 'img'} aria-label={onselect ? 'Pick a muscle' : label}>
  {#each views as v (v.name)}
    <figure>
      <svg viewBox="0 0 200 420" aria-hidden={onselect ? undefined : 'true'}>
        {#each SILHOUETTE as d}<path class="body" {d} />{/each}
        {#each Object.entries(v.regions) as [id, paths] (id)}
          {#if onselect}
            <g
              class="muscle pick"
              class:sel={selected === id}
              role="button"
              tabindex="0"
              aria-label={app.muscles.get(id)?.name ?? id}
              aria-pressed={selected === id}
              onclick={() => onselect(id)}
              onkeydown={(e) => key(e, id)}
            >
              {#each paths as d}<path {d} fill={colourFor(intensities[id] ?? 0)} />{/each}
            </g>
          {:else}
            <g class="muscle">
              {#each paths as d}<path {d} fill={colourFor(intensities[id] ?? 0)} />{/each}
            </g>
          {/if}
        {/each}
      </svg>
      {#if captions}<figcaption>{v.name}</figcaption>{/if}
    </figure>
  {/each}
</div>

<style>
  .map {
    display: flex;
    justify-content: center;
    gap: 6%;
  }
  figure {
    margin: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
  }
  svg {
    display: block;
    height: var(--h);
    width: auto;
    overflow: visible;
  }
  .sm {
    --h: 84px;
    gap: 2px;
  }
  .md {
    --h: 210px;
  }
  .lg {
    --h: min(340px, 48vh);
  }
  .body {
    fill: var(--plate-2);
  }
  .muscle path {
    stroke: var(--iron);
    stroke-width: 1.4;
    stroke-linejoin: round;
    transition: fill 0.2s;
  }
  .sm .muscle path {
    stroke-width: 2.2;
  }
  .pick {
    cursor: pointer;
    outline: none;
  }
  .pick:hover path {
    filter: brightness(1.25);
  }
  .pick:focus-visible path,
  .pick.sel path {
    stroke: var(--chalk);
    stroke-width: 2.4;
  }
  figcaption {
    font-size: var(--fs-sm);
    color: var(--dust);
  }
</style>
