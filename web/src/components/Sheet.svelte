<script lang="ts">
  import type { Snippet } from 'svelte'
  import Icon from './Icon.svelte'

  let {
    open = $bindable(false),
    title,
    children,
  }: { open?: boolean; title: string; children: Snippet } = $props()

  let dlg = $state<HTMLDialogElement>()

  $effect(() => {
    if (!dlg) return
    if (open && !dlg.open) dlg.showModal()
    else if (!open && dlg.open) dlg.close()
  })
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog bind:this={dlg} onclose={() => (open = false)} onclick={(e) => e.target === dlg && (open = false)}>
  <div class="sheet">
    <div class="grabber"></div>
    <header>
      <h2>{title}</h2>
      <button class="icon-btn plain" aria-label="Close" onclick={() => (open = false)}><Icon name="x" /></button>
    </header>
    {#if open}{@render children()}{/if}
  </div>
</dialog>

<style>
  dialog {
    width: 100%;
    max-width: 560px;
    max-height: 92dvh;
    margin: auto auto 0;
    padding: 0;
    border: 0;
    border-radius: 24px 24px 0 0;
    border-top: 1px solid var(--border);
    background: var(--surface);
    color: var(--text);
    overflow: hidden auto;
  }
  dialog[open] {
    animation: up 0.25s cubic-bezier(0.2, 0.9, 0.3, 1);
  }
  dialog::backdrop {
    background: rgb(0 0 0 / 0.6);
    backdrop-filter: blur(2px);
  }
  @media (min-width: 600px) {
    dialog {
      margin: auto;
      border-radius: 24px;
    }
  }
  .sheet {
    padding: 8px 20px calc(env(safe-area-inset-bottom) + 20px);
  }
  .grabber {
    width: 36px;
    height: 5px;
    margin: 0 auto 8px;
    border-radius: 3px;
    background: var(--border);
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 12px;
  }
  h2 {
    font-size: 20px;
    font-weight: 700;
  }
  @keyframes up {
    from {
      transform: translateY(40px);
      opacity: 0;
    }
  }
</style>
