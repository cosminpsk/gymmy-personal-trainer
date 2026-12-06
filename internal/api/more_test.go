package api_test

import (
	"math"
	"strings"
	"testing"
)

func setOf(id, unit string, perSide bool, load float64, done ...int) M {
	return M{"slot_id": "hinge", "exercise_id": id, "unit": unit, "per_side": perSide, "target_sets": len(done), "target": done[0],
		"load_kg": load, "sets": done, "rating": "ok"}
}

func postSimple(hs *harness, client, date string, exs ...M) {
	hs.t.Helper()
	hs.must(201, "POST", "/api/sessions", M{"client_id": client, "date": date, "kind": "strength", "template_id": "foundation-a",
		"phase": "foundation", "started_at": date + "T10:00:00-05:00", "finished_at": date + "T10:30:00-05:00", "exercises": exs})
}

func TestSettingsPartialMerge(t *testing.T) {
	hs := newHarness(t, "2026-12-07 10:00")
	hs.setup()
	s := hs.must(200, "PUT", "/api/settings", M{"units": "lb"})
	if s["units"] != "lb" || len(s["strength_days"].([]any)) != 3 || s["onboarded"] != true {
		t.Errorf("after units = %v", s)
	}
	s = hs.must(200, "PUT", "/api/settings", M{"practice_days": []int{1}, "sound": false, "bell_kg": 16})
	if s["units"] != "lb" || len(s["practice_days"].([]any)) != 1 || s["sound"] != false || num(s["bell_kg"]) != 16 {
		t.Errorf("after days = %v", s)
	}
	if got := hs.must(200, "GET", "/api/settings", nil); got["units"] != "lb" {
		t.Errorf("not persisted: %v", got)
	}
}

func TestSettingsRejectsOverlapAndBadDays(t *testing.T) {
	hs := newHarness(t, "2026-12-07 10:00")
	hs.setup()
	for name, body := range map[string]M{
		"overlap":    {"practice_days": []int{0}},
		"bad day":    {"strength_days": []int{7}},
		"duplicate":  {"strength_days": []int{1, 1}},
		"bad units":  {"units": "stone"},
		"heavy bell": {"bell_kg": 100},
		"unknown":    {"colour": "red"},
	} {
		if code, _ := hs.do("PUT", "/api/settings", body); code != 400 {
			t.Errorf("%s = %d, want 400", name, code)
		}
	}
}

func TestOfferAcceptAddsPracticeDay(t *testing.T) {
	hs := newHarness(t, "2026-12-07 10:00")
	hs.setup()
	hs.setNow("2026-12-10 10:00")
	hs.must(200, "POST", "/api/phase", M{"action": "advance"})
	offer := hs.must(200, "GET", "/api/today", nil)["offer"].(M)
	if offer["adds"] != "practice" || num(offer["weekday"]) != 1 || num(offer["to"]) != 4 {
		t.Fatalf("offer = %v", offer)
	}
	s := hs.must(200, "POST", "/api/offer/accept", nil)
	if pd := s["practice_days"].([]any); len(pd) != 1 || num(pd[0]) != 1 {
		t.Errorf("practice days = %v", pd)
	}
	today := hs.must(200, "GET", "/api/today", nil)
	if today["offer"] != nil || num(today["target"]) != 4 {
		t.Errorf("after accept offer=%v target=%v", today["offer"], today["target"])
	}
	if code, _ := hs.do("POST", "/api/offer/accept", nil); code != 409 {
		t.Errorf("accept without offer = %d, want 409", code)
	}
}

func TestOfferDismissHidesForWeek(t *testing.T) {
	hs := newHarness(t, "2026-12-07 10:00")
	hs.setup()
	hs.setNow("2026-12-10 10:00")
	hs.must(200, "POST", "/api/phase", M{"action": "advance"})
	hs.must(200, "POST", "/api/offer/dismiss", nil)
	if o := hs.must(200, "GET", "/api/today", nil)["offer"]; o != nil {
		t.Errorf("offer after dismiss = %v", o)
	}
	hs.setNow("2026-12-14 10:00") // next week, still within 7 days of the phase change
	if o := hs.must(200, "GET", "/api/today", nil)["offer"]; o == nil {
		t.Error("offer did not come back next week")
	}
}

