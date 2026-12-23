package api

import (
	"context"
	"net/http"

	"gymmy/internal/programme"
	"gymmy/internal/store"
)

type setupReq struct {
	StrengthDays []int    `json:"strength_days"`
	Units        string   `json:"units"`
	Weight       *float64 `json:"weight"`
}

func (s *Server) postSetup(w http.ResponseWriter, r *http.Request) {
	var req setupReq
	if !readJSON(w, r, &req) {
		return
	}
	st, err := s.store.GetSettings(r.Context())
	if err != nil {
		s.internal(w, err)
		return
	}
	st.StrengthDays, st.Units, st.Onboarded = req.StrengthDays, req.Units, true
	if msg := validateSettings(st); msg != "" {
		writeErr(w, 400, msg)
		return
	}
	var bm *store.BodyMetric
	if req.Weight != nil {
		m, msg := s.bodyMetric(bodyReq{Weight: req.Weight, Unit: req.Units})
		if msg != "" {
			writeErr(w, 400, msg)
			return
		}
		bm = &m
	}
	ph, err := s.store.CurrentPhase(r.Context())
	if err != nil {
		s.internal(w, err)
		return
	}
	if err := s.store.PutSettings(r.Context(), st); err != nil {
		s.internal(w, err)
		return
	}
	if ph.Phase == "" {
		if err := s.store.AddPhaseEvent(r.Context(), s.today(), s.cat.Phases[0].ID, "start"); err != nil {
			s.internal(w, err)
			return
		}
	}
	if bm != nil {
		if _, _, err := s.store.AddBodyMetric(r.Context(), *bm); err != nil {
			s.internal(w, err)
			return
		}
	}
	writeJSON(w, 200, st)
}

func (s *Server) getSettings(w http.ResponseWriter, r *http.Request) {
	st, err := s.store.GetSettings(r.Context())
	if err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, 200, st)
}

type phaseView struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Blurb     string `json:"blurb"`
	StartedOn string `json:"started_on"`
}

type todayView struct {
	Kind string   `json:"kind"` // train | easy
	Done []string `json:"done"`
}

type todayResp struct {
	Date        string                  `json:"date"`
	Settings    store.Settings          `json:"settings"`
	Phase       phaseView               `json:"phase"`
	Status      programme.PhaseStatus   `json:"status"`
	Today       todayView               `json:"today"`
	Plan        programme.SessionPlan   `json:"plan"`
	Short       programme.SessionPlan   `json:"short"`     // the five-minute fallback
	Easy        programme.SessionPlan   `json:"easy"`      // for the days between workouts
	Complexes   []programme.SessionPlan `json:"complexes"` // offered every day
	Week        []programme.WeekDay     `json:"week"`
	Active      int                     `json:"active"` // days with any training this week
	Target      int                     `json:"target"`
	WalkMins    int                     `json:"walk_mins"` // walked this week
	StreakWeeks int                     `json:"streak_weeks"`
	Offer       *programme.Offer        `json:"offer"`
}

// snapshot is everything derived from settings, phase and history.
type snapshot struct {
	settings store.Settings
	phase    store.PhaseInfo
	sessions []store.Session
	results  []programme.SessionResult
	state    programme.State
}

func (s *Server) load(r *http.Request) (snapshot, error) { return s.loadCtx(r.Context()) }

func (s *Server) loadCtx(ctx context.Context) (snapshot, error) {
	var sn snapshot
	var err error
	if sn.settings, err = s.store.GetSettings(ctx); err != nil {
		return sn, err
	}
	if sn.phase, err = s.store.CurrentPhase(ctx); err != nil {
		return sn, err
	}
	if sn.sessions, err = s.store.AllSessions(ctx); err != nil {
		return sn, err
	}
	sn.results = store.Results(sn.sessions)
	sn.state = programme.Replay(s.cat, sn.results)
	return sn, nil
}

func (s *Server) status(sn snapshot) programme.PhaseStatus {
	return programme.Status(s.cat, sn.phase.Phase, sn.phase.Start, sn.results)
}

func (s *Server) nextWorkout(sn snapshot) programme.SessionPlan {
	return programme.NextWorkout(s.cat, sn.phase.Phase, sn.phase.Start, sn.results, sn.state, sn.settings.BellKg)
}

func (s *Server) getToday(w http.ResponseWriter, r *http.Request) {
	sn, err := s.load(r)
	if err != nil {
		s.internal(w, err)
		return
	}
	if !sn.settings.Onboarded || sn.phase.Phase == "" {
		writeErr(w, 409, "setup required")
		return
	}
	today := s.today()
	sch := sn.settings.Schedule()
	p, _ := s.cat.Phase(sn.phase.Phase)
	resp := todayResp{
		Date:        today,
		Settings:    sn.settings,
		Phase:       phaseView{ID: p.ID, Name: p.Name, Blurb: p.Blurb, StartedOn: sn.phase.Start},
		Status:      s.status(sn),
		Today:       todayView{Kind: "easy", Done: []string{}},
		Plan:        s.nextWorkout(sn),
		Short:       programme.Practice(s.cat, s.cat.Short, sn.settings.BellKg),
		Easy:        programme.Practice(s.cat, s.cat.Easy, sn.settings.BellKg),
		Complexes:   []programme.SessionPlan{},
		Week:        programme.Week(today, sch, sn.results),
		Active:      programme.ActiveDays(sn.results)[programme.WeekStart(today)],
		Target:      sch.Target(),
		StreakWeeks: programme.StreakWeeks(today, sch, sn.results),
		Offer:       programme.StepUpOffer(sch, today, sn.results, sn.settings.OfferDismissedWeek),
	}
	for _, id := range s.cat.Complexes {
		resp.Complexes = append(resp.Complexes, programme.Complex(s.cat, id, sn.results, sn.settings.BellKg))
	}
	if programme.TrainToday(today, sch, sn.results) {
		resp.Today.Kind = "train"
	}
	for _, x := range sn.sessions {
		if x.Date == today {
			resp.Today.Done = append(resp.Today.Done, x.Kind)
		}
		if x.Kind == "walk" && programme.WeekStart(x.Date) == programme.WeekStart(today) {
			resp.WalkMins += minutes(x)
		}
	}
	writeJSON(w, 200, resp)
}

func (s *Server) postPhase(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Action string `json:"action"`
	}
	if !readJSON(w, r, &req) {
		return
	}
	ph, err := s.store.CurrentPhase(r.Context())
	if err != nil {
		s.internal(w, err)
		return
	}
	if ph.Phase == "" {
		writeErr(w, 409, "setup required")
		return
	}
	target := ph.Phase
	switch req.Action {
	case "advance", "early":
		if target = s.cat.NextPhase(ph.Phase); target == "" {
			writeErr(w, 409, "already in the final phase")
			return
		}
	case "repeat":
	default:
		writeErr(w, 400, `action must be "advance", "early" or "repeat"`)
		return
	}
	if err := s.store.AddPhaseEvent(r.Context(), s.today(), target, req.Action); err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, 200, map[string]string{"phase": target})
}
