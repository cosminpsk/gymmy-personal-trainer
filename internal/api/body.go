package api

import (
	"math"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"time"

	"gymmy/internal/programme"
	"gymmy/internal/store"
)

const lbPerKg = 2.20462262185

type bodyReq struct {
	MeasuredAt string   `json:"measured_at"`
	Weight     *float64 `json:"weight"`
	Waist      *float64 `json:"waist"`
	Unit       string   `json:"unit"` // kg (waist in cm) | lb (waist in inches)
	Source     string   `json:"source"`
	ExternalID string   `json:"external_id"`
	FatPct     *float64 `json:"fat_pct"`
	Impedance  *float64 `json:"impedance"`
}

func round(v float64, places int) float64 {
	p := math.Pow(10, float64(places))
	return math.Round(v*p) / p
}

// bodyMetric converts a request to metric units and validates it; the
// message is "" when valid.
func (s *Server) bodyMetric(req bodyReq) (store.BodyMetric, string) {
	m := store.BodyMetric{Source: "manual", MeasuredAt: req.MeasuredAt}
	if req.Source != "" {
		m.Source = req.Source
	}
	if m.Source != "manual" && m.Source != "scale" {
		return m, `source must be "manual" or "scale"`
	}
	if req.Unit != "kg" && req.Unit != "lb" {
		return m, `unit must be "kg" or "lb"`
	}
	if m.MeasuredAt == "" {
		m.MeasuredAt = s.now().Format(time.RFC3339)
	} else if _, err := time.Parse(time.RFC3339, m.MeasuredAt); err != nil {
		return m, "measured_at must be an RFC 3339 timestamp"
	}
	if req.Weight == nil && req.Waist == nil {
		return m, "weight or waist is required"
	}
	if req.Weight != nil {
		kg := *req.Weight
		if req.Unit == "lb" {
			kg /= lbPerKg
		}
		kg = round(kg, 2)
		if kg < 20 || kg > 300 {
			return m, "weight must be between 20 and 300 kg (44–660 lb)"
		}
		m.WeightKg = &kg
	}
	if req.Waist != nil {
		cm := *req.Waist
		if req.Unit == "lb" {
			cm *= 2.54
		}
		cm = round(cm, 1)
		if cm < 40 || cm > 200 {
			return m, "waist must be between 40 and 200 cm (16–79 in)"
		}
		m.WaistCm = &cm
	}
	if req.FatPct != nil && (*req.FatPct < 2 || *req.FatPct > 70) {
		return m, "fat_pct must be between 2 and 70"
	}
	m.FatPct, m.Impedance = req.FatPct, req.Impedance
	if id := strings.TrimSpace(req.ExternalID); id != "" {
		if len(id) > 128 {
			return m, "external_id too long"
		}
		m.ExternalID = &id
	}
	return m, ""
}

type avgPoint struct {
	Date     string  `json:"date"`
	WeightKg float64 `json:"weight_kg"`
}

// avg7 takes each day's last weight and returns, for every day with a
// weight, the mean of the daily weights in that day and the 6 before it.
func avg7(ms []store.BodyMetric) []avgPoint {
	daily := map[string]float64{}
	var days []string
	for _, m := range ms { // oldest first, so later readings overwrite
		if m.WeightKg == nil {
			continue
		}
		t, err := time.Parse(time.RFC3339, m.MeasuredAt)
		if err != nil {
			continue
		}
		d := t.In(time.Local).Format(time.DateOnly)
		if _, ok := daily[d]; !ok {
			days = append(days, d)
		}
		daily[d] = *m.WeightKg
	}
	slices.Sort(days)
	out := []avgPoint{}
	for _, d := range days {
		sum, n := 0.0, 0
		for _, e := range days {
			if e <= d && programme.DaysBetween(e, d) < 7 {
				sum += daily[e]
				n++
			}
		}
		out = append(out, avgPoint{Date: d, WeightKg: round(sum/float64(n), 2)})
	}
	return out
}

func (s *Server) listBody(w http.ResponseWriter, r *http.Request) {
	days, _ := strconv.Atoi(r.URL.Query().Get("days"))
	if days <= 0 || days > 3650 {
		days = 180
	}
	since := s.now().AddDate(0, 0, -days).Format(time.RFC3339)
	// measured_at strings carry offsets, so compare on parsed time, not text.
	all, err := s.store.ListBodyMetrics(r.Context(), "")
	if err != nil {
		s.internal(w, err)
		return
	}
	cut, _ := time.Parse(time.RFC3339, since)
	ms := []store.BodyMetric{}
	for _, m := range all {
		if t, err := time.Parse(time.RFC3339, m.MeasuredAt); err == nil && !t.Before(cut) {
			ms = append(ms, m)
		}
	}
	slices.SortStableFunc(ms, func(a, b store.BodyMetric) int { return cmpTime(a.MeasuredAt, b.MeasuredAt) })
	writeJSON(w, 200, map[string]any{"metrics": ms, "avg7": avg7(ms)})
}

func cmpTime(a, b string) int {
	ta, _ := time.Parse(time.RFC3339, a)
	tb, _ := time.Parse(time.RFC3339, b)
	return ta.Compare(tb)
}

func (s *Server) postBody(w http.ResponseWriter, r *http.Request) {
	var req bodyReq
	if !readJSON(w, r, &req) {
		return
	}
	m, msg := s.bodyMetric(req)
	if msg != "" {
		writeErr(w, 400, msg)
		return
	}
	id, created, err := s.store.AddBodyMetric(r.Context(), m)
	if err != nil {
		s.internal(w, err)
		return
	}
	saved, err := s.store.GetBodyMetric(r.Context(), id)
	if err != nil {
		s.internal(w, err)
		return
	}
	code := 201
	if !created {
		code = 200
	}
	writeJSON(w, code, saved)
}

func (s *Server) deleteBody(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	if err := s.store.DeleteBodyMetric(r.Context(), id); notFound(err) {
		writeErr(w, 404, "body metric not found")
		return
	} else if err != nil {
		s.internal(w, err)
		return
	}
	w.WriteHeader(204)
}