func TestSetupStoresStartingWeight(t *testing.T) {
	hs := newHarness(t, "2026-12-07 10:00")
	hs.must(200, "POST", "/api/setup", M{"strength_days": []int{0, 3}, "units": "lb", "weight": 176.4})
	ms := hs.must(200, "GET", "/api/body-metrics", nil)["metrics"].([]any)
	if len(ms) != 1 || math.Abs(ms[0].(M)["weight_kg"].(float64)-80.01) > 0.05 {
		t.Errorf("metrics = %v", ms)
	}
}

func TestBodyMetricValidation(t *testing.T) {
	hs := newHarness(t, "2026-12-07 10:00")
	for name, body := range map[string]M{
		"zero kg":    {"weight": 0, "unit": "kg"},
		"700 kg":     {"weight": 700, "unit": "kg"},
		"no unit":    {"weight": 80},
		"nothing":    {"unit": "kg"},
		"bad time":   {"weight": 80, "unit": "kg", "measured_at": "today"},
		"bad waist":  {"waist": 5, "unit": "kg"},
		"bad source": {"weight": 80, "unit": "kg", "source": "phone"},
	} {
		if code, out := hs.do("POST", "/api/body-metrics", body); code != 400 || out["error"] == nil {
			t.Errorf("%s = %d %v, want 400", name, code, out)
		}
	}
	m := hs.must(201, "POST", "/api/body-metrics", M{"weight": 176.4, "unit": "lb", "waist": 34, "measured_at": "2026-12-07T07:00:00-05:00"})
	if w := m["weight_kg"].(float64); math.Abs(w-80.0) > 0.05 {
		t.Errorf("176.4 lb stored as %v kg", w)
	}
	if c := m["waist_cm"].(float64); math.Abs(c-86.4) > 0.05 {
		t.Errorf("34 in stored as %v cm", c)
	}
	hs.must(204, "DELETE", "/api/body-metrics/"+str(m["id"]), nil)
	hs.must(404, "DELETE", "/api/body-metrics/"+str(m["id"]), nil)
}

func TestBodyMetricExternalIDDedupe(t *testing.T) {
	hs := newHarness(t, "2026-12-07 10:00")
	body := M{"weight": 81.2, "unit": "kg", "source": "scale", "external_id": "mi-2026-12-07T07:01", "impedance": 480}
	a := hs.must(201, "POST", "/api/body-metrics", body)
	b := hs.must(200, "POST", "/api/body-metrics", body)
	if a["id"] != b["id"] {
		t.Errorf("ids %v vs %v", a["id"], b["id"])
	}
	if ms := hs.must(200, "GET", "/api/body-metrics", nil)["metrics"].([]any); len(ms) != 1 || ms[0].(M)["source"] != "scale" {
		t.Errorf("metrics = %v", ms)
	}
}

func TestAvg7(t *testing.T) {
	hs := newHarness(t, "2026-12-10 10:00")
	for _, x := range []struct {
		at string
		kg float64
	}{
		{"2026-12-01T07:00:00-05:00", 80},
		{"2026-12-03T07:00:00-05:00", 83},
		{"2026-12-03T21:00:00-05:00", 82}, // later the same day wins
		{"2026-12-10T07:00:00-05:00", 81},
	} {
		hs.must(201, "POST", "/api/body-metrics", M{"weight": x.kg, "unit": "kg", "measured_at": x.at})
	}
	out := hs.must(200, "GET", "/api/body-metrics?days=30", nil)
	avg := out["avg7"].([]any)
	want := map[string]float64{"2026-12-01": 80, "2026-12-03": 81, "2026-12-10": 81}
	if len(avg) != 3 {
		t.Fatalf("avg7 = %v", avg)
	}
	for _, a := range avg {
		if w := want[a.(M)["date"].(string)]; math.Abs(a.(M)["weight_kg"].(float64)-w) > 0.01 {
			t.Errorf("avg7 %v, want %v", a, w)
		}
	}
	if ms := hs.must(200, "GET", "/api/body-metrics?days=5", nil)["metrics"].([]any); len(ms) != 1 {
		t.Errorf("days=5 returned %d metrics", len(ms))
	}
}

