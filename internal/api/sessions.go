package api

import (
	"fmt"
	"net/http"
	"slices"
	"strconv"
	"time"

	"gymmy/internal/programme"
	"gymmy/internal/store"
)

type change struct {
	ExerciseID     string `json:"exercise_id"`
	Unit           string `json:"unit"`
	PerSide        bool   `json:"per_side"`
	FromTarget     int    `json:"from_target"`
	ToTarget       int    `json:"to_target"`
	Mastered       bool   `json:"mastered"`
	NextExerciseID string `json:"next_exercise_id"` // next on the ladder when mastered
}

type savedResp struct {
	ID               int64    `json:"id"`
	Changes          []change `json:"changes"`
	PhaseCompleteNow bool     `json:"phase_complete_now"`
}

func (s *Server) validateSession(in *store.Session) string {
	if in.ClientID == "" || len(in.ClientID) > 64 {
		return "client_id is required (max 64 chars)"
	}
	if !validDate(in.Date) {
		return "date must be YYYY-MM-DD"
	}
	if !slices.Contains([]string{"strength", "practice", "complex", "walk"}, in.Kind) {
		return `kind must be "strength", "practice", "complex" or "walk"`
	}
	tpl, ok := s.cat.Template(in.TemplateID)
	if !ok || tpl.Kind != in.Kind {
		return "unknown template_id"
	}
	// Only planned workouts carry a phase; the rest are extra.
	if _, ok := s.cat.Phase(in.Phase); !ok && (in.Kind == "strength" || in.Phase != "") {
		return "unknown phase"
	}
	started, err1 := time.Parse(time.RFC3339, in.StartedAt)
	finished, err2 := time.Parse(time.RFC3339, in.FinishedAt)
	if err1 != nil || err2 != nil {
		return "started_at and finished_at must be RFC 3339 timestamps"
	}
	if d := finished.Sub(started); in.Kind == "walk" && (d < time.Minute || d > 12*time.Hour) {
		return "a walk is between a minute and 12 hours"
	}
	if len(in.Notes) > 2000 {
		return "notes too long"
	}
	if len(in.Exercises) > 30 {
		return "too many exercises"
	}
	for _, e := range in.Exercises {
		if _, ok := s.cat.Exercise(e.ExerciseID); !ok {
			return "unknown exercise_id " + strconv.Quote(e.ExerciseID)
		}
		if e.Unit != "reps" && e.Unit != "secs" {
			return `unit must be "reps" or "secs"`
		}
		if !validRating(e.Rating) {
			return `rating must be "easy", "ok" or "hard"`
		}
		if len(e.Sets) > 20 || e.TargetSets < 0 || e.TargetSets > 20 || e.Target < 0 || e.Target > 600 || e.LoadKg < 0 || e.LoadKg > 100 {
			return "exercise values out of range"
		}
		for _, d := range e.Sets {
			if d < 0 || d > 500 {
				return "each set must be between 0 and 500"
			}
		}
	}
	return ""
}

func (s *Server) postSession(w http.ResponseWriter, r *http.Request) {
	var in store.Session
	if !readJSON(w, r, &in) {
		return
	}
	before, err := s.load(r)
	if err != nil {
		s.internal(w, err)
		return
	}
	if msg := s.validateSession(&in); msg != "" {
		writeErr(w, 400, msg)
		return
	}
	id, created, err := s.store.InsertSession(r.Context(), in)
	if err != nil {
		s.internal(w, err)
		return
	}
	resp := savedResp{ID: id, Changes: []change{}}
	if !created {
		writeJSON(w, 200, resp)
		return
	}
	after, err := s.load(r)
	if err != nil {
		s.internal(w, err)
		return
	}
	resp.Changes = s.changes(in, before.state, after.state)
	if before.phase.Phase != "" {
		resp.PhaseCompleteNow = !s.status(before).Complete && s.status(after).Complete
	}
	writeJSON(w, 201, resp)
}

