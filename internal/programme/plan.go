package programme

import (
	"slices"
	"time"

	"gymmy/internal/catalog"
)

type PlannedExercise struct {
	SlotID     string  `json:"slot_id"`
	ExerciseID string  `json:"exercise_id"`
	Unit       string  `json:"unit"`
	PerSide    bool    `json:"per_side"`
	Maxed      bool    `json:"maxed"` // whole ladder mastered: suggest a heavier bell
	Sets       int     `json:"sets"`  // rounds
	Target     int     `json:"target"`
	SlotSecs   int     `json:"slot_secs"` // length on the clock, rest included
	LoadKg     float64 `json:"load_kg"`
}

type SessionPlan struct {
	TemplateID    string              `json:"template_id"`
	Name          string              `json:"name"`
	Kind          string              `json:"kind"`
	Phase         string              `json:"phase"`
	Blurb         string              `json:"blurb"`
	EstMinutes    int                 `json:"est_minutes"`
	Rounds        int                 `json:"rounds"`
	RoundRestSecs int                 `json:"round_rest_secs"`
	AmrapMins     int                 `json:"amrap_mins,omitempty"`
	BestRounds    int                 `json:"best_rounds,omitempty"` // complexes: most rounds logged so far
	LastRounds    int                 `json:"last_rounds,omitempty"` // complexes: rounds the last time
	Warmup        []catalog.TimedItem `json:"warmup"`
	Exercises     []PlannedExercise   `json:"exercises"`
	Cooldown      []catalog.TimedItem `json:"cooldown"`
	Muscles       map[string]float64  `json:"muscles"`
}

// inPhase reports whether s is one of the phase's planned workouts, done since
// it started. A complex only counts when it was planned as the phase's test
// (it then carries the phase); done for fun, it has none.
func inPhase(p catalog.Phase, start string, s SessionResult) bool {
	if s.Phase != p.ID || s.Date < start {
		return false
	}
	return (s.Kind == "strength" && slices.Contains(p.Order, s.TemplateID)) || (s.Kind == "complex" && s.TemplateID == p.Test)
}

func phaseCount(p catalog.Phase, start string, sessions []SessionResult) int {
	n := 0
	for _, s := range sessions {
		if inPhase(p, start, s) {
			n++
		}
	}
	return n
}

// NextWorkout plans the phase's next workout: the rotation, with the test
// complex as the last workout of the phase (and every so many after it, for a
// final phase that carries on).
func NextWorkout(c *catalog.Catalog, phase, start string, sessions []SessionResult, st State, bellKg float64) SessionPlan {
	p, ok := c.Phase(phase)
	if !ok {
		return SessionPlan{}
	}
	n := phaseCount(p, start, sessions)
	if n%p.Sessions == p.Sessions-1 {
		plan := Complex(c, p.Test, sessions, bellKg)
		plan.Phase = phase
		return plan
	}
	tpl, _ := c.Template(p.Order[n%p.Sessions%len(p.Order)])
	plan := build(c, tpl, st, bellKg, true)
	plan.Phase = phase
	return plan
}

// Practice plans a fixed session outside the rotation (the five-minute
// fallback, the easy day). It has no separate warm-up: it is gentle enough.
func Practice(c *catalog.Catalog, id string, bellKg float64) SessionPlan {
	tpl, ok := c.Template(id)
	if !ok || tpl.Kind != "practice" {
		return SessionPlan{}
	}
	return build(c, tpl, State{}, bellKg, false)
}

// Complex plans a complex (an AMRAP): every slot at its fixed reps per round,
// with the warm-up and the rounds logged before.
func Complex(c *catalog.Catalog, id string, sessions []SessionResult, bellKg float64) SessionPlan {
	tpl, ok := c.Template(id)
	if !ok || tpl.Kind != "complex" {
		return SessionPlan{}
	}
	plan := build(c, tpl, State{}, bellKg, true)
	plan.AmrapMins = tpl.AmrapMins
	for _, s := range sessions {
		if s.TemplateID == id {
			plan.LastRounds = Rounds(s)
			plan.BestRounds = max(plan.BestRounds, plan.LastRounds)
		}
	}
	return plan
}

