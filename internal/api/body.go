package api

import (
	"math"
	"strings"
	"time"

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
