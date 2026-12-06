<script lang="ts">
  import { svg } from '../lib/icons'

  let { name, size = 20, stroke = 2 }: { name: string; size?: number; stroke?: number } = $props()
</script>

<span class="icon" style:width="{size}px" style:height="{size}px">{@html svg(name, size, stroke)}</span>

<style>
  .icon {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    line-height: 0;
  }
</style>
