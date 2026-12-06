package api

import (
	"net/http"
	"slices"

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
	if !validDays(st.StrengthDays) || !validDays(st.PracticeDays) {
		return "days must be distinct weekdays 0 (Mon) to 6 (Sun)"
	}
	for _, d := range st.PracticeDays {
		if slices.Contains(st.StrengthDays, d) {
			return "a day can't be both a strength day and a practice day"
		}
	}
	if st.BellKg < 4 || st.BellKg > 48 {
		return "bell weight must be between 4 and 48 kg"
	}
	return ""
}

// routesMore registers the settings, offer, body, progress and export routes.
func (s *Server) routesMore(m *http.ServeMux) {}
