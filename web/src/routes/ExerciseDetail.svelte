<script lang="ts">
  import ExerciseVisual from '../components/ExerciseVisual.svelte'
  import HowTo from '../components/HowTo.svelte'
  import Icon from '../components/Icon.svelte'
  import MoveThumb from '../components/MoveThumb.svelte'
  import { app } from '../lib/state.svelte'

  let { id, showBack = true }: { id: string; showBack?: boolean } = $props()

  const ex = $derived(app.exercise(id))
  const names = (ids: string[]) => ids.map((m) => app.muscles.get(m)?.name ?? m).join(', ')
  const patternName: Record<string, string> = {
    hinge: 'Hinge', squat: 'Squat', lunge: 'Lunge', push: 'Push', pull: 'Pull', carry: 'Carry', core: 'Core',
    getup: 'Get-up', mobility: 'Mobility', conditioning: 'Conditioning',
  }
</script>

{#if !ex}
  <p class="muted">That exercise isn't in the list.</p>
{:else}
  <article>
    {#if showBack}
      <a class="back" href="#/library"><Icon name="chevron-left" /> Moves</a>
    {/if}
    <header>
      <h1>{ex.name}</h1>
      <p class="muted">
        {patternName[ex.pattern] ?? ex.pattern}, {ex.load === 'kb' ? 'with the kettlebell' : 'bodyweight'}{ex.per_side ? ', one side at a time' : ''}
      </p>
    </header>

    <div class="look">
      {#key ex.id}<ExerciseVisual {ex} />{/key}
    </div>
    <p class="muted small">Drag to walk round it, tap to pause. Red is what works.</p>
    <dl class="works">
      <div><dt><span class="sw primary"></span>Works</dt><dd>{names(ex.primary)}</dd></div>
      {#if ex.secondary.length}<div><dt><span class="sw secondary"></span>Also helps</dt><dd>{names(ex.secondary)}</dd></div>{/if}
    </dl>

    <HowTo {ex} />

    <a class="btn block" href={ex.video} target="_blank" rel="noopener noreferrer"><Icon name="external-link" size={18} /> Watch demo videos</a>

    {#if ex.easier || ex.harder}
      <nav class="variants" aria-label="Variations">
        {#if ex.easier}
          <a href="#/library/{ex.easier}"><MoveThumb id={ex.easier} size={72} /><span class="muted">Easier</span><strong>{app.exName(ex.easier)}</strong></a>
        {/if}
        {#if ex.harder}
          <a href="#/library/{ex.harder}"><MoveThumb id={ex.harder} size={72} /><span class="muted">Harder</span><strong>{app.exName(ex.harder)}</strong></a>
        {/if}
      </nav>
    {/if}
  </article>
{/if}

<style>
  article {
    display: flex;
    flex-direction: column;
    gap: 22px;
    max-width: 640px;
  }
  .back {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-height: var(--tap);
    color: var(--dust);
    text-decoration: none;
    font-weight: 700;
    align-self: flex-start;
    margin: -12px 0 -12px -6px;
  }
  header {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  h1 {
    font-size: 2rem;
  }
  .look {
    height: clamp(320px, 52vh, 460px);
    border-radius: var(--r-lg);
    overflow: hidden;
  }
  .small {
    margin-top: -14px;
    font-size: var(--fs-sm);
    text-align: center;
  }
  .works {
    display: grid;
    gap: 8px;
    margin: 0;
  }
  .works div {
    display: grid;
    grid-template-columns: 7.5em 1fr;
    gap: 8px;
  }
  dt {
    display: flex;
    align-items: center;
    gap: 8px;
    color: var(--dust);
  }
  dd {
    margin: 0;
  }
  .sw {
    width: 12px;
    height: 12px;
    border-radius: 3px;
  }
  .sw.primary {
    background: var(--effort);
  }
  .sw.secondary {
    background: color-mix(in srgb, #e11d48 60%, #39414c);
  }
  .variants {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }
  .variants a {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 12px 14px;
    border: 1px solid var(--edge);
    border-radius: var(--r-md);
    text-decoration: none;
  }
  .variants a:only-child {
    grid-column: 1 / -1;
  }
</style>
