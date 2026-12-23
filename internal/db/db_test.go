package db_test

import (
	"context"
	"path/filepath"
	"testing"

	"gymmy/internal/db"
	"gymmy/migrations"
)

func open(t *testing.T) (context.Context, *dbHandle) {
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
	return ctx, &dbHandle{sqlDB}
}

func TestOpenPragmas(t *testing.T) {
	ctx, h := open(t)
	var mode string
	var fk int
	if err := h.QueryRowContext(ctx, "PRAGMA journal_mode").Scan(&mode); err != nil {
		t.Fatal(err)
	}
	if err := h.QueryRowContext(ctx, "PRAGMA foreign_keys").Scan(&fk); err != nil {
		t.Fatal(err)
	}
	if mode != "wal" || fk != 1 {
		t.Fatalf("journal_mode=%q foreign_keys=%d", mode, fk)
	}
}

func TestMigrateIdempotent(t *testing.T) {
	ctx, h := open(t)
	if err := db.Migrate(ctx, h.DB, migrations.FS, migrations.Go...); err != nil {
		t.Fatalf("second migrate: %v", err)
	}
	for _, tbl := range []string{"settings", "phase_events", "sessions", "session_exercises", "session_sets", "session_finishers", "body_metrics", "push_subscriptions"} {
		var n int
		if err := h.QueryRowContext(ctx, "SELECT count(*) FROM sqlite_master WHERE type='table' AND name=?", tbl).Scan(&n); err != nil || n != 1 {
			t.Errorf("table %s missing (err=%v)", tbl, err)
		}
	}
}

func TestCascadeDelete(t *testing.T) {
	ctx, h := open(t)
	mustExec(t, h, `INSERT INTO sessions (id, client_id, date, kind, template_id, phase, started_at, finished_at)
		VALUES (1, 'c1', '2026-12-07', 'strength', 'foundation-a', 'foundation', '2026-12-07T10:00:00Z', '2026-12-07T10:30:00Z')`)
	mustExec(t, h, `INSERT INTO session_exercises (id, session_id, position, slot_id, exercise_id, unit, per_side, target_sets, target, load_kg, rating)
		VALUES (1, 1, 0, 'hinge', 'kb-deadlift', 'reps', 0, 3, 8, 12, 'ok')`)
	mustExec(t, h, `INSERT INTO session_sets (session_exercise_id, set_no, done) VALUES (1, 1, 8)`)
	mustExec(t, h, `INSERT INTO session_finishers (session_id, finisher_id, level, rounds_planned, rounds_done, rating)
		VALUES (1, 'bw-circuit', 0, 2, 2, 'ok')`)
	mustExec(t, h, `DELETE FROM sessions WHERE id = 1`)
	for _, tbl := range []string{"session_exercises", "session_sets", "session_finishers"} {
		var n int
		h.QueryRowContext(ctx, "SELECT count(*) FROM "+tbl).Scan(&n)
		if n != 0 {
			t.Errorf("%s has %d rows after cascade", tbl, n)
		}
	}
}

// Later migrations rebuild sessions: logged workouts and their sets
// must survive it, and the cascade must still work afterwards.
func TestMigrationsKeepHistory(t *testing.T) {
	ctx := context.Background()
	sqlDB, err := db.Open(ctx, filepath.Join(t.TempDir(), "t.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { sqlDB.Close() })
	if err := db.Migrate(ctx, sqlDB, migrations.FS); err != nil { // SQL only: version 1
		t.Fatal(err)
	}
	h := &dbHandle{sqlDB}
	mustExec(t, h, `INSERT INTO sessions (id, client_id, date, kind, template_id, phase, started_at, finished_at)
		VALUES (1, 'c1', '2026-12-07', 'strength', 'foundation-a', 'foundation', '2026-12-07T10:00:00Z', '2026-12-07T10:30:00Z')`)
	mustExec(t, h, `INSERT INTO session_exercises (id, session_id, position, slot_id, exercise_id, unit, per_side, target_sets, target, load_kg, rating)
		VALUES (1, 1, 0, 'hinge', 'kb-deadlift', 'reps', 0, 3, 8, 12, 'ok')`)
	mustExec(t, h, `INSERT INTO session_sets (session_exercise_id, set_no, done) VALUES (1, 1, 8)`)
	mustExec(t, h, `INSERT INTO phase_events (date, phase, action) VALUES ('2026-12-06', 'build', 'advance')`)
	if _, err := h.ExecContext(ctx, `INSERT INTO sessions (client_id, date, kind, template_id, phase, started_at, finished_at)
		VALUES ('x0', '2026-12-07', 'complex', 'ajax-complex', 'foundation', 'a', 'b')`); err == nil {
		t.Fatal("version 1 accepted a complex")
	}

	if err := db.Migrate(ctx, sqlDB, migrations.FS, migrations.Go...); err != nil {
		t.Fatal(err)
	}
	var n, fk int
	h.QueryRowContext(ctx, "SELECT count(*) FROM session_sets JOIN session_exercises e ON e.id = session_exercise_id JOIN sessions s ON s.id = e.session_id").Scan(&n)
	h.QueryRowContext(ctx, "PRAGMA foreign_keys").Scan(&fk)
	if n != 1 || fk != 1 {
		t.Fatalf("after migrating: %d sets joined, foreign_keys=%d", n, fk)
	}
	// the new plan starts over at the first phase, today
	var phase, action string
	var fresh bool
	h.QueryRowContext(ctx, "SELECT phase, action, date = date('now', 'localtime') FROM phase_events ORDER BY id DESC LIMIT 1").Scan(&phase, &action, &fresh)
	if phase != "foundation" || action != "start" || !fresh {
		t.Errorf("latest phase event = %s %s fresh=%v", phase, action, fresh)
	}
	mustExec(t, h, `INSERT INTO sessions (client_id, date, kind, template_id, phase, started_at, finished_at)
		VALUES ('w1', '2026-12-08', 'walk', 'walk', '', '2026-12-08T07:00:00Z', '2026-12-08T07:25:00Z')`)
	mustExec(t, h, `INSERT INTO sessions (id, client_id, date, kind, template_id, phase, started_at, finished_at)
		VALUES (7, 'x1', '2026-12-08', 'complex', 'ajax-complex', 'foundation', '2026-12-08T07:00:00Z', '2026-12-08T07:25:00Z')`)
	if _, err := h.ExecContext(ctx, `INSERT INTO sessions (client_id, date, kind, template_id, phase, started_at, finished_at)
		VALUES ('x2', '2026-12-07', 'cardio', 'x', 'foundation', 'a', 'b')`); err == nil {
		t.Error("accepted an unknown kind")
	}
	mustExec(t, h, `DELETE FROM sessions WHERE id = 1`)
	h.QueryRowContext(ctx, "SELECT count(*) FROM session_exercises").Scan(&n)
	if n != 0 {
		t.Errorf("cascade after migrating left %d exercises", n)
	}
	var idx int
	h.QueryRowContext(ctx, "SELECT count(*) FROM sqlite_master WHERE type = 'index' AND name = 'sessions_date'").Scan(&idx)
	if idx != 1 {
		t.Error("sessions_date index missing")
	}
}
