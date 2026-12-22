package db

import (
	"context"
	"database/sql"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"

	"github.com/pressly/goose/v3"
	_ "modernc.org/sqlite" // pure-Go SQLite driver ("sqlite")
)

// Open opens (creating if needed) the SQLite database at path, tuned for a
// small single-node server: WAL, NORMAL sync, FKs on, busy timeout, and
// BEGIN IMMEDIATE so concurrent writers queue instead of failing.
func Open(ctx context.Context, path string) (*sql.DB, error) {
	if err := os.MkdirAll(filepath.Dir(path), 0o750); err != nil {
		return nil, err
	}
	dsn := "file:" + path +
		"?_txlock=immediate" +
		"&_pragma=journal_mode(WAL)" +
		"&_pragma=synchronous(NORMAL)" +
		"&_pragma=foreign_keys(1)" +
		"&_pragma=busy_timeout(5000)" +
		"&_pragma=cache_size(-8000)" // ~8 MB page cache max
	sqlDB, err := sql.Open("sqlite", dsn)
	if err != nil {
		return nil, err
	}
	sqlDB.SetMaxOpenConns(4)
	sqlDB.SetMaxIdleConns(4)
	if err := sqlDB.PingContext(ctx); err != nil {
		sqlDB.Close()
		return nil, fmt.Errorf("ping %s: %w", path, err)
	}
	return sqlDB, nil
}

// Migrate applies all pending goose migrations: the SQL files in fsys and the
// Go migrations in gos.
func Migrate(ctx context.Context, sqlDB *sql.DB, fsys fs.FS, gos ...*goose.Migration) error {
	p, err := goose.NewProvider(goose.DialectSQLite3, sqlDB, fsys, goose.WithGoMigrations(gos...))
	if err != nil {
		return err
	}
	_, err = p.Up(ctx)
	return err
}
