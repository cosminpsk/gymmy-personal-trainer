package api

import (
	"net/http"
	"slices"

	"gymmy/internal/programme"
)

type weekStat struct {
	WeekStart string  `json:"week_start"`
	Sessions  int     `json:"sessions"`
	VolumeKg  float64 `json:"volume_kg"`
	Reps      int     `json:"reps"`
	WalkMins  int     `json:"walk_mins"`
}

type best struct {
	ExerciseID string `json:"exercise_id"`
	Unit       string `json:"unit"`
	PerSide    bool   `json:"per_side"`
	BestSet    int    `json:"best_set"`   // best single set (reps or secs)
	BestTotal  int    `json:"best_total"` // best session total of that exercise
	LastDate   string `json:"last_date"`
	Sessions   int    `json:"sessions"`
}

type progressResp struct {
	Status      programme.PhaseStatus `json:"status"`
	Weeks       []weekStat            `json:"weeks"`
	Bests       []best                `json:"bests"`
	MusclesWeek map[string]float64    `json:"muscles_week"`
	StreakWeeks int                   `json:"streak_weeks"`
	Totals      struct {
		Sessions int     `json:"sessions"` // walks not included
		WalkMins int     `json:"walk_mins"`
		VolumeKg float64 `json:"volume_kg"`
	} `json:"totals"`
}

func (s *Server) getProgress(w http.ResponseWriter, r *http.Request) {
	sn, err := s.load(r)
	if err != nil {
		s.internal(w, err)
		return
	}
	today := s.today()
	resp := progressResp{Weeks: []weekStat{}, Bests: []best{}, MusclesWeek: map[string]float64{}}
	if sn.phase.Phase != "" {
		resp.Status = s.status(sn)
	}
	resp.StreakWeeks = programme.StreakWeeks(today, sn.settings.Schedule(), sn.results)

	thisWeek := programme.WeekStart(today)
	weekIdx := map[string]int{}
	for i := 11; i >= 0; i-- {
		ws := programme.AddDays(thisWeek, -7*i)
		weekIdx[ws] = len(resp.Weeks)
		resp.Weeks = append(resp.Weeks, weekStat{WeekStart: ws})
	}
	bests := map[string]*best{}
	for _, x := range sn.sessions {
		ws := programme.WeekStart(x.Date)
		wi, inRange := weekIdx[ws]
		if x.Kind == "walk" {
			resp.Totals.WalkMins += minutes(x)
			if inRange {
				resp.Weeks[wi].WalkMins += minutes(x)
			}
			continue
		}
		resp.Totals.Sessions++
		if inRange {
			resp.Weeks[wi].Sessions++
		}
		for _, e := range x.Exercises {
			reps, kg := volume(e)
			resp.Totals.VolumeKg += kg
			if inRange {
				resp.Weeks[wi].VolumeKg += kg
				resp.Weeks[wi].Reps += reps
			}
			if len(e.Sets) == 0 {
				continue
			}
			b := bests[e.ExerciseID]
			if b == nil {
				b = &best{ExerciseID: e.ExerciseID, Unit: e.Unit, PerSide: e.PerSide}
				bests[e.ExerciseID] = b
			}
			total := 0
			for _, d := range e.Sets {
				b.BestSet = max(b.BestSet, d)
				total += d
			}
			b.BestTotal = max(b.BestTotal, total)
			b.LastDate = max(b.LastDate, x.Date)
			b.Sessions++
			if ws == thisWeek {
				ex, _ := s.cat.Exercise(e.ExerciseID)
				for _, d := range e.Sets {
					if d == 0 {
						continue
					}
					for _, m := range ex.Primary {
						resp.MusclesWeek[m]++
					}
					for _, m := range ex.Secondary {
						resp.MusclesWeek[m] += 0.5
					}
				}
			}
		}
	}
	for _, b := range bests {
		resp.Bests = append(resp.Bests, *b)
	}
	slices.SortFunc(resp.Bests, func(a, b best) int {
		if a.LastDate != b.LastDate {
			return -cmpStr(a.LastDate, b.LastDate)
		}
		return cmpStr(a.ExerciseID, b.ExerciseID)
	})
	writeJSON(w, 200, resp)
}

func cmpStr(a, b string) int {
	switch {
	case a < b:
		return -1
	case a > b:
		return 1
	}
	return 0
}
