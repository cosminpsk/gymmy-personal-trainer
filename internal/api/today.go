package api

import (
	"net/http"
	"slices"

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
	Week      int    `json:"week"`
	StartedOn string `json:"started_on"`
}

type todayView struct {
	Kind string   `json:"kind"` // strength | rest
	Done []string `json:"done"`
}

type todayResp struct {
	Date          string                  `json:"date"`
	Settings      store.Settings          `json:"settings"`
	Phase         phaseView               `json:"phase"`
	Gate          programme.GateStatus    `json:"gate"`
	PhaseComplete bool                    `json:"phase_complete"`
	Today         todayView               `json:"today"`
	Plan          programme.SessionPlan   `json:"plan"`
	Practice      programme.SessionPlan   `json:"practice"`
	Complexes     []programme.SessionPlan `json:"complexes"` // offered every day
	Week          []programme.WeekDay     `json:"week"`
	Target        int                     `json:"target"`
	StreakWeeks   int                     `json:"streak_weeks"`
	Offer         *programme.Offer        `json:"offer"`
	SwingUnlocked bool                    `json:"swing_unlocked"`
}

// snapshot is everything derived from settings, phase and history.
type snapshot struct {
	settings store.Settings
	phase    store.PhaseInfo
	sessions []store.Session
	results  []programme.SessionResult
	state    programme.State
}

func (s *Server) load(r *http.Request) (snapshot, error) {
	var sn snapshot
	var err error
	if sn.settings, err = s.store.GetSettings(r.Context()); err != nil {
		return sn, err
	}
	if sn.phase, err = s.store.CurrentPhase(r.Context()); err != nil {
		return sn, err
	}
	if sn.sessions, err = s.store.AllSessions(r.Context()); err != nil {
		return sn, err
	}
	sn.results = store.Results(sn.sessions)
	sn.state = programme.Replay(s.cat, sn.results)
	return sn, nil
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
	gate := programme.Gate(s.cat, sn.phase.Phase, sn.phase.Start, today, sn.results)
	resp := todayResp{
		Date:          today,
		Settings:      sn.settings,
		Phase:         phaseView{ID: p.ID, Name: p.Name, Week: programme.DaysBetween(sn.phase.Start, today)/7 + 1, StartedOn: sn.phase.Start},
		Gate:          gate,
		PhaseComplete: gate.Met,
		Today:         todayView{Kind: "rest", Done: []string{}},
		Plan:          programme.NextStrength(s.cat, sn.phase.Phase, sn.phase.Start, sn.results, sn.state, sn.settings.BellKg),
		Practice:      programme.NextPractice(s.cat, sn.results, sn.state, sn.settings.BellKg),
		Week:          programme.Week(today, sch, sn.results),
		Target:        sch.Target(),
		StreakWeeks:   programme.StreakWeeks(today, sch, sn.results),
		Offer:         programme.StepUpOffer(sn.phase.Phase, sch, sn.phase.LastChange, today, sn.results, sn.settings.OfferDismissedWeek),
		SwingUnlocked: programme.SwingUnlocked(s.cat, sn.results),
		Complexes:     []programme.SessionPlan{},
	}
	for _, id := range s.cat.Complexes {
		resp.Complexes = append(resp.Complexes, programme.Complex(s.cat, id, sn.results, sn.settings.BellKg))
	}
	if slices.Contains(sch.StrengthDays, programme.Weekday(today)) {
		resp.Today.Kind = "strength"
	}
	for _, x := range sn.results {
		if x.Date == today {
			resp.Today.Done = append(resp.Today.Done, x.Kind)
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
