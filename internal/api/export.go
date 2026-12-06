package api

import (
	"encoding/csv"
	"net/http"
	"strconv"
	"strings"
)

func csvHeaders(w http.ResponseWriter, name string) *csv.Writer {
	w.Header().Set("Content-Type", "text/csv; charset=utf-8")
	w.Header().Set("Content-Disposition", `attachment; filename="`+name+`"`)
	w.Header().Set("Cache-Control", "no-store")
	return csv.NewWriter(w)
}

func f64(v *float64) string {
	if v == nil {
		return ""
	}
	return strconv.FormatFloat(*v, 'f', -1, 64)
}

// safe defuses spreadsheet formula injection in free text.
func safe(s string) string {
	if s != "" && strings.ContainsRune("=+-@", rune(s[0])) {
		return "'" + s
	}
	return s
}

func (s *Server) exportSets(w http.ResponseWriter, r *http.Request) {
	all, err := s.store.AllSessions(r.Context())
	if err != nil {
		s.internal(w, err)
		return
	}
	cw := csvHeaders(w, "gymmy-sets.csv")
	cw.Write([]string{"date", "template", "exercise", "set_no", "unit", "per_side", "done", "target", "load_kg", "rating", "notes"})
	for _, x := range all {
		for _, e := range x.Exercises {
			for i, d := range e.Sets {
				cw.Write([]string{x.Date, x.TemplateID, e.ExerciseID, strconv.Itoa(i + 1), e.Unit, strconv.FormatBool(e.PerSide),
					strconv.Itoa(d), strconv.Itoa(e.Target), strconv.FormatFloat(e.LoadKg, 'f', -1, 64), e.Rating, safe(x.Notes)})
			}
		}
	}
	cw.Flush()
}

func (s *Server) exportBody(w http.ResponseWriter, r *http.Request) {
	ms, err := s.store.ListBodyMetrics(r.Context(), "")
	if err != nil {
		s.internal(w, err)
		return
	}
	cw := csvHeaders(w, "gymmy-body.csv")
	cw.Write([]string{"measured_at", "weight_kg", "waist_cm", "fat_pct", "impedance", "source"})
	for _, m := range ms {
		cw.Write([]string{m.MeasuredAt, f64(m.WeightKg), f64(m.WaistCm), f64(m.FatPct), f64(m.Impedance), m.Source})
	}
	cw.Flush()
}
