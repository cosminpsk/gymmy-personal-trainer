package api_test

import (
	"testing"
)

func TestTodayRequiresSetup(t *testing.T) {
	hs := newHarness(t, "2026-12-07 10:00")
	code, out := hs.do("GET", "/api/today", nil)
	if code != 409 || out["error"] != "setup required" {
		t.Fatalf("GET /api/today = %d %v", code, out)
	}
}

func TestSetupThenToday(t *testing.T) {
	hs := newHarness(t, "2026-12-07 10:00") // Monday
	hs.setup()
	today := hs.must(200, "GET", "/api/today", nil)
	if today["date"] != "2026-12-07" {
		t.Errorf("date = %v", today["date"])
	}
	ph := today["phase"].(M)
	if ph["id"] != "foundation" || ph["started_on"] != "2026-12-07" || num(ph["week"]) != 1 {
		t.Errorf("phase = %v", ph)
	}
	plan := today["plan"].(M)
	if plan["template_id"] != "foundation-a" || planExercise(plan, "swing") != nil {
		t.Errorf("plan = %v", plan["template_id"])
	}
	if today["today"].(M)["kind"] != "strength" || today["swing_unlocked"] != false {
		t.Errorf("today = %v swing=%v", today["today"], today["swing_unlocked"])
	}
	week := today["week"].([]any)
	if week[0].(M)["planned"] != "strength" || week[1].(M)["planned"] != "" || num(today["target"]) != 3 {
		t.Errorf("week = %v target=%v", week, today["target"])
	}
	if today["practice"].(M)["template_id"] != "practice-mobility" || today["offer"] != nil || today["phase_complete"] != false {
		t.Errorf("practice/offer/phase_complete = %v %v %v", today["practice"].(M)["template_id"], today["offer"], today["phase_complete"])
	}
	// Tuesday is a rest day
	hs.setNow("2026-12-08 09:00")
	if k := hs.must(200, "GET", "/api/today", nil)["today"].(M)["kind"]; k != "rest" {
		t.Errorf("tuesday kind = %v", k)
	}
}

func TestPostSessionIdempotent(t *testing.T) {
	hs := newHarness(t, "2026-12-07 10:00")
	hs.setup()
	plan := hs.must(200, "GET", "/api/today", nil)["plan"].(M)
	body := sessionFromPlan("c-1", "2026-12-07", plan, -1, "ok")
	first := hs.must(201, "POST", "/api/sessions", body)
	second := hs.must(200, "POST", "/api/sessions", body)
	if first["id"] != second["id"] {
		t.Errorf("ids differ: %v vs %v", first["id"], second["id"])
	}
	if len(first["changes"].([]any)) == 0 || len(second["changes"].([]any)) != 0 {
		t.Errorf("changes first=%v second=%v", first["changes"], second["changes"])
	}
	list := hs.must(200, "GET", "/api/sessions", nil)
	if n := len(list["sessions"].([]any)); n != 1 {
		t.Errorf("sessions listed = %d", n)
	}
}

func TestPostSessionAdvancesPlan(t *testing.T) {
	hs := newHarness(t, "2026-12-07 10:00")
	hs.setup()
	plan := hs.must(200, "GET", "/api/today", nil)["plan"].(M)
	saved := hs.must(201, "POST", "/api/sessions", sessionFromPlan("c-1", "2026-12-07", plan, -1, "ok"))
	var dl M
	for _, c := range saved["changes"].([]any) {
		if c.(M)["exercise_id"] == "kb-deadlift" {
			dl = c.(M)
		}
	}
	if dl == nil || num(dl["from_target"]) != 8 || num(dl["to_target"]) != 9 || num(dl["to_sets"]) != 3 {
		t.Errorf("deadlift change = %v", dl)
	}
	today := hs.must(200, "GET", "/api/today", nil)
	next := today["plan"].(M)
	if next["template_id"] != "foundation-b" {
		t.Fatalf("next = %v", next["template_id"])
	}
	if e := planExercise(next, "hinge"); num(e["target"]) != 9 {
		t.Errorf("next deadlift target = %v", e["target"])
	}
	if d := today["today"].(M)["done"].([]any); len(d) != 1 || d[0] != "strength" {
		t.Errorf("today.done = %v", d)
	}
	full := hs.must(200, "GET", "/api/sessions/"+str(saved["id"]), nil)
	if full["template_id"] != "foundation-a" || len(full["exercises"].([]any)) != len(plan["exercises"].([]any)) || full["finisher"] == nil {
		t.Errorf("full session = %v", full)
	}
}

