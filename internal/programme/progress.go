// Package programme holds the training logic: progression, planning, phase
// gates and the weekly schedule. Everything here is pure; progression state is
// derived by replaying logged sessions in order.
package programme

import "gymmy/internal/catalog"

// Rating is how an exercise felt: "easy", "ok", "hard" or "" (unrated).
type Rating string

const (
	Easy Rating = "easy"
	OK   Rating = "ok"
	Hard Rating = "hard"
)

// ExState is the progression state of one exercise.
type ExState struct {
	Target, HardStreak int
	Mastered, Seen     bool
}

// ExResult is one logged exercise within a session.
type ExResult struct {
	SlotID, ExerciseID string
	TargetSets, Target int
	Done               []int // reps or seconds per round
	Rating             Rating
}

// SessionResult is a logged session, as the engine sees it.
type SessionResult struct {
	Date, TemplateID, Kind, Phase string
	Exercises                     []ExResult
}

// State is the derived progression state, keyed by exercise ID.
type State map[string]ExState

// clamp puts the target inside the link's range; unseen state starts at the minimum.
func clamp(st ExState, l catalog.Link) ExState {
	if !st.Seen {
		st.Target = l.Min
		return st
	}
	st.Target = min(max(st.Target, l.Min), l.Max)
	return st
}

// Apply advances one exercise's state after a logged result: every round at
// target and not too hard adds a step (two if easy), and doing the top of the
// range masters it. Two hard or missed sessions in a row take a step off.
func Apply(st ExState, l catalog.Link, unit string, rounds int, r ExResult) ExState {
	if len(r.Done) == 0 {
		return st // skipped
	}
	st = clamp(st, l)
	st.Seen = true
	met := len(r.Done) >= rounds
	for _, d := range r.Done {
		if d < st.Target {
			met = false
		}
	}
	inc := l.Step
	if inc == 0 {
		inc = 1
		if unit == "secs" {
			inc = 5
		}
	}
	if met && r.Rating != Hard {
		st.HardStreak = 0
		if r.Rating == Easy {
			inc *= 2
		}
		if st.Target >= l.Max {
			st.Mastered = true
		} else {
			st.Target = min(st.Target+inc, l.Max)
		}
		return st
	}
	st.HardStreak++
	if st.HardStreak >= 2 {
		st.Target = max(st.Target-inc, l.Min)
		st.HardStreak = 0
	}
	return st
}

// Replay folds strength sessions (chronological) into progression state.
// Results whose template, slot or exercise is no longer planned are ignored.
func Replay(c *catalog.Catalog, sessions []SessionResult) State {
	st := State{}
	for _, s := range sessions {
		if s.Kind != "strength" {
			continue
		}
		tpl, ok := c.Template(s.TemplateID)
		if !ok {
			continue
		}
		for _, r := range s.Exercises {
			if len(r.Done) == 0 {
				continue
			}
			for _, sl := range tpl.Slots {
				if l, ok := sl.Link(r.ExerciseID); ok && sl.ID == r.SlotID {
					st[r.ExerciseID] = Apply(st[r.ExerciseID], l, sl.Unit, tpl.Rounds, r)
				}
			}
		}
	}
	return st
}
