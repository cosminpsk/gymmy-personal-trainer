// Package api implements the JSON HTTP API under /api/.
package api

import (
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"strconv"
	"sync"
	"time"

	"gymmy/internal/catalog"
	"gymmy/internal/store"
)

type Server struct {
	store   *store.Store
	cat     *catalog.Catalog
	log     *slog.Logger
	now     func() time.Time
	catETag string

	keyMu      sync.Mutex // guards making the push key
	pushClient *http.Client
}

func New(sqlDB *sql.DB, c *catalog.Catalog, log *slog.Logger) *Server {
	sum := sha256.Sum256(c.JSON())
	return &Server{store: store.New(sqlDB), cat: c, log: log, now: time.Now, catETag: `"` + hex.EncodeToString(sum[:8]) + `"`,
		pushClient: &http.Client{Timeout: 15 * time.Second}}
}

// SetClock replaces the clock (tests).
func (s *Server) SetClock(now func() time.Time) { s.now = now }

// SetPushClient replaces the HTTP client used for notifications (tests).
func (s *Server) SetPushClient(c *http.Client) { s.pushClient = c }

// today is the server's local date as YYYY-MM-DD.
func (s *Server) today() string { return s.now().Format(time.DateOnly) }

func (s *Server) Handler() http.Handler {
	m := http.NewServeMux()
	m.HandleFunc("GET /api/health", func(w http.ResponseWriter, _ *http.Request) { writeJSON(w, 200, map[string]bool{"ok": true}) })
	m.HandleFunc("GET /api/catalog", s.getCatalog)
	m.HandleFunc("POST /api/setup", s.postSetup)
	m.HandleFunc("GET /api/today", s.getToday)
	m.HandleFunc("POST /api/phase", s.postPhase)
	m.HandleFunc("GET /api/settings", s.getSettings)

	m.HandleFunc("POST /api/sessions", s.postSession)
	m.HandleFunc("GET /api/sessions", s.listSessions)
	m.HandleFunc("GET /api/sessions/{id}", s.getSession)
	m.HandleFunc("DELETE /api/sessions/{id}", s.deleteSession)

	s.routesMore(m)
	m.HandleFunc("/api/", func(w http.ResponseWriter, _ *http.Request) { writeErr(w, 404, "not found") })
	return m
}

func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(code)
	json.NewEncoder(w).Encode(v)
}

func writeErr(w http.ResponseWriter, code int, msg string) {
	writeJSON(w, code, map[string]string{"error": msg})
}

func (s *Server) internal(w http.ResponseWriter, err error) {
	s.log.Error("internal error", "err", err)
	writeErr(w, 500, "internal error")
}

// readJSON decodes a body of at most 256 KB, rejecting unknown fields.
func readJSON(w http.ResponseWriter, r *http.Request, v any) bool {
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 256<<10))
	dec.DisallowUnknownFields()
	if err := dec.Decode(v); err != nil {
		writeErr(w, 400, "invalid JSON: "+err.Error())
		return false
	}
	return true
}

func pathID(w http.ResponseWriter, r *http.Request) (int64, bool) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil || id <= 0 {
		writeErr(w, 400, "invalid id")
		return 0, false
	}
	return id, true
}

func notFound(err error) bool { return errors.Is(err, store.ErrNotFound) }

func (s *Server) getCatalog(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("ETag", s.catETag)
	w.Header().Set("Cache-Control", "no-cache")
	if r.Header.Get("If-None-Match") == s.catETag {
		w.WriteHeader(http.StatusNotModified)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.Write(s.cat.JSON())
}

func validDate(d string) bool {
	_, err := time.Parse(time.DateOnly, d)
	return err == nil
}

func validRating(r string) bool { return r == "" || r == "easy" || r == "ok" || r == "hard" }
