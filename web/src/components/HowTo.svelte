<script lang="ts">
  // How to do an exercise: key poses, steps, what to remember and avoid.
  import { stills } from '../lib/stills'
  import type { Exercise } from '../lib/types'

  let { ex }: { ex: Exercise } = $props()
  const pics = $derived(stills(ex.id))
</script>

<div class="howto">
  {#if pics.length > 1}
    <div class="strip" role="img" aria-label="{ex.name}, step by step">
      {#each pics as src (src)}<img {src} alt="" loading="lazy" />{/each}
    </div>
  {/if}
  <ol class="steps">
    {#each ex.steps as s}<li>{s}</li>{/each}
  </ol>
  <section>
    <h3>Remember</h3>
    <ul class="cues">{#each ex.cues as c}<li>{c}</li>{/each}</ul>
  </section>
  <section>
    <h3>Avoid</h3>
    <ul class="mistakes">{#each ex.mistakes as m}<li>{m}</li>{/each}</ul>
  </section>
</div>

<style>
  .howto,
  section {
    display: flex;
    flex-direction: column;
    gap: 18px;
  }
  section {
    gap: 8px;
  }
  .strip {
    display: flex;
    justify-content: center;
    border-radius: var(--r-md);
    background: var(--stage);
    overflow: hidden;
  }
  .strip img {
    flex: 1 1 0;
    min-width: 0;
    max-width: 200px;
    aspect-ratio: 1;
    object-fit: contain;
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
</style>
