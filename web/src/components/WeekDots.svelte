<script lang="ts">
  import { weekdayLong, weekdayShort } from '../lib/format'
  import type { WeekDay } from '../lib/types'

  let { week, today }: { week: WeekDay[]; today: string } = $props()

  function describe(d: WeekDay) {
    const parts = [weekdayLong(d.weekday)]
    if (d.planned) parts.push(`${d.planned} day`)
    if (d.done.length) parts.push(`done: ${d.done.join(' and ')}`)
    return parts.join(', ')
  }
</script>

<ol class="week" aria-label="This week">
  {#each week as d (d.date)}
    {@const done = d.done.includes('strength') ? 'strength' : d.done.length ? 'practice' : ''}
    <li class:today={d.date === today} aria-label={describe(d)}>
      <span class="day">{weekdayShort(d.weekday).slice(0, 2)}</span>
      <span class="dot {d.planned} {done ? 'done-' + done : ''}" aria-hidden="true"></span>
    </li>
  {/each}
</ol>

<style>
  .week {
    list-style: none;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(7, 1fr);
    gap: 4px;
  }
  li {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    padding: 8px 0;
    border-radius: var(--r-sm);
  }
  li.today {
    background: var(--plate);
  }
  .day {
    font-size: var(--fs-sm);
    color: var(--dust);
    font-weight: 700;
  }
  .today .day {
    color: var(--chalk);
  }
  .dot {
    width: 22px;
    height: 22px;
    border-radius: 50%;
    border: 2px dashed transparent;
  }
  .dot.strength {
    border: 2px solid var(--dust-2);
  }
  .dot.practice {
    border: 2px dashed var(--dust-2);
    transform: scale(0.75);
  }
  .dot.done-strength {
    border-color: var(--effort);
    background: var(--effort);
    transform: none;
  }
  .dot.done-practice {
    border-color: var(--chalk);
    background: var(--chalk);
  }
</style>