func TestSwingUnlockFlag(t *testing.T) {
	hs := newHarness(t, "2026-12-07 10:00")
	hs.setup()
	for i, date := range []string{"2026-12-07", "2026-12-09"} {
		hs.setNow(date + " 10:00")
		plan := hs.must(200, "GET", "/api/today", nil)["plan"].(M)
		out := hs.must(201, "POST", "/api/sessions", sessionFromPlan("c-"+date, date, plan, 10, "ok"))
		if got, want := out["swing_unlocked_now"], i == 1; got != want {
			t.Errorf("session %d swing_unlocked_now = %v, want %v", i, got, want)
		}
	}
	today := hs.must(200, "GET", "/api/today", nil)
	if today["swing_unlocked"] != true || planExercise(today["plan"].(M), "swing") == nil {
		t.Errorf("swing not in plan after unlock")
	}
}

func TestDeleteSessionRevertsProgression(t *testing.T) {
	hs := newHarness(t, "2026-12-07 10:00")
	hs.setup()
	plan := hs.must(200, "GET", "/api/today", nil)["plan"].(M)
	saved := hs.must(201, "POST", "/api/sessions", sessionFromPlan("c-1", "2026-12-07", plan, -1, "easy"))
	hs.must(204, "DELETE", "/api/sessions/"+str(saved["id"]), nil)
	next := hs.must(200, "GET", "/api/today", nil)["plan"].(M)
	if next["template_id"] != "foundation-a" || num(planExercise(next, "hinge")["target"]) != 8 {
		t.Errorf("after delete plan = %v hinge=%v", next["template_id"], planExercise(next, "hinge"))
	}
	if code, _ := hs.do("DELETE", "/api/sessions/"+str(saved["id"]), nil); code != 404 {
		t.Errorf("second delete = %d", code)
	}
}

func TestPhaseAdvanceAndRepeat(t *testing.T) {
	hs := newHarness(t, "2026-12-07 10:00")
	hs.setup()
	hs.setNow("2026-12-10 10:00")
	hs.must(200, "POST", "/api/phase", M{"action": "advance"})
	today := hs.must(200, "GET", "/api/today", nil)
	if today["phase"].(M)["id"] != "build" || today["plan"].(M)["template_id"] != "build-a" || today["phase"].(M)["started_on"] != "2026-12-10" {
		t.Fatalf("after advance: %v %v", today["phase"], today["plan"].(M)["template_id"])
	}
	if today["offer"] == nil {
		t.Error("no step-up offer after a phase change")
	}
	hs.must(200, "POST", "/api/phase", M{"action": "early"})
	hs.must(409, "POST", "/api/phase", M{"action": "advance"})
	hs.setNow("2026-12-12 10:00")
	hs.must(200, "POST", "/api/phase", M{"action": "repeat"})
	ph := hs.must(200, "GET", "/api/today", nil)["phase"].(M)
	if ph["id"] != "split" || ph["started_on"] != "2026-12-12" {
		t.Errorf("after repeat: %v", ph)
	}
	hs.must(400, "POST", "/api/phase", M{"action": "jump"})
}

