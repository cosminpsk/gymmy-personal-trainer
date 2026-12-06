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
	Sets, Target, HardStreak int
	Mastered, Seen           bool
}

// FinState is the progression state of one finisher.
type FinState struct{ Level, HardStreak int }

// ExResult is one logged exercise within a session.
type ExResult struct {
	SlotID, ExerciseID string
	TargetSets, Target int
	Done               []int // reps or seconds per set
	Rating             Rating
}

// SessionResult is a logged session, as the engine sees it.
type SessionResult struct {
	Date, TemplateID, Kind, Phase string
	Exercises                     []ExResult
	FinisherID                    string
	FinisherLevel                 int
	FinisherRoundsDone            int
	FinisherRoundsPlanned         int
	FinisherRating                Rating
}

// State is the derived progression state, keyed by exercise / finisher ID.
type State struct {
	Ex  map[string]ExState
	Fin map[string]FinState
}

func step(sc catalog.Scheme) int {
	if sc.Step > 0 {
		return sc.Step
	}
	if sc.Unit == "secs" {
		return 5
	}
	return 1
}

// clamp puts sets/target inside the scheme; unseen state starts at the minimum.
func clamp(st ExState, sc catalog.Scheme) ExState {
	if !st.Seen {
		st.Sets, st.Target = sc.MinSets, sc.Min
		return st
	}
	st.Sets = min(max(st.Sets, sc.MinSets), sc.MaxSets)
	st.Target = min(max(st.Target, sc.Min), sc.Max)
	return st
}

// Apply advances one exercise's state after a logged result.
func Apply(st ExState, sc catalog.Scheme, r ExResult) ExState {
	if len(r.Done) == 0 {
		return st // skipped
	}
	st = clamp(st, sc)
	st.Seen = true
	met := len(r.Done) >= st.Sets
	for _, d := range r.Done {
		if d < st.Target {
			met = false
		}
	}
	inc := step(sc)
	if met && r.Rating != Hard {
		st.HardStreak = 0
		if r.Rating == Easy {
			inc *= 2
		}
		switch {
		case st.Target < sc.Max:
			st.Target = min(st.Target+inc, sc.Max)
		case st.Sets < sc.MaxSets:
			st.Sets++
			st.Target = sc.Min
		default:
			st.Mastered = true
		}
		return st
	}
	st.HardStreak++
	if st.HardStreak >= 2 {
		if st.Target-inc >= sc.Min {
			st.Target -= inc
		} else if st.Sets > sc.MinSets {
			st.Sets--
		}
		st.HardStreak = 0
	}
	return st
}

// ApplyFinisher advances a finisher's level after a logged finisher.
func ApplyFinisher(st FinState, f catalog.Finisher, roundsDone, roundsPlanned int, rating Rating) FinState {
	if roundsDone >= roundsPlanned && rating != Hard {
		st.HardStreak = 0
		st.Level = min(st.Level+1, len(f.Levels)-1)
		return st
	}
	st.HardStreak++
	if st.HardStreak >= 2 {
		st.Level = max(st.Level-1, 0)
		st.HardStreak = 0
	}
	return st
}

// Replay folds strength sessions (chronological) into progression state.
// Results whose template or slot no longer exists are ignored.
func Replay(c *catalog.Catalog, sessions []SessionResult) State {
	st := State{Ex: map[string]ExState{}, Fin: map[string]FinState{}}
	for _, s := range sessions {
		if s.Kind != "strength" {
			continue
		}
		tpl, ok := c.Template(s.TemplateID)
		if !ok {
			continue
		}
		for _, r := range s.Exercises {
			if sl, ok := slotByID(tpl, r.SlotID); ok && len(r.Done) > 0 {
				st.Ex[r.ExerciseID] = Apply(st.Ex[r.ExerciseID], sl.Scheme, r)
			}
		}
		if s.FinisherID != "" && s.FinisherRoundsPlanned > 0 {
			if f, ok := c.Finisher(s.FinisherID); ok {
				st.Fin[f.ID] = ApplyFinisher(st.Fin[f.ID], f, s.FinisherRoundsDone, s.FinisherRoundsPlanned, s.FinisherRating)
			}
		}
	}
	return st
}

func slotByID(t catalog.Template, id string) (catalog.Slot, bool) {
	for _, s := range t.Slots {
		if s.ID == id {
			return s, true
		}
	}
	return catalog.Slot{}, false
}
