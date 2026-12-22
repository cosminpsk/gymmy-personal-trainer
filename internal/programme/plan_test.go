package programme

import (
	"slices"
	"testing"
)

func exIDs(p SessionPlan) []string {
	var out []string
	for _, e := range p.Exercises {
		out = append(out, e.ExerciseID)
	}
	return out
}

func strength(date, tpl string, ex ...ExResult) SessionResult {
	return SessionResult{Date: date, TemplateID: tpl, Kind: "strength", Phase: phaseOf(tpl), Exercises: ex}
}

func phaseOf(tpl string) string {
	switch tpl[:5] {
	case "found":
		return "foundation"
	case "build":
		return "build"
	}
	return "split"
}

func ex(slot, id string, rating Rating, done ...int) ExResult {
	return ExResult{SlotID: slot, ExerciseID: id, Done: done, Rating: rating}
}

func TestNextStrengthRotatesAB(t *testing.T) {
	c := cat(t)
	p := NextStrength(c, "foundation", "2026-12-07", nil, Replay(c, nil), 12)
	if p.TemplateID != "foundation-a" || p.Kind != "strength" || p.Phase != "foundation" {
		t.Fatalf("first plan = %s/%s/%s", p.TemplateID, p.Kind, p.Phase)
	}
	hist := []SessionResult{strength("2026-12-07", "foundation-a")}
	if p := NextStrength(c, "foundation", "2026-12-07", hist, Replay(c, hist), 12); p.TemplateID != "foundation-b" {
		t.Errorf("second plan = %s, want foundation-b", p.TemplateID)
	}
	hist = append(hist, strength("2026-12-09", "foundation-b"))
	if p := NextStrength(c, "foundation", "2026-12-07", hist, Replay(c, hist), 12); p.TemplateID != "foundation-a" {
		t.Errorf("third plan = %s, want foundation-a", p.TemplateID)
	}
	if len(p.Warmup) != 4 || p.EstMinutes == 0 {
		t.Errorf("warmup=%d est=%d", len(p.Warmup), p.EstMinutes)
	}
}

func TestNextStrengthCountsOnlyCurrentPhaseSinceStart(t *testing.T) {
	c := cat(t)
	hist := []SessionResult{strength("2026-12-01", "foundation-a")} // before a repeat on 12-07
	if p := NextStrength(c, "foundation", "2026-12-07", hist, Replay(c, hist), 12); p.TemplateID != "foundation-a" {
		t.Errorf("plan = %s, want foundation-a after phase restart", p.TemplateID)
	}
}

func TestSwingHiddenUntilUnlocked(t *testing.T) {
	c := cat(t)
	p := NextStrength(c, "foundation", "2026-12-07", nil, Replay(c, nil), 12)
	if slices.Contains(exIDs(p), "two-hand-swing") {
		t.Errorf("swing planned before unlock: %v", exIDs(p))
	}
}

func TestSwingAppearsAfterTwoQualifyingDeadliftSessions(t *testing.T) {
	c := cat(t)
	one := []SessionResult{strength("2026-12-07", "foundation-a", ex("hinge", "kb-deadlift", OK, 10, 10, 10))}
	if SwingUnlocked(c, one) {
		t.Fatal("unlocked after one session")
	}
	weak := append(one, strength("2026-12-09", "foundation-b", ex("hinge", "kb-deadlift", Hard, 10, 10, 10)))
	if SwingUnlocked(c, weak) {
		t.Fatal("unlocked by a 'hard' session")
	}
	two := append(one, strength("2026-12-09", "foundation-b", ex("hinge", "kb-deadlift", Easy, 11, 10, 10)))
	if !SwingUnlocked(c, two) {
		t.Fatal("not unlocked after two qualifying sessions")
	}
	p := NextStrength(c, "foundation", "2026-12-07", two, Replay(c, two), 12)
	if !slices.Contains(exIDs(p), "two-hand-swing") {
		t.Errorf("swing missing after unlock: %v", exIDs(p))
	}
	if p.Finisher == nil || p.Finisher.ID != "bw-circuit" {
		t.Errorf("foundation finisher = %+v", p.Finisher)
	}
}

func TestFinisherFallsBackBeforeUnlock(t *testing.T) {
	c := cat(t)
	p := NextStrength(c, "build", "2026-12-07", nil, Replay(c, nil), 12)
	if p.Finisher == nil || p.Finisher.ID != "bw-circuit" || p.Finisher.Rounds != 2 {
		t.Errorf("finisher = %+v, want bw-circuit level 0", p.Finisher)
	}
}