func TestProgressVolumeAndBests(t *testing.T) {
	hs := newHarness(t, "2026-12-09 10:00")
	hs.setup()
	postSimple(hs, "a", "2026-12-07",
		setOf("kb-deadlift", "reps", false, 12, 10, 10, 10),
		setOf("supported-row", "reps", true, 12, 8, 8, 8),
		setOf("suitcase-carry", "secs", true, 12, 30, 30))
	postSimple(hs, "b", "2026-11-30", setOf("kb-deadlift", "reps", false, 12, 12, 9, 9))
	p := hs.must(200, "GET", "/api/progress", nil)
	weeks := p["weeks"].([]any)
	if len(weeks) != 12 {
		t.Fatalf("weeks = %d", len(weeks))
	}
	last, prev := weeks[11].(M), weeks[10].(M)
	if last["week_start"] != "2026-12-07" || num(last["sessions"]) != 1 || last["volume_kg"].(float64) != 936 || num(last["reps"]) != 78 {
		t.Errorf("this week = %v", last)
	}
	if prev["week_start"] != "2026-11-30" || prev["volume_kg"].(float64) != 360 {
		t.Errorf("last week = %v", prev)
	}
	bests := map[string]M{}
	for _, b := range p["bests"].([]any) {
		bests[b.(M)["exercise_id"].(string)] = b.(M)
	}
	if d := bests["kb-deadlift"]; num(d["best_set"]) != 12 || num(d["best_total"]) != 30 || d["last_date"] != "2026-12-07" || d["unit"] != "reps" {
		t.Errorf("deadlift best = %v", d)
	}
	if c := bests["suitcase-carry"]; num(c["best_set"]) != 30 || c["unit"] != "secs" {
		t.Errorf("carry best = %v", c)
	}
	tot := p["totals"].(M)
	if num(tot["sessions"]) != 2 || tot["volume_kg"].(float64) != 1296 {
		t.Errorf("totals = %v", tot)
	}
	if p["gate"].(M)["phase"] != "foundation" {
		t.Errorf("gate = %v", p["gate"])
	}
}

func TestMusclesWeek(t *testing.T) {
	hs := newHarness(t, "2026-12-09 10:00")
	hs.setup()
	postSimple(hs, "a", "2026-12-07", setOf("kb-deadlift", "reps", false, 12, 10, 10, 10))
	postSimple(hs, "b", "2026-12-06", setOf("goblet-squat", "reps", false, 12, 10, 10, 10)) // last week
	mw := hs.must(200, "GET", "/api/progress", nil)["muscles_week"].(M)
	if mw["glutes"].(float64) != 3 || mw["lower_back"].(float64) != 1.5 || mw["quads"].(float64) != 1.5 {
		t.Errorf("muscles_week = %v", mw)
	}
}

func TestExportCSV(t *testing.T) {
	hs := newHarness(t, "2026-12-09 10:00")
	hs.setup()
	postSimple(hs, "a", "2026-12-07", setOf("kb-deadlift", "reps", false, 12, 10, 10, 9))
	code, raw := hs.raw("GET", "/api/export/sets.csv", nil)
	lines := strings.Split(strings.TrimSpace(string(raw)), "\n")
	if code != 200 || len(lines) != 4 || !strings.HasPrefix(lines[0], "date,template,exercise,set_no") || !strings.Contains(lines[3], "kb-deadlift,3,reps,false,9,10,12,ok") {
		t.Errorf("sets.csv = %d %q", code, raw)
	}
	hs.must(201, "POST", "/api/body-metrics", M{"weight": 80, "unit": "kg"})
	code, raw = hs.raw("GET", "/api/export/body.csv", nil)
	lines = strings.Split(strings.TrimSpace(string(raw)), "\n")
	if code != 200 || len(lines) != 2 || !strings.HasPrefix(lines[0], "measured_at,weight_kg,waist_cm") {
		t.Errorf("body.csv = %d %q", code, raw)
	}
}

func TestListSessionsCursorKeepsSameDaySessions(t *testing.T) {
	hs := newHarness(t, "2026-12-09 10:00")
	hs.setup()
	postSimple(hs, "a", "2026-12-07", setOf("kb-deadlift", "reps", false, 12, 8))
	postSimple(hs, "b", "2026-12-08", setOf("kb-deadlift", "reps", false, 12, 8))
	postSimple(hs, "c", "2026-12-08", setOf("kb-deadlift", "reps", false, 12, 8))
	page1 := hs.must(200, "GET", "/api/sessions?limit=2", nil)["sessions"].([]any)
	if len(page1) != 2 {
		t.Fatalf("page1 = %v", page1)
	}
	last := page1[1].(M)
	page2 := hs.must(200, "GET", "/api/sessions?limit=2&before_id="+str(last["id"]), nil)["sessions"].([]any)
	if len(page2) != 1 || page2[0].(M)["date"] != "2026-12-07" {
		t.Errorf("page2 = %v", page2)
	}
	if code, _ := hs.do("GET", "/api/sessions?before_id=x", nil); code != 400 {
		t.Errorf("bad before_id = %d", code)
	}
}
