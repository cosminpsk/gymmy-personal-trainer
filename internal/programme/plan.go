package programme

import (
	"fmt"
	"slices"
	"time"

	"gymmy/internal/catalog"
)

type PlannedExercise struct {
	SlotID     string  `json:"slot_id"`
	ExerciseID string  `json:"exercise_id"`
	Unit       string  `json:"unit"`
	PerSide    bool    `json:"per_side"`
	Maxed      bool    `json:"maxed"` // whole chain mastered: suggest a heavier bell
	Sets       int     `json:"sets"`
	Target     int     `json:"target"`
	RestSecs   int     `json:"rest_secs"`
	LoadKg     float64 `json:"load_kg"`
}

type PlannedFinisher struct {
	ID          string   `json:"id"`
	Name        string   `json:"name"`
	Format      string   `json:"format"`
	ExerciseIDs []string `json:"exercise_ids"`
	Notes       []string `json:"notes"`
	Level       int      `json:"level"`
	Levels      int      `json:"levels"`
	Rounds      int      `json:"rounds"`
	WorkSecs    int      `json:"work_secs"`
	RestSecs    int      `json:"rest_secs"`
}

type SessionPlan struct {
	TemplateID string               `json:"template_id"`
	Name       string               `json:"name"`
	Kind       string               `json:"kind"`
	Phase      string               `json:"phase"`
	EstMinutes int                  `json:"est_minutes"`
	AmrapMins  int                  `json:"amrap_mins,omitempty"`
	BestRounds int                  `json:"best_rounds,omitempty"` // complexes: most rounds logged so far
	LastRounds int                  `json:"last_rounds,omitempty"` // complexes: rounds the last time
	Warmup     []catalog.WarmupItem `json:"warmup"`
	Exercises  []PlannedExercise    `json:"exercises"`
	Finisher   *PlannedFinisher     `json:"finisher"`
	Muscles    map[string]float64   `json:"muscles"`
}

const swingUnlock = "swing"

// qualifies reports whether r has at least sets sets of at least min each.
func qualifies(r ExResult, sets, min int) bool {
	n := 0
	for _, d := range r.Done {
		if d >= min {
			n++
		}
	}
	return n >= sets
}

// SwingUnlocked: two sessions with a deadlift (or harder variant) of at
// least 3×10 rated ok or easy.
func SwingUnlocked(c *catalog.Catalog, sessions []SessionResult) bool {
	variants := c.Variants("kb-deadlift")
	n := 0
	for _, s := range sessions {
		for _, r := range s.Exercises {
			if slices.Contains(variants, r.ExerciseID) && (r.Rating == OK || r.Rating == Easy) && qualifies(r, 3, 10) {
				n++
				break
			}
		}
	}
	return n >= 2
}

// NextStrength plans the next strength session of the phase's rotation.
func NextStrength(c *catalog.Catalog, phase, phaseStart string, sessions []SessionResult, st State, bellKg float64) SessionPlan {
	p, _ := c.Phase(phase)
	n := 0
	for _, s := range sessions {
		if s.Kind == "strength" && s.Phase == phase && s.Date >= phaseStart {
			n++
		}
	}
	if len(p.Order) == 0 {
		return SessionPlan{}
	}
	tpl, _ := c.Template(p.Order[n%len(p.Order)])
	plan := build(c, tpl, st, SwingUnlocked(c, sessions), bellKg)
	plan.Phase = phase
	plan.Warmup = c.Warmup
	return plan
}

// NextPractice plans the next practice session (fixed prescriptions).
func NextPractice(c *catalog.Catalog, sessions []SessionResult, st State, bellKg float64) SessionPlan {
	n := 0
	for _, s := range sessions {
		if s.Kind == "practice" {
			n++
		}
	}
	if len(c.Practice) == 0 {
		return SessionPlan{}
	}
	tpl, _ := c.Template(c.Practice[n%len(c.Practice)])
	return build(c, tpl, State{}, SwingUnlocked(c, sessions), bellKg)
}

