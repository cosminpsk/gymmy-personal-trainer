package api_test

import (
	"testing"
	"time"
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
	if ph["id"] != "foundation" || ph["name"] != "Base" || ph["started_on"] != "2026-12-07" {
		t.Errorf("phase = %v", ph)
	}
	if st := today["status"].(M); num(st["done"]) != 0 || num(st["sessions"]) != 12 || num(st["plan_size"]) != 36 || st["complete"] != false {
		t.Errorf("status = %v", st)
	}
	if plan := today["plan"].(M); plan["template_id"] != "base-a" || num(plan["est_minutes"]) != 18 {
		t.Errorf("plan = %v", plan["template_id"])
	}
	if today["today"].(M)["kind"] != "train" || today["short"].(M)["template_id"] != "five" || today["easy"].(M)["template_id"] != "reset" {
		t.Errorf("today = %v", today["today"])
	}
	week := today["week"].([]any)
	if week[0].(M)["planned"] != true || week[1].(M)["planned"] != false || num(today["target"]) != 3 || today["offer"] != nil {
		t.Errorf("week = %v target=%v offer=%v", week, today["target"], today["offer"])
	}
	// nothing done on Monday: Tuesday catches up
	hs.setNow("2026-12-08 09:00")
	if k := hs.must(200, "GET", "/api/today", nil)["today"].(M)["kind"]; k != "train" {
		t.Errorf("tuesday kind = %v", k)
	}
	hs.must(201, "POST", "/api/sessions", sessionFromPlan("c", "2026-12-08", today["plan"].(M), -1, "ok"))
	hs.setNow("2026-12-10 09:00") // Thursday, one behind again but fine to train
	hs.must(201, "POST", "/api/sessions", sessionFromPlan("d", "2026-12-09", today["plan"].(M), -1, "ok"))
	if k := hs.must(200, "GET", "/api/today", nil)["today"].(M)["kind"]; k != "easy" {
		t.Errorf("thursday kind = %v", k)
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
	var sq M
	for _, c := range saved["changes"].([]any) {
		if c.(M)["exercise_id"] == "goblet-squat" {
			sq = c.(M)
		}
	}
	if sq == nil || num(sq["from_target"]) != 8 || num(sq["to_target"]) != 9 || sq["mastered"] != false {
		t.Errorf("squat change = %v", sq)
	}
	today := hs.must(200, "GET", "/api/today", nil)
	if next := today["plan"].(M); next["template_id"] != "base-b" {
		t.Fatalf("next = %v", next["template_id"])
	}
	if d := today["today"].(M)["done"].([]any); len(d) != 1 || d[0] != "strength" || num(today["active"]) != 1 {
		t.Errorf("today.done = %v active = %v", d, today["active"])
	}
	full := hs.must(200, "GET", "/api/sessions/"+str(saved["id"]), nil)
	if full["template_id"] != "base-a" || full["name"] != "Legs & push" || len(full["exercises"].([]any)) != 4 {
		t.Errorf("full session = %v", full)
	}
}

func TestMasteryNamesTheNextMove(t *testing.T) {
	hs := newHarness(t, "2026-12-07 10:00")
	hs.setup()
	// Tempo deadlift, easy every time: 6, 8, 10, then mastered.
	for i, date := range []string{"2026-12-07", "2026-12-08", "2026-12-09"} {
		out := hs.must(201, "POST", "/api/sessions", M{"client_id": date, "date": date, "kind": "strength", "template_id": "base-b", "phase": "foundation",
			"started_at": date + "T10:00:00Z", "finished_at": date + "T10:20:00Z",
			"exercises": []M{{"slot_id": "hinge", "exercise_id": "kb-deadlift-tempo", "unit": "reps", "per_side": false, "target_sets": 3,
				"target": 6 + 2*i, "load_kg": 12, "sets": []int{10, 10, 10}, "rating": "easy"}}})
		c := out["changes"].([]any)[0].(M)
		if mastered := i == 2; c["mastered"] != mastered || (c["next_exercise_id"] == "kickstand-rdl") != mastered {
			t.Errorf("session %d change = %v", i+1, c)
		}
	}
}

func TestBlockEndsWithTheTest(t *testing.T) {
	hs := newHarness(t, "2026-12-07 10:00")
	hs.setup()
	for i := range 12 {
		plan := hs.must(200, "GET", "/api/today", nil)["plan"].(M)
		if want := i == 11; (plan["kind"] == "complex") != want {
			t.Fatalf("workout %d = %v", i+1, plan["template_id"])
		}
		out := hs.must(201, "POST", "/api/sessions", sessionFromPlan("c-"+str(i), "2026-12-07", plan, -1, "ok"))
		if out["phase_complete_now"] != (i == 11) {
			t.Errorf("workout %d phase_complete_now = %v", i+1, out["phase_complete_now"])
		}
	}
	if st := hs.must(200, "GET", "/api/today", nil)["status"].(M); st["complete"] != true || num(st["plan_done"]) != 12 {
		t.Errorf("status = %v", st)
	}
}

func TestWalks(t *testing.T) {
	hs := newHarness(t, "2026-12-08 18:00")
	hs.setup()
	walk := func(id string, mins int) (int, M) {
		end := hs.now
		return hs.do("POST", "/api/sessions", M{"client_id": id, "date": "2026-12-08", "kind": "walk", "template_id": "walk", "phase": "",
			"started_at": end.Add(-time.Duration(mins) * time.Minute).Format(time.RFC3339), "finished_at": end.Format(time.RFC3339), "exercises": []M{}})
	}
	if code, out := walk("w1", 25); code != 201 {
		t.Fatalf("walk = %d %v", code, out)
	}
	walk("w2", 10)
	if code, _ := walk("w3", 0); code != 400 {
		t.Errorf("a zero-minute walk = %d", code)
	}
	today := hs.must(200, "GET", "/api/today", nil)
	if num(today["walk_mins"]) != 35 || num(today["active"]) != 0 {
		t.Errorf("walk_mins = %v active = %v", today["walk_mins"], today["active"])
	}
	p := hs.must(200, "GET", "/api/progress", nil)
	if w := p["weeks"].([]any)[11].(M); num(w["walk_mins"]) != 35 || num(w["sessions"]) != 0 {
		t.Errorf("week = %v", w)
	}
	if tot := p["totals"].(M); num(tot["walk_mins"]) != 35 || num(tot["sessions"]) != 0 {
		t.Errorf("totals = %v", tot)
	}
}

func TestDeleteSessionRevertsProgression(t *testing.T) {
	hs := newHarness(t, "2026-12-07 10:00")
	hs.setup()
	plan := hs.must(200, "GET", "/api/today", nil)["plan"].(M)
	saved := hs.must(201, "POST", "/api/sessions", sessionFromPlan("c-1", "2026-12-07", plan, -1, "easy"))
	hs.must(204, "DELETE", "/api/sessions/"+str(saved["id"]), nil)
	next := hs.must(200, "GET", "/api/today", nil)["plan"].(M)
	if next["template_id"] != "base-a" || num(planExercise(next, "squat")["target"]) != 8 {
		t.Errorf("after delete plan = %v squat=%v", next["template_id"], planExercise(next, "squat"))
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
	if today["phase"].(M)["id"] != "build" || today["plan"].(M)["template_id"] != "build-legs" || today["phase"].(M)["started_on"] != "2026-12-10" {
		t.Fatalf("after advance: %v %v", today["phase"], today["plan"].(M)["template_id"])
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

func TestComplexForFunIsOutsideThePlan(t *testing.T) {
	hs := newHarness(t, "2026-12-08 07:00")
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
	if p := after["plan"].(M); p["template_id"] != "base-a" || num(planExercise(p, "squat")["target"]) != 8 {
		t.Errorf("the complex moved the plan on: %v", p["template_id"])
	}
	if num(after["status"].(M)["done"]) != 0 || num(after["active"]) != 1 {
		t.Errorf("status = %v active = %v, want 0 and 1", after["status"], after["active"])
	}
	full := hs.must(200, "GET", "/api/sessions/"+str(saved["id"]), nil)
	if full["kind"] != "complex" || full["name"] != "Ajax complex" || full["phase"] != "" {
		t.Errorf("stored = %v %v %v", full["kind"], full["name"], full["phase"])
	}
	// a second one the same day is fine
	hs.must(201, "POST", "/api/sessions", sessionFromPlan("x-2", "2026-12-08", ajax, -1, ""))
}
