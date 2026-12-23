package programme

import (
	"fmt"
	"slices"
	"strings"
	"testing"
)

func exIDs(p SessionPlan) []string {
	var out []string
	for _, e := range p.Exercises {
		out = append(out, e.ExerciseID)
	}
	return out
}

func strength(date, tpl string, exs ...ExResult) SessionResult {
	phase := map[string]string{"base": "foundation", "buil": "build", "stro": "split"}[tpl[:4]]
	return SessionResult{Date: date, TemplateID: tpl, Kind: "strength", Phase: phase, Exercises: exs}
}

func ex(slot, id string, rating Rating, done ...int) ExResult {
	return ExResult{SlotID: slot, ExerciseID: id, Done: done, Rating: rating}
}

func complexDone(date string, rounds int, phase string) SessionResult {
	return SessionResult{Date: date, TemplateID: "ajax-complex", Kind: "complex", Phase: phase,
		Exercises: []ExResult{ex("squat", "goblet-squat", "", slices.Repeat([]int{10}, rounds)...)}}
}

const start = "2026-12-23"

// block is n workouts of the first phase, a day apart, in rotation.
func block(n int) []SessionResult {
	var out []SessionResult
	for i := range n {
		out = append(out, strength(AddDays(start, i), []string{"base-a", "base-b", "base-c"}[i%3]))
	}
	return out
}

func slotOf(p SessionPlan, id string) PlannedExercise {
	for _, e := range p.Exercises {
		if e.SlotID == id {
			return e
		}
	}
	return PlannedExercise{}
}

func TestNextWorkoutRotatesAndEndsWithTheTest(t *testing.T) {
	c := cat(t)
	want := strings.Fields("base-a base-b base-c base-a base-b base-c base-a base-b base-c base-a base-b ajax-complex base-a")
	for n, id := range want {
		hist := block(n)
		if n > 11 {
			hist[11] = complexDone(hist[11].Date, 6, "foundation")
		}
		p := NextWorkout(c, "foundation", start, hist, State{}, 12)
		if p.TemplateID != id || p.Phase != "foundation" {
			t.Errorf("workout %d = %s in %q, want %s", n+1, p.TemplateID, p.Phase, id)
		}
	}
}

func TestOnlyPlannedWorkoutsCount(t *testing.T) {
	c := cat(t)
	hist := []SessionResult{
		strength("2026-12-20", "base-a"), // before the start
		{Date: "2026-12-24", TemplateID: "foundation-a", Kind: "strength", Phase: "foundation"}, // an old plan's
		{Date: "2026-12-24", TemplateID: "five", Kind: "practice"},
		{Date: "2026-12-24", TemplateID: "walk", Kind: "walk"},
		complexDone("2026-12-25", 5, ""), // for fun
	}
	if p := NextWorkout(c, "foundation", start, hist, State{}, 12); p.TemplateID != "base-a" {
		t.Errorf("next = %s, want base-a", p.TemplateID)
	}
	if g := Status(c, "foundation", start, hist); g.Done != 0 || g.PlanDone != 0 {
		t.Errorf("status = %+v", g)
	}
}

func TestPlanCarriesTheClock(t *testing.T) {
	c := cat(t)
	p := NextWorkout(c, "foundation", start, nil, State{}, 12)
	if !slices.Equal(exIDs(p), []string{"goblet-squat", "incline-push-up", "two-hand-swing", "dead-bug"}) {
		t.Fatalf("first workout = %v", exIDs(p))
	}
	if p.Rounds != 3 || p.RoundRestSecs != 30 || len(p.Warmup) != 5 || len(p.Cooldown) != 2 || p.EstMinutes != 18 {
		t.Errorf("plan = rounds %d rest %d warm-up %d cool-down %d, %d min", p.Rounds, p.RoundRestSecs, len(p.Warmup), len(p.Cooldown), p.EstMinutes)
	}
	if e := p.Exercises[0]; e.Target != 8 || e.Sets != 3 || e.SlotSecs != 60 || e.LoadKg != 12 || e.PerSide {
		t.Errorf("squat = %+v", e)
	}
	if e := p.Exercises[3]; !e.PerSide || e.LoadKg != 0 {
		t.Errorf("dead bug = %+v, want per side, bodyweight", e)
	}
	if p.Muscles["quads"] != 1 {
		t.Errorf("muscles = %v", p.Muscles)
	}
}

// The promise on the Today screen: never more than about 25 minutes.
func TestWorkoutsStayShort(t *testing.T) {
	c := cat(t)
	for _, ph := range c.Phases {
		for i, id := range ph.Order {
			var hist []SessionResult
			for j := range i {
				hist = append(hist, SessionResult{Date: start, TemplateID: ph.Order[j], Kind: "strength", Phase: ph.ID})
			}
			if p := NextWorkout(c, ph.ID, start, hist, State{}, 12); p.TemplateID != id || p.EstMinutes < 15 || p.EstMinutes > 25 {
				t.Errorf("%s = %s, %d minutes", id, p.TemplateID, p.EstMinutes)
			}
		}
	}
	if p := Practice(c, c.Short, 12); p.EstMinutes != 5 || len(p.Warmup) != 0 {
		t.Errorf("short = %d minutes", p.EstMinutes)
	}
	if p := Practice(c, "base-a", 12); p.TemplateID != "" {
		t.Errorf("Practice(strength) = %s", p.TemplateID)
	}
}