func TestTargetsComeFromState(t *testing.T) {
	c := cat(t)
	hist := []SessionResult{
		strength("2026-12-07", "foundation-a", ex("hinge", "kb-deadlift", OK, 8, 8, 8)),
		strength("2026-12-09", "foundation-b"),
	}
	p := NextStrength(c, "foundation", "2026-12-07", hist, Replay(c, hist), 12)
	got := p.Exercises[0]
	if got.ExerciseID != "kb-deadlift" || got.Sets != 3 || got.Target != 9 || got.LoadKg != 12 || got.Unit != "reps" || got.RestSecs != 90 {
		t.Errorf("deadlift planned = %+v", got)
	}
	for _, e := range p.Exercises {
		if e.ExerciseID == "dead-bug" && (!e.PerSide || e.LoadKg != 0) {
			t.Errorf("dead bug = %+v, want per side, bodyweight", e)
		}
	}
	if p.Muscles["glutes"] != 1 || p.Muscles["front_delts"] != 0.5 {
		t.Errorf("muscles = %v", p.Muscles)
	}
}

func TestMasteredMovesToHarderVariant(t *testing.T) {
	c := cat(t)
	st := Replay(c, nil)
	st.Ex["box-goblet-squat"] = ExState{Sets: 4, Target: 15, Seen: true, Mastered: true}
	p := NextStrength(c, "foundation", "2026-12-07", nil, st, 12)
	var got PlannedExercise
	for _, e := range p.Exercises {
		if e.SlotID == "squat" {
			got = e
		}
	}
	if got.ExerciseID != "goblet-squat" || got.Sets != 3 || got.Target != 8 || got.Maxed {
		t.Errorf("squat slot = %+v, want goblet-squat 3x8", got)
	}
}

func TestMaxedChainFlagsHeavierBell(t *testing.T) {
	c := cat(t)
	st := Replay(c, nil)
	for _, id := range c.Variants("box-goblet-squat") {
		st.Ex[id] = ExState{Sets: 4, Target: 15, Seen: true, Mastered: true}
	}
	p := NextStrength(c, "foundation", "2026-12-07", nil, st, 12)
	for _, e := range p.Exercises {
		if e.SlotID == "squat" {
			if e.ExerciseID != "goblet-squat-pause" || !e.Maxed || e.Sets != 4 || e.Target != 15 {
				t.Errorf("squat slot = %+v, want maxed goblet-squat-pause 4x15", e)
			}
			return
		}
	}
	t.Fatal("no squat slot")
}

func TestNextPracticeRotates(t *testing.T) {
	c := cat(t)
	p := NextPractice(c, nil, Replay(c, nil), 12)
	if p.TemplateID != "practice-mobility" || p.Kind != "practice" || p.Finisher != nil {
		t.Errorf("practice = %s kind=%s fin=%v", p.TemplateID, p.Kind, p.Finisher)
	}
	hist := []SessionResult{{Date: "2026-12-08", TemplateID: "practice-mobility", Kind: "practice"}}
	p = NextPractice(c, hist, Replay(c, hist), 12)
	if p.TemplateID != "practice-swing" || slices.Contains(exIDs(p), "two-hand-swing") {
		t.Errorf("second practice = %s %v (swing must stay locked)", p.TemplateID, exIDs(p))
	}
}

func benchSessions() []SessionResult {
	return []SessionResult{strength("2026-12-10", "foundation-a",
		ex("squat", "goblet-squat-tempo", OK, 12, 12, 13),
		ex("hinge", "kb-deadlift", OK, 15, 15, 15),
		ex("swing", "two-hand-swing", OK, 10, 10, 10, 10, 10),
	), strength("2026-12-11", "foundation-b", ex("pull", "bent-over-row", OK, 12, 12, 12))}
}

func TestGateNeedsSessionsDaysAndBenchmarks(t *testing.T) {
	c := cat(t)
	var hist []SessionResult
	for i := range 8 {
		hist = append(hist, strength("2026-12-0"+string(rune('1'+i)), "foundation-a"))
	}
	hist = append(hist, benchSessions()...) // 10 sessions, all benchmarks
	g := Gate(c, "foundation", "2026-12-01", "2026-12-22", hist)
	if !g.Met || g.Sessions != 10 || g.Days != 21 || g.MinSessions != 10 || g.MinDays != 21 || g.Final {
		t.Fatalf("gate = %+v, want met", g)
	}
	if g := Gate(c, "foundation", "2026-12-01", "2026-12-21", hist); g.Met {
		t.Error("met with only 20 days")
	}
	if g := Gate(c, "foundation", "2026-12-01", "2026-12-22", hist[1:]); g.Met {
		t.Error("met with 9 sessions")
	}
	noSwing := append(append([]SessionResult{}, hist[:9]...), strength("2026-12-11", "foundation-b", ex("pull", "bent-over-row", OK, 12, 12, 12)))
	noSwing[8] = strength("2026-12-10", "foundation-a", ex("squat", "goblet-squat", OK, 12, 12, 12), ex("hinge", "kb-deadlift", OK, 15, 15, 15))
	g = Gate(c, "foundation", "2026-12-01", "2026-12-22", noSwing)
	if g.Met {
		t.Error("met without the swing benchmark")
	}
	if b := g.Benchmarks[3]; b.Met || b.Label != "Swings 5 × 10" || b.Best != "" {
		t.Errorf("swing benchmark = %+v", b)
	}
}

