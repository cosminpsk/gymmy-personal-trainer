<script lang="ts">
  import BodyMap from '../components/BodyMap.svelte'
  import Icon from '../components/Icon.svelte'
  import { fromExercise } from '../lib/muscles'
  import { app } from '../lib/state.svelte'

  let { id, showBack = true }: { id: string; showBack?: boolean } = $props()

  const ex = $derived(app.exercise(id))
  const names = (ids: string[]) => ids.map((m) => app.muscles.get(m)?.name ?? m).join(', ')
  const locked = $derived(!!ex && isSwing(ex.id) && !app.today?.swing_unlocked)

  function isSwing(eid: string) {
    return eid === 'two-hand-swing' || eid === 'one-arm-swing' || eid === 'hand-to-hand-swing'
  }
  const patternName: Record<string, string> = {
    hinge: 'Hinge', squat: 'Squat', lunge: 'Lunge', push: 'Push', pull: 'Pull', carry: 'Carry', core: 'Core',
    getup: 'Get-up', mobility: 'Mobility', conditioning: 'Conditioning',
  }
</script>

{#if !ex}
  <p class="muted">That exercise isn't in the library.</p>
{:else}
  <article>
    {#if showBack}
      <a class="back" href="#/library"><Icon name="chevron-left" /> Library</a>
    {/if}
    <header>
      <h1>{ex.name}</h1>
      <p class="muted">
        {patternName[ex.pattern] ?? ex.pattern}, {ex.load === 'kb' ? 'with the kettlebell' : 'bodyweight'}{ex.per_side ? ', one side at a time' : ''}
      </p>
      {#if locked}
        <p class="lock"><Icon name="lock" size={16} /> Unlocks once your deadlift is solid: 3 × 10 rated OK in two sessions.</p>
      {/if}
    </header>

    <div class="map"><BodyMap intensities={fromExercise(ex)} size="lg" /></div>
    <dl class="works">
      <div><dt><span class="sw primary"></span>Works</dt><dd>{names(ex.primary)}</dd></div>
      {#if ex.secondary.length}<div><dt><span class="sw secondary"></span>Also helps</dt><dd>{names(ex.secondary)}</dd></div>{/if}
    </dl>

    <section>
      <h2>How to do it</h2>
      <ol class="steps">
        {#each ex.steps as s}<li>{s}</li>{/each}
      </ol>
    </section>
    <section>
      <h2>Remember</h2>
      <ul class="cues">
        {#each ex.cues as c}<li>{c}</li>{/each}
      </ul>
    </section>
    <section>
      <h2>Avoid</h2>
      <ul class="mistakes">
        {#each ex.mistakes as m}<li>{m}</li>{/each}
      </ul>
    </section>

    <a class="btn block" href={ex.video} target="_blank" rel="noopener noreferrer"><Icon name="external-link" size={18} /> Watch demo videos</a>

    {#if ex.easier || ex.harder}
      <nav class="variants" aria-label="Variations">
        {#if ex.easier}
          <a href="#/library/{ex.easier}"><span class="muted">Easier</span><strong>{app.exName(ex.easier)}</strong></a>
        {/if}
        {#if ex.harder}
          <a href="#/library/{ex.harder}"><span class="muted">Harder</span><strong>{app.exName(ex.harder)}</strong></a>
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
  .lock {
    display: flex;
    gap: 8px;
    align-items: flex-start;
    padding: 10px 12px;
    border-radius: var(--r-sm);
    background: var(--plate);
    color: var(--dust);
    font-size: var(--fs-sm);
  }
  .map {
    padding: 18px 0 6px;
    border-radius: var(--r-lg);
    background: var(--plate);
  }
  .works {
    display: grid;
    gap: 8px;
    margin: -8px 0 0;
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
  section {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .steps {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding-left: 1.6em;
  }
  .steps li::marker {
    font-family: var(--font-num);
    font-weight: 800;
    color: var(--effort);
    font-size: 1.15em;
  }
  .cues,
  .mistakes {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding-left: 1.2em;
  }
  .cues li {
    font-weight: 700;
  }
  .mistakes li {
    color: var(--dust);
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
