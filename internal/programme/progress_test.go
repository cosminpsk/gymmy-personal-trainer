package programme

import (
	"reflect"
	"testing"

	"gymmy/internal/catalog"
)

var reps = catalog.Scheme{MinSets: 3, MaxSets: 4, Min: 8, Max: 12, Unit: "reps"}

func res(rating Rating, done ...int) ExResult { return ExResult{Done: done, Rating: rating} }

func TestApply(t *testing.T) {
	cases := []struct {
		name string
		st   ExState
		sc   catalog.Scheme
		r    ExResult
		want ExState
	}{
		{"unseen starts at min then ok increases target by step",
			ExState{}, reps, res("ok", 8, 8, 8), ExState{Sets: 3, Target: 9, Seen: true}},
		{"ok increases target by step",
			ExState{Sets: 3, Target: 9, Seen: true}, reps, res("ok", 9, 9, 9), ExState{Sets: 3, Target: 10, Seen: true}},
		{"unrated counts as ok",
			ExState{Sets: 3, Target: 9, Seen: true}, reps, res("", 9, 9, 9), ExState{Sets: 3, Target: 10, Seen: true}},
		{"easy increases by two steps",
			ExState{Sets: 3, Target: 9, Seen: true}, reps, res("easy", 9, 9, 9), ExState{Sets: 3, Target: 11, Seen: true}},
		{"easy increases by two steps capped at max",
			ExState{Sets: 3, Target: 11, Seen: true}, reps, res("easy", 11, 11, 11), ExState{Sets: 3, Target: 12, Seen: true}},
		{"at max adds set and resets target",
			ExState{Sets: 3, Target: 12, Seen: true}, reps, res("ok", 12, 12, 12), ExState{Sets: 4, Target: 8, Seen: true}},
		{"at max sets and max target masters",
			ExState{Sets: 4, Target: 12, Seen: true}, reps, res("ok", 12, 12, 12, 12), ExState{Sets: 4, Target: 12, Seen: true, Mastered: true}},
		{"one hard holds",
			ExState{Sets: 3, Target: 10, Seen: true}, reps, res("hard", 10, 10, 10), ExState{Sets: 3, Target: 10, HardStreak: 1, Seen: true}},
		{"two hard steps down target",
			ExState{Sets: 3, Target: 10, HardStreak: 1, Seen: true}, reps, res("hard", 10, 10, 10), ExState{Sets: 3, Target: 9, Seen: true}},
		{"two hard at min target drops a set",
			ExState{Sets: 4, Target: 8, HardStreak: 1, Seen: true}, reps, res("hard", 8, 8, 8, 8), ExState{Sets: 3, Target: 8, Seen: true}},
		{"two hard at the floor stays at the floor",
			ExState{Sets: 3, Target: 8, HardStreak: 1, Seen: true}, reps, res("hard", 8, 8, 8), ExState{Sets: 3, Target: 8, Seen: true}},
		{"missed reps counts as hard",
			ExState{Sets: 3, Target: 10, Seen: true}, reps, res("ok", 10, 10, 7), ExState{Sets: 3, Target: 10, HardStreak: 1, Seen: true}},
		{"too few sets counts as hard",
			ExState{Sets: 3, Target: 10, Seen: true}, reps, res("ok", 10, 10), ExState{Sets: 3, Target: 10, HardStreak: 1, Seen: true}},
		{"ok resets hard streak",
			ExState{Sets: 3, Target: 10, HardStreak: 1, Seen: true}, reps, res("ok", 10, 10, 10), ExState{Sets: 3, Target: 11, Seen: true}},
		{"skipped leaves state unchanged",
			ExState{Sets: 3, Target: 10, HardStreak: 1, Seen: true}, reps, res(""), ExState{Sets: 3, Target: 10, HardStreak: 1, Seen: true}},
		{"skipped unseen stays unseen",
			ExState{}, reps, res("hard"), ExState{}},
		{"secs scheme steps by 5",
			ExState{Sets: 2, Target: 30, Seen: true}, catalog.Scheme{MinSets: 2, MaxSets: 4, Min: 20, Max: 60, Unit: "secs"}, res("ok", 30, 30), ExState{Sets: 2, Target: 35, Seen: true}},
		{"state outside the scheme is clamped first",
			ExState{Sets: 6, Target: 20, Seen: true}, reps, res("hard", 12, 12, 12, 12), ExState{Sets: 4, Target: 12, HardStreak: 1, Seen: true}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := Apply(tc.st, tc.sc, tc.r); got != tc.want {
				t.Errorf("Apply = %+v, want %+v", got, tc.want)
			}
		})
	}
}

