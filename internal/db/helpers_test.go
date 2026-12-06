package db_test

import (
	"context"
	"database/sql"
	"testing"
)

type dbHandle struct{ *sql.DB }

func mustExec(t *testing.T, h *dbHandle, q string) {
	t.Helper()
	if _, err := h.ExecContext(context.Background(), q); err != nil {
		t.Fatalf("%s: %v", q, err)
	}
}
