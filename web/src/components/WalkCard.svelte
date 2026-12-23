<script lang="ts">
  // One tap logs a walk; one more takes it back.
  import Icon from './Icon.svelte'
  import { deleteSession } from '../lib/api'
  import { app } from '../lib/state.svelte'
  import { logWalk } from '../lib/walk'

  let { title = 'Walked today?', text = '' }: { title?: string; text?: string } = $props()

  let busy = $state(false)
  let error = $state('')
  let last = $state<{ id: number; mins: number } | null>(null)

  async function run(f: () => Promise<void>) {
    busy = true
    error = ''
    try {
      await f()
      await app.refresh()
    } catch (e) {
      error = e instanceof Error ? e.message : String(e)
    } finally {
      busy = false
    }
  }
  const log = (mins: number) => run(async () => void (last = { id: (await logWalk(mins)).id, mins }))
  const undo = () =>
    run(async () => {
      await deleteSession(last!.id)
      last = null
    })
</script>

<section class="walk">
  <h3><Icon name="footprints" size={20} />{title}</h3>
  {#if last}
    <p class="logged"><span><strong>{last.mins} min</strong> logged.</span><button class="btn ghost" disabled={busy} onclick={undo}>Undo</button></p>
  {:else}
    {#if text}<p class="muted">{text}</p>{/if}
    <div class="mins" role="group" aria-label="Log a walk">
      {#each [10, 20, 30, 45, 60] as m (m)}
        <button class="chip" disabled={busy} aria-label="{m} minutes" onclick={() => log(m)}><span class="num">{m}</span></button>
      {/each}
    </div>
  {/if}
  {#if app.today?.walk_mins}<p class="muted small">{app.today.walk_mins} minutes this week</p>{:else}<p class="muted small">Tap the minutes to log it</p>{/if}
  {#if error}<p class="error-line">{error}</p>{/if}
</section>

<style>
  .walk {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 16px;
    border-radius: var(--r-lg);
    border: 1px solid var(--edge);
  }
  h3 {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .mins {
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    gap: 8px;
  }
  .mins .chip {
    padding: 0;
    color: var(--chalk);
  }
  .mins .num {
    font-size: 1.4rem;
  }
  .logged {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .small {
    font-size: var(--fs-sm);
  }
</style>
