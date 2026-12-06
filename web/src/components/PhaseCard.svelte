<script lang="ts">
  import Icon from './Icon.svelte'
  import { phaseAction } from '../lib/api'
  import { app } from '../lib/state.svelte'

  let { phaseName, nextName }: { phaseName: string; nextName: string } = $props()
  let busy = $state(false)
  let error = $state('')

  async function act(a: 'advance' | 'repeat') {
    busy = true
    error = ''
    try {
      await phaseAction(a)
      await app.refresh()
    } catch (e) {
      error = e instanceof Error ? e.message : String(e)
    } finally {
      busy = false
    }
  }
</script>

<section class="phase-done">
  <Icon name="trophy" size={32} />
  <h2>{phaseName} complete</h2>
  <p>You've hit every target for this phase. {nextName} adds harder moves and more work.</p>
  {#if error}<p class="error-line">{error}</p>{/if}
  <div class="row">
    <button class="btn primary big" disabled={busy} onclick={() => act('advance')}>Start {nextName}</button>
    <button class="btn ghost" disabled={busy} onclick={() => act('repeat')}>Repeat {phaseName}</button>
  </div>
</section>

<style>
  .phase-done {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 20px;
    border-radius: var(--r-lg);
    background: linear-gradient(160deg, rgb(225 29 72 / 0.28), var(--plate) 60%);
    border: 1px solid var(--effort);
  }
  .phase-done :global(.icon) {
    color: var(--effort);
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin-top: 6px;
  }
</style>
