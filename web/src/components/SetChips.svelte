<script lang="ts">
  import Icon from './Icon.svelte'

  let {
    sets,
    target,
    unit,
    logged,
    onlog,
    onedit,
  }: {
    sets: number
    target: number
    unit: 'reps' | 'secs'
    logged: number[]
    onlog: () => void
    onedit: (setNo: number, value: number) => void
  } = $props()

  let editing = $state<number | null>(null)
  let draft = $state(0)
  const step = $derived(unit === 'secs' ? 5 : 1)

  function open(i: number) {
    editing = i
    draft = logged[i]
  }
  function save() {
    if (editing !== null) onedit(editing, draft)
    editing = null
  }
</script>

<div class="chips" role="group" aria-label="Sets" style="--cols: {Math.min(Math.max(sets, logged.length), 4)}">
  {#each Array(sets) as _, i}
    {#if i < logged.length}
      <button class="set done" class:short={logged[i] < target} onclick={() => open(i)} aria-label="Set {i + 1}: {logged[i]} {unit}. Tap to change.">
        <span class="num">{logged[i]}</span>
        <Icon name="check" size={16} stroke={3} />
      </button>
    {:else if i === logged.length}
      <button class="set next" onclick={onlog} aria-label="Log set {i + 1}: {target} {unit}">
        <span class="num">{target}</span>
        <span class="tap">Tap when done</span>
      </button>
    {:else}
      <span class="set later" aria-hidden="true"><span class="num">{target}</span></span>
    {/if}
  {/each}
</div>

{#if editing !== null}
  <div class="edit" role="group" aria-label="Change set {editing + 1}">
    <span>Set {editing + 1}</span>
    <button class="icon-btn" aria-label="Less" onclick={() => (draft = Math.max(0, draft - step))}><Icon name="minus" /></button>
    <output class="num" aria-live="polite">{draft}</output>
    <button class="icon-btn" aria-label="More" onclick={() => (draft += step)}><Icon name="plus" /></button>
    <button class="btn primary" onclick={save}>Save</button>
  </div>
{/if}

<style>
  .chips {
    display: grid;
    grid-template-columns: repeat(var(--cols), minmax(0, 1fr));
    gap: 10px;
  }
  .set {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    min-height: 84px;
    border-radius: var(--r-md);
    border: 2px solid var(--edge);
    background: transparent;
    touch-action: manipulation;
  }
  .set .num {
    font-size: 2.4rem;
  }
  .set.done {
    border-color: var(--effort);
    background: var(--effort);
    color: var(--effort-ink);
  }
  .set.done.short {
    background: var(--effort-faint);
    color: var(--chalk);
  }
  .set.next {
    border-color: var(--chalk);
    border-style: solid;
    background: var(--plate);
  }
  .tap {
    font-size: 0.75rem;
    line-height: 1.2;
    text-align: center;
    color: var(--dust);
    font-weight: 700;
  }
  .set.later {
    color: var(--dust-2);
    border-style: dashed;
  }
  .edit {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-top: 12px;
    padding: 10px 12px;
    border-radius: var(--r-md);
    background: var(--plate);
  }
  .edit span {
    color: var(--dust);
    font-weight: 700;
    margin-right: auto;
  }
  .edit output {
    min-width: 2.2ch;
    text-align: center;
    font-size: 2rem;
  }
</style>