// Complex plans a complex (an AMRAP outside the programme): every slot at its
// fixed reps per round, with the warm-up and the rounds logged before.
func Complex(c *catalog.Catalog, id string, sessions []SessionResult, bellKg float64) SessionPlan {
	tpl, ok := c.Template(id)
	if !ok || tpl.Kind != "complex" {
		return SessionPlan{}
	}
	plan := build(c, tpl, State{}, true, bellKg)
	plan.AmrapMins = tpl.AmrapMins
	plan.Warmup = c.Warmup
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

func build(c *catalog.Catalog, tpl catalog.Template, st State, unlocked bool, bellKg float64) SessionPlan {
	plan := SessionPlan{TemplateID: tpl.ID, Name: tpl.Name, Kind: tpl.Kind, EstMinutes: tpl.EstMinutes, Muscles: map[string]float64{}}
	for _, sl := range tpl.Slots {
		if sl.Unlock == swingUnlock && !unlocked {
			continue
		}
		pe := planSlot(c, sl, st)
		e, _ := c.Exercise(pe.ExerciseID)
		pe.PerSide = e.PerSide
		if e.Load == "kb" {
			pe.LoadKg = bellKg
		}
		plan.Exercises = append(plan.Exercises, pe)
		for _, m := range e.Primary {
			plan.Muscles[m] = 1
		}
		for _, m := range e.Secondary {
			plan.Muscles[m] = max(plan.Muscles[m], 0.5)
		}
	}
	if tpl.Finisher != "" {
		f, _ := c.Finisher(tpl.Finisher)
		if f.Unlock == swingUnlock && !unlocked {
			f, _ = c.Finisher("bw-circuit")
		}
		lvl := min(st.Fin[f.ID].Level, len(f.Levels)-1)
		L := f.Levels[lvl]
		plan.Finisher = &PlannedFinisher{ID: f.ID, Name: f.Name, Format: f.Format, ExerciseIDs: f.ExerciseIDs, Notes: f.Notes,
			Level: lvl, Levels: len(f.Levels), Rounds: L.Rounds, WorkSecs: L.WorkSecs, RestSecs: L.RestSecs}
	}
	return plan
}

// planSlot picks the first not-yet-mastered exercise along the slot's chain
// (each chain ID followed by its harder variants) and its current targets.
func planSlot(c *catalog.Catalog, sl catalog.Slot, st State) PlannedExercise {
	var cands []string
	for _, id := range sl.Chain {
		for _, v := range c.Variants(id) {
			if !slices.Contains(cands, v) {
				cands = append(cands, v)
			}
		}
	}
	pe := PlannedExercise{SlotID: sl.ID, Unit: sl.Scheme.Unit, RestSecs: sl.Scheme.RestSecs}
	for _, id := range cands {
		if !st.Ex[id].Mastered {
			s := clamp(st.Ex[id], sl.Scheme)
			pe.ExerciseID, pe.Sets, pe.Target = id, s.Sets, s.Target
			return pe
		}
	}
	pe.ExerciseID, pe.Sets, pe.Target, pe.Maxed = cands[len(cands)-1], sl.Scheme.MaxSets, sl.Scheme.Max, true
	return pe
}

type BenchmarkStatus struct {
	Label string `json:"label"`
	Met   bool   `json:"met"`
	Best  string `json:"best"` // e.g. "3×10"; "" if never logged
}

type GateStatus struct {
	Phase       string            `json:"phase"`
	Sessions    int               `json:"sessions"`
	MinSessions int               `json:"min_sessions"`
	Days        int               `json:"days"`
	MinDays     int               `json:"min_days"`
	Benchmarks  []BenchmarkStatus `json:"benchmarks"`
	Met         bool              `json:"met"`
	Final       bool              `json:"final"`
}

func parseDate(s string) time.Time {
	t, _ := time.ParseInLocation(time.DateOnly, s, time.UTC)
	return t
}

// DaysBetween is the number of calendar days from a to b.
func DaysBetween(a, b string) int {
	return int(parseDate(b).Sub(parseDate(a)).Hours() / 24)
}

// Gate reports progress toward completing the phase.
func Gate(c *catalog.Catalog, phase, phaseStart, today string, sessions []SessionResult) GateStatus {
	p, _ := c.Phase(phase)
	g := GateStatus{Phase: phase, MinSessions: p.MinSessions, MinDays: p.MinDays, Days: DaysBetween(phaseStart, today),
		Final: c.NextPhase(phase) == "", Benchmarks: []BenchmarkStatus{}}
	var since []SessionResult
	for _, s := range sessions {
		if s.Date < phaseStart || s.Kind == "complex" {
			continue // a complex's fixed reps per round aren't a test of the benchmarks
		}
		since = append(since, s)
		if s.Kind == "strength" && s.Phase == phase {
			g.Sessions++
		}
	}
	allMet := true
	for _, b := range p.Benchmarks {
		bs := BenchmarkStatus{Label: b.Label}
		variants := c.Variants(b.ExerciseID)
		bestK, bestV := 0, 0
		for _, s := range since {
			for _, r := range s.Exercises {
				if !slices.Contains(variants, r.ExerciseID) || len(r.Done) == 0 {
					continue
				}
				d := slices.Clone(r.Done)
				slices.Sort(d)
				slices.Reverse(d)
				k := min(len(d), b.Sets)
				v := d[k-1]
				if k > bestK || (k == bestK && v > bestV) {
					bestK, bestV = k, v
				}
				if qualifies(r, b.Sets, b.Min) {
					bs.Met = true
				}
			}
		}
		if bestK > 0 {
			bs.Best = fmt.Sprintf("%d×%d", bestK, bestV)
		}
		allMet = allMet && bs.Met
		g.Benchmarks = append(g.Benchmarks, bs)
	}
	g.Met = !g.Final && allMet && g.Sessions >= p.MinSessions && g.Days >= p.MinDays
	return g
}
