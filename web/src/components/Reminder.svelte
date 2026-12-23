<script lang="ts">
  // The training-day reminder: a time, and this phone signed up for it.
  import Icon from './Icon.svelte'
  import { putSettings, pushTest } from '../lib/api'
  import { pushSupport, subscribeDevice } from '../lib/push'
  import { app } from '../lib/state.svelte'

  let { ondismiss }: { ondismiss?: () => void } = $props()

  const support = pushSupport()
  const at = $derived(app.today!.settings.remind_at)
  let time = $state(app.today!.settings.remind_at || '18:00')
  let busy = $state(false)
  let error = $state('')
  let tested = $state(false)

  async function run(f: () => Promise<unknown>) {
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
  const turnOn = () =>
    run(async () => {
      await subscribeDevice()
      await putSettings({ remind_at: time })
    })
  const turnOff = () => run(() => putSettings({ remind_at: '' }))
  const test = () => run(async () => (await pushTest(), (tested = true)))
</script>

{#if support === 'no'}
  <p class="muted">This browser can't show notifications.</p>
{:else if support === 'install'}
  <p class="muted">To get reminders on an iPhone or iPad, first add Gymmy to your Home Screen: tap Share, then Add to Home Screen, and open it from there.</p>
{:else}
  <p class="muted">
    {at ? `A nudge at ${at} on training days, only if you haven't trained yet.` : 'One nudge on training days, only if you haven’t trained yet.'}
  </p>
  <div class="row">
    <input type="time" aria-label="Reminder time" bind:value={time} disabled={busy} />
    {#if !at}
      <button class="btn primary" disabled={busy || !time} onclick={turnOn}><Icon name="bell" size={18} />Remind me</button>
    {:else}
      {#if time && time !== at}
        <button class="btn primary" disabled={busy} onclick={turnOn}>Save</button>
      {/if}
      <button class="btn ghost" disabled={busy} onclick={turnOff}>Turn off</button>
    {/if}
  </div>
  {#if at}
    <button class="link" disabled={busy} onclick={test}>{tested ? 'Sent. Send another' : 'Send a test notification'}</button>
    <button class="link" disabled={busy} onclick={turnOn}>Also remind me on this device</button>
  {/if}
{/if}
{#if ondismiss}<button class="link" onclick={ondismiss}>No thanks</button>{/if}
{#if error}<p class="error-line">{error}</p>{/if}

<style>
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
  input {
    min-width: 8ch;
    font-weight: 700;
  }
  .link {
    align-self: flex-start;
    min-height: 40px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--dust);
    text-decoration: underline;
    text-underline-offset: 3px;
  }
</style>