func TestLadder(t *testing.T) {
	c := cat(t)
	st := State{"goblet-squat": {Target: 12, Seen: true, Mastered: true}}
	if e := slotOf(NextWorkout(c, "foundation", start, nil, st, 12), "squat"); e.ExerciseID != "goblet-squat-tempo" || e.Target != 6 || e.Maxed {
		t.Errorf("after mastering the squat = %+v, want tempo x6", e)
	}
	st["goblet-squat-tempo"] = ExState{Target: 8, Seen: true, Mastered: true}
	if e := slotOf(NextWorkout(c, "foundation", start, nil, st, 12), "squat"); e.ExerciseID != "goblet-squat-tempo" || e.Target != 8 || !e.Maxed {
		t.Errorf("top of the ladder = %+v, want maxed tempo x8", e)
	}
	// what you built carries into the next block
	if e := slotOf(NextWorkout(c, "build", start, nil, st, 12), "squat"); e.ExerciseID != "goblet-squat-pause" || e.Maxed {
		t.Errorf("next block = %+v, want the paused squat", e)
	}
}

// Someone who does every workout as planned should always get a plan that can
// be done, from the first workout to well past the last.
func TestWholePlanSimulated(t *testing.T) {
	c := cat(t)
	var hist []SessionResult
	date, seen := start, map[string]bool{}
	for _, ph := range c.Phases {
		begin := date
		for n := range ph.Sessions + 14 {
			if n >= ph.Sessions && c.NextPhase(ph.ID) != "" {
				break
			}
			p := NextWorkout(c, ph.ID, begin, hist, Replay(c, hist), 12)
			if len(p.Exercises) == 0 {
				t.Fatalf("%s workout %d is empty", ph.ID, n+1)
			}
			s := SessionResult{Date: date, TemplateID: p.TemplateID, Kind: p.Kind, Phase: p.Phase}
			for _, e := range p.Exercises {
				seen[e.ExerciseID] = true
				s.Exercises = append(s.Exercises, ex(e.SlotID, e.ExerciseID, OK, slices.Repeat([]int{e.Target}, max(e.Sets, 1))...))
			}
			hist, date = append(hist, s), AddDays(date, 2)
		}
		if g := Status(c, ph.ID, begin, hist); !g.Complete {
			t.Errorf("%s not complete: %+v", ph.ID, g)
		}
		date = AddDays(date, 1)
	}
	for _, id := range []string{"push-up", "one-arm-swing", "turkish-get-up", "single-leg-rdl", "clean-and-press"} {
		if !seen[id] {
			t.Errorf("the plan never got to %s", id)
		}
	}
}

func TestStatus(t *testing.T) {
	c := cat(t)
	g := Status(c, "foundation", start, block(5))
	if g != (PhaseStatus{Phase: "foundation", Done: 5, Sessions: 12, PlanDone: 5, PlanSize: 36}) {
		t.Errorf("status = %+v", g)
	}
	full := append(block(11), complexDone("2027-01-10", 6, "foundation"))
	if g := Status(c, "foundation", start, full); !g.Complete || g.PlanDone != 12 {
		t.Errorf("full block = %+v", g)
	}
	if g := Status(c, "split", "2027-03-01", nil); !g.Final || g.PlanDone != 24 || g.Complete {
		t.Errorf("last block = %+v", g)
	}
}

func TestComplexPlan(t *testing.T) {
	c := cat(t)
	hist := []SessionResult{complexDone("2026-12-07", 5, ""), complexDone("2026-12-08", 7, ""), complexDone("2026-12-09", 6, "")}
	p := Complex(c, "ajax-complex", hist, 12)
	want := []string{"one-arm-clean", "goblet-squat", "two-hand-swing", "american-swing", "kb-curl", "overhead-triceps-extension", "kb-pullover", "push-up"}
	if !slices.Equal(exIDs(p), want) || p.Kind != "complex" || p.AmrapMins != 20 || p.Phase != "" {
		t.Fatalf("plan = %+v", p)
	}
	if e := p.Exercises[0]; e.Target != 5 || !e.PerSide || e.LoadKg != 12 {
		t.Errorf("clean = %+v, want 5 / side with 12 kg", e)
	}
	if got := fmt.Sprint(p.BestRounds, p.LastRounds); got != "7 6" {
		t.Errorf("best and last = %s, want 7 6", got)
	}
	if p := Complex(c, "base-a", nil, 12); p.TemplateID != "" {
		t.Errorf("Complex(strength template) = %s", p.TemplateID)
	}
}
