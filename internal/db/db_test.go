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
	if err := db.Migrate(ctx, sqlDB, migrations.FS); err != nil {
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
	if err := db.Migrate(ctx, h.DB, migrations.FS); err != nil {
		t.Fatalf("second migrate: %v", err)
	}
	for _, tbl := range []string{"settings", "phase_events", "sessions", "session_exercises", "session_sets", "session_finishers", "body_metrics"} {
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
