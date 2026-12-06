// What the exercise screen's forward button does. Partial sets are kept
// ("early"): the server counts them as a missed target, which is the point.
// Skip (which clears the exercise) is only offered when nothing is logged.
export function moveOn(logged: number, sets: number): 'skip' | 'early' | 'next' {
  if (logged === 0) return 'skip'
  return logged < sets ? 'early' : 'next'
}
