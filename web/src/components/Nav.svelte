<script lang="ts">
  import Icon from './Icon.svelte'
  import { router } from '../lib/router.svelte'

  const tabs = [
    { href: '#/', label: 'Today', icon: 'house', match: (p: string) => p === '/' },
    { href: '#/library', label: 'Library', icon: 'book-open', match: (p: string) => p.startsWith('/library') },
    { href: '#/progress', label: 'Progress', icon: 'chart-line', match: (p: string) => p.startsWith('/progress') || p.startsWith('/history') },
    { href: '#/settings', label: 'Settings', icon: 'settings', match: (p: string) => p.startsWith('/settings') },
  ]
</script>

<nav aria-label="Main">
  <a class="brand" href="#/" aria-label="Gymmy home">
    <img src="/icon.svg" alt="" width="40" height="40" />
  </a>
  {#each tabs as t (t.href)}
    <a href={t.href} aria-current={t.match(router.route.path) ? 'page' : undefined}>
      <Icon name={t.icon} size={24} />
      <span>{t.label}</span>
    </a>
  {/each}
</nav>

<style>
  nav {
    position: fixed;
    z-index: 20;
    inset: auto 0 0 0;
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    height: calc(var(--nav-h) + env(safe-area-inset-bottom));
    padding-bottom: env(safe-area-inset-bottom);
    background: rgb(23 27 33 / 0.94);
    backdrop-filter: blur(10px);
    border-top: 1px solid var(--edge);
  }
  .brand {
    display: none;
  }
  a {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    min-height: var(--tap);
    color: var(--dust);
    text-decoration: none;
    font-size: 0.75rem;
    font-weight: 700;
  }
  a[aria-current='page'] {
    color: var(--chalk);
  }
  a[aria-current='page'] :global(.icon) {
    color: var(--effort);
  }

  @media (min-width: 900px) {
    nav {
      inset: 0 auto 0 0;
      width: var(--rail-w);
      height: 100dvh;
      grid-template-columns: 1fr;
      grid-auto-rows: 76px;
      align-content: start;
      padding: calc(env(safe-area-inset-top) + 16px) 0 0 env(safe-area-inset-left);
      border-top: 0;
      border-right: 1px solid var(--edge);
    }
    .brand {
      display: flex;
      margin-bottom: 12px;
    }
    .brand img {
      border-radius: 10px;
    }
  }
</style>
