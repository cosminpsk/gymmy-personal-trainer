package api_test

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"
	"time"

	"gymmy/internal/api"
	"gymmy/internal/catalog"
	"gymmy/internal/db"
	"gymmy/migrations"
)

type harness struct {
	t   *testing.T
	h   http.Handler
	now time.Time
	srv *api.Server
}

type M = map[string]any

func newHarness(t *testing.T, now string) *harness {
	t.Helper()
	ctx := context.Background()
	sqlDB, err := db.Open(ctx, filepath.Join(t.TempDir(), "t.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { sqlDB.Close() })
	if err := db.Migrate(ctx, sqlDB, migrations.FS, migrations.Go...); err != nil {
		t.Fatal(err)
	}
	c, err := catalog.Load()
	if err != nil {
		t.Fatal(err)
	}
	hs := &harness{t: t}
	hs.setNow(now)
	hs.srv = api.New(sqlDB, c, slog.New(slog.NewTextHandler(io.Discard, nil)))
	hs.srv.SetClock(func() time.Time { return hs.now })
	hs.h = hs.srv.Handler()
	return hs
}

// setNow takes "2006-01-02 15:04" in local time.
func (hs *harness) setNow(s string) {
	t, err := time.ParseInLocation("2006-01-02 15:04", s, time.Local)
	if err != nil {
		hs.t.Fatal(err)
	}
	hs.now = t
}

func (hs *harness) do(method, path string, body any) (int, M) {
	hs.t.Helper()
	code, raw := hs.raw(method, path, body)
	var out M
	if len(raw) > 0 && raw[0] == '{' {
		if err := json.Unmarshal(raw, &out); err != nil {
			hs.t.Fatalf("%s %s: bad JSON %q", method, path, raw)
		}
	}
	return code, out
}

func (hs *harness) raw(method, path string, body any) (int, []byte) {
	hs.t.Helper()
	var r io.Reader
	if body != nil {
		b, _ := json.Marshal(body)
		r = bytes.NewReader(b)
	}
	req := httptest.NewRequest(method, path, r)
	rec := httptest.NewRecorder()
	hs.h.ServeHTTP(rec, req)
	return rec.Code, rec.Body.Bytes()
}

func (hs *harness) must(want int, method, path string, body any) M {
	hs.t.Helper()
	code, out := hs.do(method, path, body)
	if code != want {
		hs.t.Fatalf("%s %s = %d %v, want %d", method, path, code, out, want)
	}
	return out
}

func (hs *harness) setup() {
	hs.t.Helper()
	hs.must(200, "POST", "/api/setup", M{"strength_days": []int{0, 2, 4}, "units": "kg"})
}

// sessionFromPlan builds a POST body that does every planned set at target
// (or at `done` when >= 0) with the given rating.
func sessionFromPlan(clientID, date string, plan M, done int, rating string) M {
	var exs []M
	for _, e := range plan["exercises"].([]any) {
		pe := e.(M)
		sets := []int{}
		n := int(pe["sets"].(float64))
		v := int(pe["target"].(float64))
		if done >= 0 {
			v = done
		}
		for range n {
			sets = append(sets, v)
		}
		exs = append(exs, M{"slot_id": pe["slot_id"], "exercise_id": pe["exercise_id"], "unit": pe["unit"], "per_side": pe["per_side"],
			"target_sets": pe["sets"], "target": pe["target"], "load_kg": pe["load_kg"], "sets": sets, "rating": rating})
	}
	body := M{"client_id": clientID, "date": date, "kind": plan["kind"], "template_id": plan["template_id"], "phase": plan["phase"],
		"started_at": date + "T10:00:00-05:00", "finished_at": date + "T10:35:00-05:00", "exercises": exs, "finisher": nil}
	if f, ok := plan["finisher"].(M); ok {
		body["finisher"] = M{"finisher_id": f["id"], "level": f["level"], "rounds_planned": f["rounds"], "rounds_done": f["rounds"], "rating": rating}
	}
	return body
}

func planExercise(plan M, slot string) M {
	for _, e := range plan["exercises"].([]any) {
		if e.(M)["slot_id"] == slot {
			return e.(M)
		}
	}
	return nil
}

func num(v any) int { return int(v.(float64)) }

func str(v any) string { return fmt.Sprint(v) }
