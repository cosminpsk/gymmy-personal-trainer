<script lang="ts">
  import Nav from './components/Nav.svelte'
  import { router } from './lib/router.svelte'
  import { app } from './lib/state.svelte'
  import Onboarding from './routes/Onboarding.svelte'
  import Today from './routes/Today.svelte'
  import Workout from './routes/Workout.svelte'
  import Library from './routes/Library.svelte'
  import Progress from './routes/Progress.svelte'
  import SessionDetail from './routes/SessionDetail.svelte'
  import Settings from './routes/Settings.svelte'

  let ready = $state(false)

  $effect(() => {
    app.refresh().finally(() => (ready = true))
    const onVisible = () => document.visibilityState === 'visible' && app.refresh()
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  })

  const path = $derived(router.route.path)
  const inWorkout = $derived(path === '/workout')
</script>

{#if !ready}
  <div class="splash" aria-busy="true"><img src="/icon.svg" alt="Gymmy" width="72" height="72" /></div>
{:else if app.needsSetup}
  <Onboarding />
{:else if !app.today && app.error}
  <main class="page">
    <h1>Can't load your plan</h1>
    <p class="muted">{app.error}</p>
    <button class="btn primary" onclick={() => app.refresh()}>Try again</button>
  </main>
{:else}
  {#if !inWorkout}<Nav />{/if}
  {#if inWorkout}
    <Workout />
  {:else if path.startsWith('/library')}
    <Library />
  {:else if path === '/progress'}
    <Progress />
  {:else if path.startsWith('/history/')}
    <SessionDetail />
  {:else if path === '/settings'}
    <Settings />
  {:else}
    <Today />
  {/if}
{/if}

<style>
  .splash {
    display: grid;
    place-items: center;
    min-height: 100dvh;
  }
  .splash img {
    border-radius: 16px;
  }
</style>