func TestPostSessionValidation(t *testing.T) {
	hs := newHarness(t, "2026-12-07 10:00")
	hs.setup()
	plan := hs.must(200, "GET", "/api/today", nil)["plan"].(M)
	cases := map[string]func(b M){
		"bad rating":     func(b M) { b["exercises"].([]M)[0]["rating"] = "meh" },
		"bad date":       func(b M) { b["date"] = "07/12/2026" },
		"negative reps":  func(b M) { b["exercises"].([]M)[0]["sets"] = []int{-1} },
		"no client id":   func(b M) { b["client_id"] = "" },
		"bad kind":       func(b M) { b["kind"] = "cardio" },
		"bad template":   func(b M) { b["template_id"] = "nope" },
		"bad exercise":   func(b M) { b["exercises"].([]M)[0]["exercise_id"] = "nope" },
		"huge reps":      func(b M) { b["exercises"].([]M)[0]["sets"] = []int{501} },
		"bad started_at": func(b M) { b["started_at"] = "yesterday" },
	}
	for name, mutate := range cases {
		t.Run(name, func(t *testing.T) {
			b := sessionFromPlan("c-"+name, "2026-12-07", plan, -1, "ok")
			mutate(b)
			if code, out := hs.do("POST", "/api/sessions", b); code != 400 || out["error"] == nil {
				t.Errorf("= %d %v, want 400", code, out)
			}
		})
	}
}

func TestCatalogServed(t *testing.T) {
	hs := newHarness(t, "2026-12-07 10:00")
	code, raw := hs.raw("GET", "/api/catalog", nil)
	if code != 200 || len(raw) < 1000 {
		t.Errorf("catalog = %d (%d bytes)", code, len(raw))
	}
}

func TestComplexIsDailyAndOutsideTheProgramme(t *testing.T) {
	hs := newHarness(t, "2026-12-08 07:00") // a Tuesday: rest day
	hs.setup()
	today := hs.must(200, "GET", "/api/today", nil)
	cx := today["complexes"].([]any)
	if len(cx) != 1 {
		t.Fatalf("complexes = %v", cx)
	}
	ajax := cx[0].(M)
	if ajax["template_id"] != "ajax-complex" || ajax["kind"] != "complex" || num(ajax["amrap_mins"]) != 20 || len(ajax["exercises"].([]any)) != 8 {
		t.Fatalf("ajax = %v", ajax)
	}
	body := sessionFromPlan("x-1", "2026-12-08", ajax, -1, "ok")
	for _, e := range body["exercises"].([]M) { // six rounds

		v := int(e["target"].(float64))
		e["sets"] = []int{v, v, v, v, v, v}
	}
	saved := hs.must(201, "POST", "/api/sessions", body)
	if len(saved["changes"].([]any)) != 0 || saved["phase_complete_now"] != false {
		t.Errorf("saved = %v", saved)
	}
	after := hs.must(200, "GET", "/api/today", nil)
	if d := after["today"].(M)["done"].([]any); len(d) != 1 || d[0] != "complex" {
		t.Errorf("today.done = %v", d)
	}
	if a := after["complexes"].([]any)[0].(M); num(a["best_rounds"]) != 6 || num(a["last_rounds"]) != 6 {
		t.Errorf("rounds = %v/%v", a["best_rounds"], a["last_rounds"])
	}
	if p := after["plan"].(M); p["template_id"] != "foundation-a" || num(planExercise(p, "hinge")["target"]) != 8 {
		t.Errorf("the complex moved the programme on: %v", p["template_id"])
	}
	g := after["gate"].(M)
	if num(g["sessions"]) != 0 || g["benchmarks"].([]any)[0].(M)["best"] != "" {
		t.Errorf("gate counted the complex: %v", g)
	}
	full := hs.must(200, "GET", "/api/sessions/"+str(saved["id"]), nil)
	if full["kind"] != "complex" || full["name"] != "Ajax complex" || full["phase"] != "foundation" {
		t.Errorf("stored = %v %v %v", full["kind"], full["name"], full["phase"])
	}
	// a second one the same day is fine
	hs.must(201, "POST", "/api/sessions", sessionFromPlan("x-2", "2026-12-08", ajax, -1, ""))
}