// changes lists, per logged exercise, its target before and after the session.
func (s *Server) changes(in store.Session, before, after programme.State) []change {
	out := []change{}
	if in.Kind != "strength" {
		return out
	}
	tpl, _ := s.cat.Template(in.TemplateID)
	for _, e := range in.Exercises {
		if len(e.Sets) == 0 {
			continue
		}
		for _, sl := range tpl.Slots {
			l, ok := sl.Link(e.ExerciseID)
			if sl.ID != e.SlotID || !ok {
				continue
			}
			b, a := before[e.ExerciseID], after[e.ExerciseID]
			if !b.Seen {
				b.Target = l.Min
			}
			c := change{ExerciseID: e.ExerciseID, Unit: e.Unit, PerSide: e.PerSide, FromTarget: b.Target, ToTarget: a.Target, Mastered: a.Mastered && !b.Mastered}
			if i := slices.Index(sl.Chain, l); c.Mastered && i+1 < len(sl.Chain) {
				c.NextExerciseID = sl.Chain[i+1].ID
			}
			out = append(out, c)
		}
	}
	return out
}

type sessionSummary struct {
	ID         int64   `json:"id"`
	Date       string  `json:"date"`
	Kind       string  `json:"kind"`
	TemplateID string  `json:"template_id"`
	Name       string  `json:"name"`
	Exercises  int     `json:"exercises"`
	TotalReps  int     `json:"total_reps"`
	VolumeKg   float64 `json:"volume_kg"`
	Minutes    int     `json:"minutes"`
	FinishedAt string  `json:"finished_at"`
}

// minutes is how long a session took, start to finish.
func minutes(x store.Session) int {
	a, err1 := time.Parse(time.RFC3339, x.StartedAt)
	b, err2 := time.Parse(time.RFC3339, x.FinishedAt)
	if err1 != nil || err2 != nil {
		return 0
	}
	return int(b.Sub(a).Round(time.Minute).Minutes())
}

// volume returns total reps and kg moved for rep-based sets (per-side sets count both sides).
func volume(e store.SetsInput) (reps int, kg float64) {
	if e.Unit != "reps" {
		return 0, 0
	}
	mult := 1
	if e.PerSide {
		mult = 2
	}
	for _, d := range e.Sets {
		reps += d * mult
	}
	return reps, float64(reps) * e.LoadKg
}

func (s *Server) listSessions(w http.ResponseWriter, r *http.Request) {
	limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
	if limit <= 0 || limit > 100 {
		limit = 20
	}
	before := r.URL.Query().Get("before")
	if before != "" && !validDate(before) {
		writeErr(w, 400, "before must be YYYY-MM-DD")
		return
	}
	// before_id is the cursor for "load more": the id of the last session
	// already shown. Sessions on the same date as it are still returned.
	var beforeID int64
	if v := r.URL.Query().Get("before_id"); v != "" {
		n, err := strconv.ParseInt(v, 10, 64)
		if err != nil || n <= 0 {
			writeErr(w, 400, "before_id must be a session id")
			return
		}
		beforeID = n
	}
	all, err := s.store.AllSessions(r.Context())
	if err != nil {
		s.internal(w, err)
		return
	}
	slices.Reverse(all)
	if beforeID != 0 {
		i := slices.IndexFunc(all, func(x store.Session) bool { return x.ID == beforeID })
		if i < 0 {
			writeErr(w, 404, "session not found")
			return
		}
		all = all[i+1:]
	}
	out := []sessionSummary{}
	for _, x := range all {
		if before != "" && x.Date >= before {
			continue
		}
		if len(out) == limit {
			break
		}
		sum := sessionSummary{ID: x.ID, Date: x.Date, Kind: x.Kind, TemplateID: x.TemplateID, Name: s.cat.SessionName(x.TemplateID),
			Minutes: minutes(x), FinishedAt: x.FinishedAt}
		for _, e := range x.Exercises {
			if len(e.Sets) > 0 {
				sum.Exercises++
			}
			n, kg := volume(e)
			sum.TotalReps += n
			sum.VolumeKg += kg
		}
		out = append(out, sum)
	}
	writeJSON(w, 200, map[string]any{"sessions": out})
}

func (s *Server) getSession(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	x, err := s.store.GetSession(r.Context(), id)
	if notFound(err) {
		writeErr(w, 404, fmt.Sprintf("session %d not found", id))
		return
	}
	if err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, 200, struct {
		store.Session
		Name string `json:"name"`
	}{x, s.cat.SessionName(x.TemplateID)})
}

func (s *Server) deleteSession(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	if err := s.store.DeleteSession(r.Context(), id); notFound(err) {
		writeErr(w, 404, "session not found")
		return
	} else if err != nil {
		s.internal(w, err)
		return
	}
	w.WriteHeader(204)
}