func TestBenchmarkCountsHarderVariant(t *testing.T) {
	c := cat(t)
	g := Gate(c, "foundation", "2026-12-01", "2026-12-22", benchSessions())
	if b := g.Benchmarks[0]; !b.Met || b.Best != "3×12" {
		t.Errorf("goblet benchmark via tempo = %+v", b)
	}
	if b := g.Benchmarks[2]; !b.Met {
		t.Errorf("row benchmark via bent-over row = %+v", b)
	}
}

func TestBenchmarkBestShowsProgress(t *testing.T) {
	c := cat(t)
	hist := []SessionResult{strength("2026-12-10", "foundation-a", ex("hinge", "kb-deadlift", OK, 12, 11, 13))}
	g := Gate(c, "foundation", "2026-12-01", "2026-12-12", hist)
	if b := g.Benchmarks[1]; b.Met || b.Best != "3×11" {
		t.Errorf("deadlift benchmark = %+v, want best 3×11", b)
	}
}

func TestSplitIsFinal(t *testing.T) {
	c := cat(t)
	g := Gate(c, "split", "2026-01-01", "2026-12-22", nil)
	if !g.Final || g.Met {
		t.Errorf("split gate = %+v", g)
	}
}

func complexDone(date string, rounds int) SessionResult {
	s := SessionResult{Date: date, TemplateID: "ajax-complex", Kind: "complex", Phase: "foundation"}
	for _, e := range [][2]any{{"squat", "goblet-squat"}, {"swing", "two-hand-swing"}} {
		done := make([]int, rounds)
		for i := range done {
			done[i] = 10
		}
		s.Exercises = append(s.Exercises, ExResult{SlotID: e[0].(string), ExerciseID: e[1].(string), Done: done})
	}
	return s
}

func TestComplexPlan(t *testing.T) {
	c := cat(t)
	p := Complex(c, "ajax-complex", nil, 12)
	want := []string{"one-arm-clean", "goblet-squat", "two-hand-swing", "american-swing", "kb-curl", "overhead-triceps-extension", "kb-pullover", "push-up"}
	if !slices.Equal(exIDs(p), want) || p.Kind != "complex" || p.AmrapMins != 20 || len(p.Warmup) != 4 {
		t.Fatalf("plan = %+v", p)
	}
	if e := p.Exercises[0]; e.Target != 5 || !e.PerSide || e.LoadKg != 12 {
		t.Errorf("clean = %+v, want 5 / side with 12 kg", e)
	}
	if e := p.Exercises[7]; e.Target != 5 || e.LoadKg != 0 {
		t.Errorf("push-up = %+v, want 5 bodyweight", e)
	}
	if p.BestRounds != 0 || p.LastRounds != 0 {
		t.Errorf("rounds before any = %d/%d", p.BestRounds, p.LastRounds)
	}
	hist := []SessionResult{complexDone("2026-12-07", 5), complexDone("2026-12-08", 7), complexDone("2026-12-09", 6)}
	if p := Complex(c, "ajax-complex", hist, 12); p.BestRounds != 7 || p.LastRounds != 6 {
		t.Errorf("best/last = %d/%d, want 7/6", p.BestRounds, p.LastRounds)
	}
	if p := Complex(c, "foundation-a", nil, 12); p.TemplateID != "" {
		t.Errorf("Complex(strength template) = %s", p.TemplateID)
	}
}

func TestComplexIsOutsideTheProgramme(t *testing.T) {
	c := cat(t)
	hist := []SessionResult{complexDone("2026-12-07", 8), complexDone("2026-12-08", 8)}
	g := Gate(c, "foundation", "2026-12-01", "2026-12-22", hist)
	if g.Sessions != 0 || g.Benchmarks[0].Best != "" || g.Benchmarks[3].Met {
		t.Errorf("gate counted the complex: %+v", g)
	}
	if st := Replay(c, hist); len(st.Ex) != 0 {
		t.Errorf("replay progressed from a complex: %+v", st.Ex)
	}
	if p := NextStrength(c, "foundation", "2026-12-01", hist, Replay(c, hist), 12); p.TemplateID != "foundation-a" {
		t.Errorf("next strength = %s", p.TemplateID)
	}
}
