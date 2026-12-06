<script lang="ts">
  import Sheet from './Sheet.svelte'
  import { postBody } from '../lib/api'
  import { parseWeight } from '../lib/format'
  import type { Units } from '../lib/types'

  let { open = $bindable(false), units, onsaved }: { open?: boolean; units: Units; onsaved?: () => void } = $props()

  let weightText = $state('')
  let waistText = $state('')
  let saving = $state(false)
  let error = $state('')

  const weight = $derived(parseWeight(weightText))
  const waist = $derived(parseWeight(waistText))
  const bad = $derived((weightText.trim() !== '' && weight === null) || (waistText.trim() !== '' && waist === null))
  const empty = $derived(weight === null && waist === null)

  async function save() {
    saving = true
    error = ''
    try {
      await postBody({ unit: units, ...(weight !== null ? { weight } : {}), ...(waist !== null ? { waist } : {}) })
      weightText = ''
      waistText = ''
      open = false
      onsaved?.()
    } catch (e) {
      error = e instanceof Error ? e.message : String(e)
    } finally {
      saving = false
    }
  }
</script>

<Sheet bind:open title="Log body measurements">
  <form
    class="form"
    onsubmit={(e) => {
      e.preventDefault()
      save()
    }}
  >
    <label>
      <span>Weight</span>
      <span class="field"><input inputmode="decimal" autocomplete="off" placeholder="0.0" bind:value={weightText} /><span class="unit">{units}</span></span>
    </label>
    <label>
      <span>Waist <span class="muted">(optional)</span></span>
      <span class="field"><input inputmode="decimal" autocomplete="off" placeholder="0.0" bind:value={waistText} /><span class="unit">{units === 'lb' ? 'in' : 'cm'}</span></span>
    </label>
    <p class="muted small">Weigh yourself at the same time each day, ideally in the morning. Your 7-day average matters more than any single day.</p>
    {#if bad}<p class="error-line">Enter numbers like 82.5</p>{/if}
    {#if error}<p class="error-line">{error}</p>{/if}
    <button class="btn primary big block" disabled={saving || bad || empty}>Save</button>
  </form>
</Sheet>

<style>
  .form {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  label {
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-weight: 700;
  }
  .field {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .field input {
    width: 8ch;
    font-family: var(--font-num);
    font-size: 2rem;
    font-weight: 800;
    text-align: right;
    min-height: 60px;
  }
  .unit {
    color: var(--dust);
  }
  .small {
    font-size: var(--fs-sm);
  }
</style>
