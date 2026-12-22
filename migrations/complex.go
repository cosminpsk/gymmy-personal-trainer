package migrations

import (
	"context"
	"database/sql"
	"fmt"

	"github.com/pressly/goose/v3"
)

// Go lists the migrations written in Go, run alongside the SQL files in FS.
var Go = []*goose.Migration{
	goose.NewGoMigration(2,
		&goose.GoFunc{RunDB: func(ctx context.Context, db *sql.DB) error { return rebuildSessions(ctx, db, kindsWithComplex, "") }},
		&goose.GoFunc{RunDB: func(ctx context.Context, db *sql.DB) error {
			return rebuildSessions(ctx, db, kindsBefore, "DELETE FROM sessions WHERE kind = 'complex'")
		}},
	),
}

const (
	kindsBefore      = "'strength', 'practice'"
	kindsWithComplex = "'strength', 'practice', 'complex'"
)

// rebuildSessions recreates the sessions table with a new set of allowed
// kinds (SQLite can't alter a CHECK constraint). Foreign keys must be off
// while the old table is dropped, or the drop would cascade to every logged
// set; the pragma only works outside a transaction, so everything runs on one
// connection. before runs first, while foreign keys are still on, so the rows
// it deletes take their child rows with them.
func rebuildSessions(ctx context.Context, db *sql.DB, kinds, before string) (err error) {
	conn, err := db.Conn(ctx)
	if err != nil {
		return err
	}
	defer conn.Close()
	if before != "" {
		if _, err := conn.ExecContext(ctx, before); err != nil {
			return err
		}
	}
	if _, err := conn.ExecContext(ctx, "PRAGMA foreign_keys = OFF"); err != nil {
		return err
	}
	defer func() {
		if _, e := conn.ExecContext(context.WithoutCancel(ctx), "PRAGMA foreign_keys = ON"); err == nil {
			err = e
		}
	}()
	tx, err := conn.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	for _, q := range []string{
		`CREATE TABLE sessions_new (
    id          INTEGER PRIMARY KEY,
    client_id   TEXT NOT NULL UNIQUE,
    date        TEXT NOT NULL, -- local date the session was started
    kind        TEXT NOT NULL CHECK (kind IN (` + kinds + `)),
    template_id TEXT NOT NULL,
    phase       TEXT NOT NULL,
    started_at  TEXT NOT NULL,
    finished_at TEXT NOT NULL,
    notes       TEXT NOT NULL DEFAULT ''
)`,
		`INSERT INTO sessions_new (id, client_id, date, kind, template_id, phase, started_at, finished_at, notes)
    SELECT id, client_id, date, kind, template_id, phase, started_at, finished_at, notes FROM sessions`,
		`DROP TABLE sessions`,
		`ALTER TABLE sessions_new RENAME TO sessions`,
		`CREATE INDEX sessions_date ON sessions (date)`,
	} {
		if _, err := tx.ExecContext(ctx, q); err != nil {
			return err
		}
	}
	rows, err := tx.QueryContext(ctx, "PRAGMA foreign_key_check")
	if err != nil {
		return err
	}
	broken := rows.Next()
	if err := rows.Close(); err != nil {
		return err
	}
	if broken {
		return fmt.Errorf("rebuilding sessions left dangling references")
	}
	return tx.Commit()
}
