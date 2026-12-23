package programme

import (
	"testing"

	"gymmy/internal/catalog"
)

var reps = catalog.Link{ID: "x", Min: 8, Max: 12}

func res(rating Rating, done ...int) ExResult { return ExResult{Done: done, Rating: rating} }

func TestApply(t *testing.T) {
	cases := []struct {
		name string
		st   ExState
		l    catalog.Link
		unit string
		r    ExResult
		want ExState
	}{
		{"unseen starts at min, then goes up", ExState{}, reps, "reps", res("ok", 8, 8, 8), ExState{Target: 9, Seen: true}},
		{"unrated counts as ok", ExState{Target: 9, Seen: true}, reps, "reps", res("", 9, 9, 9), ExState{Target: 10, Seen: true}},
		{"easy goes up two", ExState{Target: 9, Seen: true}, reps, "reps", res("easy", 9, 9, 9), ExState{Target: 11, Seen: true}},
		{"easy is capped at max", ExState{Target: 11, Seen: true}, reps, "reps", res("easy", 11, 11, 11), ExState{Target: 12, Seen: true}},
		{"max done masters it", ExState{Target: 12, Seen: true}, reps, "reps", res("ok", 12, 12, 12), ExState{Target: 12, Seen: true, Mastered: true}},
		{"max but hard holds", ExState{Target: 12, Seen: true}, reps, "reps", res("hard", 12, 12, 12), ExState{Target: 12, HardStreak: 1, Seen: true}},
		{"two hard step down", ExState{Target: 10, HardStreak: 1, Seen: true}, reps, "reps", res("hard", 10, 10, 10), ExState{Target: 9, Seen: true}},
		{"two hard at the floor stay", ExState{Target: 8, HardStreak: 1, Seen: true}, reps, "reps", res("hard", 8, 8, 8), ExState{Target: 8, Seen: true}},
		{"missed reps count as hard", ExState{Target: 10, Seen: true}, reps, "reps", res("ok", 10, 10, 7), ExState{Target: 10, HardStreak: 1, Seen: true}},
		{"a missed round counts as hard", ExState{Target: 10, Seen: true}, reps, "reps", res("ok", 10, 10), ExState{Target: 10, HardStreak: 1, Seen: true}},
		{"ok resets the hard streak", ExState{Target: 10, HardStreak: 1, Seen: true}, reps, "reps", res("ok", 10, 10, 10), ExState{Target: 11, Seen: true}},
		{"skipped changes nothing", ExState{Target: 10, HardStreak: 1, Seen: true}, reps, "reps", res("hard"), ExState{Target: 10, HardStreak: 1, Seen: true}},
		{"seconds step by 5", ExState{}, catalog.Link{Min: 20, Max: 25}, "secs", res("ok", 20, 20, 20), ExState{Target: 25, Seen: true}},
		{"own step", ExState{}, catalog.Link{Min: 10, Max: 20, Step: 3}, "reps", res("ok", 10, 10, 10), ExState{Target: 13, Seen: true}},
		{"a new range clamps first", ExState{Target: 20, Seen: true}, reps, "reps", res("hard", 12, 12, 12), ExState{Target: 12, HardStreak: 1, Seen: true}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := Apply(tc.st, tc.l, tc.unit, 3, tc.r); got != tc.want {
				t.Errorf("Apply = %+v, want %+v", got, tc.want)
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

func TestReplay(t *testing.T) {
	c := cat(t)
	squat := func(date, tpl string, n int) SessionResult {
		return strength(date, tpl, ex("squat", "goblet-squat", OK, n, n, n))
	}
	st := Replay(c, []SessionResult{squat("2026-12-28", "base-a", 8), squat("2027-01-01", "base-c", 9)})
	if got := st["goblet-squat"]; got != (ExState{Target: 10, Seen: true}) {
		t.Errorf("squat shared by two days = %+v, want target 10", got)
	}
	st = Replay(c, []SessionResult{
		{Date: "2026-12-28", TemplateID: "five", Kind: "practice", Exercises: []ExResult{ex("squat", "goblet-squat", Easy, 8)}},
		{Date: "2026-12-08", TemplateID: "foundation-a", Kind: "strength", Exercises: []ExResult{ex("squat", "goblet-squat", Easy, 8, 8, 8)}},
		complexDone("2026-12-29", 5, ""),
	})
	if len(st) != 0 {
		t.Errorf("practice, old plans or complexes changed the state: %+v", st)
	}
}
