<script lang="ts">
  import type { Rating } from '../lib/types'

  let { value, onrate, label = 'How did that feel?' }: { value: Rating | null; onrate: (r: Rating) => void; label?: string } = $props()

  const options: [Rating, string][] = [
    ['easy', 'Too easy'],
    ['ok', 'Just right'],
    ['hard', 'Too hard'],
  ]
</script>

<fieldset>
  <legend>{label}</legend>
  <div class="opts">
    {#each options as [r, text] (r)}
      <button class="opt {r}" aria-pressed={value === r} onclick={() => onrate(r)}>{text}</button>
    {/each}
  </div>
</fieldset>

<style>
  fieldset {
    border: 0;
    padding: 0;
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  legend {
    font-weight: 700;
    padding: 0;
    margin-bottom: 10px;
  }
  .opts {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
  }
  .opt {
    min-height: 56px;
    border: 1px solid var(--edge);
    border-radius: var(--r-md);
    background: var(--plate);
    font-weight: 700;
    color: var(--dust);
  }
  .opt[aria-pressed='true'] {
    border-color: var(--chalk);
    background: var(--plate-2);
    color: var(--chalk);
  }
  .opt.hard[aria-pressed='true'] {
    border-color: var(--effort);
  }
</style>
