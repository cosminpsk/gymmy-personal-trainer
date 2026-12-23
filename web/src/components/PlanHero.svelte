<script lang="ts">
  // Today's workout on a chalk card: what you'll do, in pictures, and one button.
  import Icon from './Icon.svelte'
  import { fmtReps } from '../lib/format'
  import { app } from '../lib/state.svelte'
  import { thumb } from '../lib/stills'
  import type { SessionPlan } from '../lib/types'

  let { plan, kicker, cta = 'Start', onstart }: { plan: SessionPlan; kicker: string; cta?: string; onstart: () => void } = $props()
  const bell = $derived(Math.max(0, ...plan.exercises.map((e) => e.load_kg)))
  const facts = $derived(
    [
      `${plan.est_minutes} min`,
      plan.amrap_mins ? 'as many rounds as you can' : plan.rounds > 1 ? `${plan.rounds} rounds` : '',
      bell ? `${bell} kg` : 'no bell needed',
    ].filter(Boolean),
  )
</script>

<section class="hero">
  <header>
    <p class="kicker">{kicker}</p>
    <h2>{plan.name}</h2>
    <p class="facts">{facts.join(' · ')}</p>
  </header>
  <ul class:many={plan.exercises.length > 4}>
    {#each plan.exercises as e (e.slot_id)}
      <li>
        <a href="#/library/{e.exercise_id}">
          <img src={thumb(e.exercise_id)} alt="" width="160" height="160" />
          <span class="num">{fmtReps(e.target, e.unit, false)}{#if e.per_side}<small>&nbsp;each side</small>{/if}</span>
          <span class="nm">{app.exName(e.exercise_id)}</span>
        </a>
      </li>
    {/each}
  </ul>
  <button class="btn primary big block" onclick={onstart}><Icon name="play" />{cta}</button>
</section>

<style>
  .hero {
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 20px 18px 18px;
    border-radius: var(--r-lg);
    background: radial-gradient(ellipse 90% 60% at 50% 50%, var(--stage-lit), var(--stage) 80%);
    color: var(--ink);
  }
  .kicker {
    font-weight: 700;
    font-size: var(--fs-sm);
    color: var(--ink-2);
  }
  h2 {
    font-family: var(--font-num);
    font-size: 2.9rem;
    font-weight: 800;
    line-height: 0.95;
    margin: 2px 0 6px;
  }
  .facts {
    color: var(--ink-2);
    font-weight: 700;
  }
  ul {
    list-style: none;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 4px 10px;
  }
  ul.many {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 10px;
  }
  .many li {
    flex: 0 0 calc((100% - 20px) / 3);
  }
  .many img {
    max-width: 110px;
  }
  .many small {
    display: block;
  }
  a {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    text-decoration: none;
  }
  img {
    width: 100%;
    max-width: 136px;
    height: auto;
    aspect-ratio: 1;
    object-fit: contain;
  }
  .num {
    font-size: 1.7rem;
  }
  .num small {
    font-family: var(--font-text);
    font-size: 0.85rem;
    font-weight: 700;
  }
  .nm {
    font-size: var(--fs-sm);
    line-height: 1.25;
    margin-top: 2px;
  }
  .hero :focus-visible {
    outline-color: var(--ink);
  }
  .btn {
    min-height: 68px;
    font-size: 1.3rem;
  }
  @media (min-width: 560px) {
    ul:not(.many) {
      grid-template-columns: repeat(4, 1fr);
    }
  }
</style>
