<script lang="ts">
  import { thumb } from '../lib/stills'

  let { id, size = 64 }: { id: string; size?: number } = $props()
  const src = $derived(thumb(id))
</script>

<span class="thumb" style:width="{size}px" style:height="{size}px">
  {#if src}<img {src} alt="" loading="lazy" decoding="async" width={size} height={size} />{/if}
</span>

<style>
  .thumb {
    display: block;
    flex: none;
    border-radius: var(--r-md);
    background: var(--stage);
    overflow: hidden;
  }
  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
</style>
