import { postSession } from './api'
import { localDate } from './format'
import type { SessionSaved } from './types'

/** Logs a walk of so many minutes that ended just now. */
export function logWalk(mins: number, now = new Date()): Promise<SessionSaved> {
  return postSession({
    client_id: crypto.randomUUID(),
    date: localDate(now),
    kind: 'walk',
    template_id: 'walk',
    phase: '',
    started_at: new Date(now.getTime() - mins * 60_000).toISOString(),
    finished_at: now.toISOString(),
    notes: '',
    exercises: [],
  })
}