// Rounds is the number of rounds in a logged complex: each round logs one set
// on every move, so it's the longest list of sets.
func Rounds(s SessionResult) int {
	n := 0
	for _, r := range s.Exercises {
		n = max(n, len(r.Done))
	}
	return n
}

func build(c *catalog.Catalog, tpl catalog.Template, st State, bellKg float64, bookends bool) SessionPlan {
	rounds := max(tpl.Rounds, 1)
	plan := SessionPlan{TemplateID: tpl.ID, Name: tpl.Name, Kind: tpl.Kind, Blurb: tpl.Blurb, Rounds: rounds, RoundRestSecs: tpl.RoundRestSecs,
		Warmup: []catalog.TimedItem{}, Cooldown: []catalog.TimedItem{}, Muscles: map[string]float64{}}
	if bookends {
		plan.Warmup, plan.Cooldown = c.Warmup, c.Cooldown
	}
	round := 0
	for _, sl := range tpl.Slots {
		pe := planSlot(sl, st)
		pe.Sets, pe.SlotSecs = rounds, catalog.SlotSecs(sl)
		e, _ := c.Exercise(pe.ExerciseID)
		pe.PerSide = e.PerSide
		if e.Load == "kb" {
			pe.LoadKg = bellKg
		}
		round += pe.SlotSecs
		plan.Exercises = append(plan.Exercises, pe)
		for _, m := range e.Primary {
			plan.Muscles[m] = 1
		}
		for _, m := range e.Secondary {
			plan.Muscles[m] = max(plan.Muscles[m], 0.5)
		}
	}
	secs := rounds*round + (rounds-1)*tpl.RoundRestSecs
	if tpl.Kind == "complex" {
		secs = tpl.AmrapMins * 60
	}
	for _, w := range plan.Warmup {
		secs += w.Secs
	}
	for _, w := range plan.Cooldown {
		secs += w.Secs
	}
	plan.EstMinutes = (secs + 30) / 60
	return plan
}

// planSlot picks the first exercise on the slot's ladder that isn't mastered
// yet, with its current target.
func planSlot(sl catalog.Slot, st State) PlannedExercise {
	for _, l := range sl.Chain {
		if !st[l.ID].Mastered {
			return PlannedExercise{SlotID: sl.ID, Unit: sl.Unit, ExerciseID: l.ID, Target: clamp(st[l.ID], l).Target}
		}
	}
	last := sl.Chain[len(sl.Chain)-1]
	return PlannedExercise{SlotID: sl.ID, Unit: sl.Unit, ExerciseID: last.ID, Target: last.Max, Maxed: true}
}

// PhaseStatus is where the owner is in a phase and in the whole plan.
type PhaseStatus struct {
	Phase    string `json:"phase"`
	Done     int    `json:"done"`     // workouts done in this phase
	Sessions int    `json:"sessions"` // workouts in this phase
	Complete bool   `json:"complete"`
	Final    bool   `json:"final"`
	PlanDone int    `json:"plan_done"` // workouts done, counting earlier phases as complete
	PlanSize int    `json:"plan_size"`
}

// Status reports progress through the phase and the plan.
func Status(c *catalog.Catalog, phase, start string, sessions []SessionResult) PhaseStatus {
	p, _ := c.Phase(phase)
	g := PhaseStatus{Phase: phase, Done: phaseCount(p, start, sessions), Sessions: p.Sessions, Final: c.NextPhase(phase) == ""}
	g.Complete = p.Sessions > 0 && g.Done >= p.Sessions
	before := true
	for _, x := range c.Phases {
		g.PlanSize += x.Sessions
		if x.ID == phase {
			before = false
		}
		if before {
			g.PlanDone += x.Sessions
		}
	}
	g.PlanDone += min(g.Done, g.Sessions)
	return g
}

func parseDate(s string) time.Time {
	t, _ := time.ParseInLocation(time.DateOnly, s, time.UTC)
	return t
}

// DaysBetween is the number of calendar days from a to b.
func DaysBetween(a, b string) int {
	return int(parseDate(b).Sub(parseDate(a)).Hours() / 24)
}