func TestApplyFinisher(t *testing.T) {
	f := catalog.Finisher{Levels: []catalog.FinisherLevel{{Rounds: 2}, {Rounds: 3}, {Rounds: 4}}}
	cases := []struct {
		name           string
		st             FinState
		done, planned  int
		rating         Rating
		want           FinState
	}{
		{"finisher advances", FinState{Level: 0}, 2, 2, "ok", FinState{Level: 1}},
		{"finisher advances and caps at last level", FinState{Level: 2}, 4, 4, "easy", FinState{Level: 2}},
		{"finisher incomplete rounds holds", FinState{Level: 1}, 2, 3, "ok", FinState{Level: 1, HardStreak: 1}},
		{"finisher two hard steps down", FinState{Level: 1, HardStreak: 1}, 3, 3, "hard", FinState{Level: 0}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := ApplyFinisher(tc.st, f, tc.done, tc.planned, tc.rating); got != tc.want {
				t.Errorf("ApplyFinisher = %+v, want %+v", got, tc.want)
			}
		})
	}
}

func cat(t *testing.T) *catalog.Catalog {
	t.Helper()
	c, err := catalog.Load()
	if err != nil {
		t.Fatal(err)
	}
	return c
}

func deadliftSession(date string, done ...int) SessionResult {
	return SessionResult{Date: date, TemplateID: "foundation-a", Kind: "strength", Phase: "foundation",
		Exercises: []ExResult{{SlotID: "hinge", ExerciseID: "kb-deadlift", Done: done, Rating: "ok"}},
		FinisherID: "bw-circuit", FinisherRoundsDone: 2, FinisherRoundsPlanned: 2, FinisherRating: "ok"}
}

func TestReplayIgnoresPracticeSessions(t *testing.T) {
	c := cat(t)
	practice := SessionResult{Date: "2026-12-08", TemplateID: "practice-swing", Kind: "practice",
		Exercises: []ExResult{{SlotID: "deadlift", ExerciseID: "kb-deadlift", Done: []int{8, 8}, Rating: "easy"}}}
	st := Replay(c, []SessionResult{practice})
	if len(st.Ex) != 0 || len(st.Fin) != 0 {
		t.Errorf("practice changed state: %+v", st)
	}
}

func TestReplayAppliesSchemeOfSlot(t *testing.T) {
	c := cat(t)
	st := Replay(c, []SessionResult{deadliftSession("2026-12-07", 8, 8, 8), deadliftSession("2026-12-09", 9, 9, 9)})
	if got := st.Ex["kb-deadlift"]; got != (ExState{Sets: 3, Target: 10, Seen: true}) {
		t.Errorf("deadlift state = %+v", got)
	}
	if got := st.Fin["bw-circuit"]; got.Level != 2 {
		t.Errorf("finisher level = %d, want 2", got.Level)
	}
}

func TestReplayIsDeterministic(t *testing.T) {
	c := cat(t)
	in := []SessionResult{deadliftSession("2026-12-07", 8, 8, 8), deadliftSession("2026-12-09", 9, 9, 5)}
	if a, b := Replay(c, in), Replay(c, in); !reflect.DeepEqual(a, b) {
		t.Errorf("Replay not deterministic: %+v vs %+v", a, b)
	}
}
