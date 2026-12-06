import { ApiError, getCatalog, getToday } from './api'
import type { Catalog, Exercise, Muscle, Today } from './types'

class AppState {
  catalog = $state<Catalog | null>(null)
  today = $state<Today | null>(null)
  needsSetup = $state(false)
  error = $state<string | null>(null)
  offline = $state(false)

  exercises = $derived(new Map<string, Exercise>((this.catalog?.exercises ?? []).map((e) => [e.id, e])))
  muscles = $derived(new Map<string, Muscle>((this.catalog?.muscles ?? []).map((m) => [m.id, m])))

  exercise(id: string): Exercise | undefined {
    return this.exercises.get(id)
  }

  exName(id: string): string {
    return this.exercises.get(id)?.name ?? id
  }

  async loadCatalog() {
    if (this.catalog) return
    this.catalog = await getCatalog()
  }

  async refresh() {
    try {
      await this.loadCatalog()
      this.today = await getToday()
      this.needsSetup = false
      this.error = null
      this.offline = false
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        this.needsSetup = true
        this.error = null
      } else {
        this.error = e instanceof Error ? e.message : String(e)
        this.offline = e instanceof ApiError && e.status === 0
      }
    }
  }
}

export const app = new AppState()
