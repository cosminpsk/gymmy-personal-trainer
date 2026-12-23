package api

import (
	"net/http"
	"slices"
	"time"

	"gymmy/internal/programme"
	"gymmy/internal/store"
)

func validDays(days []int) bool {
	seen := map[int]bool{}
	for _, d := range days {
		if d < 0 || d > 6 || seen[d] {
			return false
		}
		seen[d] = true
	}
	return true
}

// validateSettings returns a user-facing message, or "" when valid.
func validateSettings(st store.Settings) string {
	if st.Units != "kg" && st.Units != "lb" {
		return `units must be "kg" or "lb"`
	}
	if !validDays(st.StrengthDays) {
		return "days must be distinct weekdays 0 (Mon) to 6 (Sun)"
	}
	if t, err := time.Parse("15:04", st.RemindAt); st.RemindAt != "" && (err != nil || t.Format("15:04") != st.RemindAt) {
		return "remind_at must be a time like 07:30"
	}
	if st.BellKg < 4 || st.BellKg > 48 {
		return "bell weight must be between 4 and 48 kg"
	}
	return ""
}

// routesMore registers the settings, offer, body, progress, export and push routes.
func (s *Server) routesMore(m *http.ServeMux) {
	m.HandleFunc("PUT /api/settings", s.putSettings)
	m.HandleFunc("POST /api/offer/{action}", s.postOffer)
	m.HandleFunc("GET /api/body-metrics", s.listBody)
	m.HandleFunc("POST /api/body-metrics", s.postBody)
	m.HandleFunc("DELETE /api/body-metrics/{id}", s.deleteBody)
	m.HandleFunc("GET /api/progress", s.getProgress)
	m.HandleFunc("GET /api/export/sets.csv", s.exportSets)
	m.HandleFunc("GET /api/export/body.csv", s.exportBody)
	m.HandleFunc("GET /api/push/key", s.getPushKey)
	m.HandleFunc("POST /api/push/subscribe", s.postPushSub)
	m.HandleFunc("POST /api/push/test", s.postPushTest)
}

type settingsPatch struct {
	Units        *string  `json:"units"`
	BellKg       *float64 `json:"bell_kg"`
	StrengthDays *[]int   `json:"strength_days"`
	Sound        *bool    `json:"sound"`
	Voice        *bool    `json:"voice"`
	RemindAt     *string  `json:"remind_at"`
}

func (s *Server) putSettings(w http.ResponseWriter, r *http.Request) {
	var p settingsPatch
	if !readJSON(w, r, &p) {
		return
	}
	st, err := s.store.GetSettings(r.Context())
	if err != nil {
		s.internal(w, err)
		return
	}
	if p.Units != nil {
		st.Units = *p.Units
	}
	if p.BellKg != nil {
		st.BellKg = *p.BellKg
	}
	if p.StrengthDays != nil {
		st.StrengthDays = *p.StrengthDays
	}
	if p.Sound != nil {
		st.Sound = *p.Sound
	}
	if p.Voice != nil {
		st.Voice = *p.Voice
	}
	if p.RemindAt != nil {
		st.RemindAt = *p.RemindAt
	}
	if msg := validateSettings(st); msg != "" {
		writeErr(w, 400, msg)
		return
	}
	slices.Sort(st.StrengthDays)
	if err := s.store.PutSettings(r.Context(), st); err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, 200, st)
}

// postOffer accepts or dismisses the step-up offer; either hides it for the rest of the week.
func (s *Server) postOffer(w http.ResponseWriter, r *http.Request) {
	action := r.PathValue("action")
	if action != "accept" && action != "dismiss" {
		writeErr(w, 404, "not found")
		return
	}
	sn, err := s.load(r)
	if err != nil {
		s.internal(w, err)
		return
	}
	today := s.today()
	st := sn.settings
	offer := programme.StepUpOffer(st.Schedule(), today, sn.results, st.OfferDismissedWeek)
	if offer == nil {
		writeErr(w, 409, "no offer right now")
		return
	}
	if action == "accept" {
		st.StrengthDays = append(st.StrengthDays, offer.Weekday)
		slices.Sort(st.StrengthDays)
	}
	st.OfferDismissedWeek = programme.WeekStart(today)
	if err := s.store.PutSettings(r.Context(), st); err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, 200, st)
}
