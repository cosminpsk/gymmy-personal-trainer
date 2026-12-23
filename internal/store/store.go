// Package store is the SQLite data access layer (hand-written queries).
package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"strconv"
	"strings"

	"gymmy/internal/programme"
)

var ErrNotFound = errors.New("not found")

type Store struct{ db *sql.DB }

func New(db *sql.DB) *Store { return &Store{db: db} }

// ---------- settings ----------

type Settings struct {
	Units              string  `json:"units"` // kg | lb (body weight)
	BellKg             float64 `json:"bell_kg"`
	StrengthDays       []int   `json:"strength_days"` // training days, 0 = Monday
	Sound              bool    `json:"sound"`         // beeps
	Voice              bool    `json:"voice"`         // the spoken coach
	RemindAt           string  `json:"remind_at"`     // "HH:MM" on training days; "" = never
	Onboarded          bool    `json:"onboarded"`
	OfferDismissedWeek string  `json:"offer_dismissed_week"`
}

func DefaultSettings() Settings {
	return Settings{Units: "kg", BellKg: 12, StrengthDays: []int{0, 2, 4}, Sound: true, Voice: true}
}

func (s Settings) Schedule() programme.Schedule {
	return programme.Schedule{Days: s.StrengthDays}
}

const settingsKey = "app"

func (s *Store) GetSettings(ctx context.Context) (Settings, error) {
	st := DefaultSettings()
	var raw string
	err := s.db.QueryRowContext(ctx, `SELECT value FROM settings WHERE key = ?`, settingsKey).Scan(&raw)
	if errors.Is(err, sql.ErrNoRows) {
		return st, nil
	}
	if err != nil {
		return st, err
	}
	return st, json.Unmarshal([]byte(raw), &st)
}

func (s *Store) PutSettings(ctx context.Context, st Settings) error {
	b, err := json.Marshal(st)
	if err != nil {
		return err
	}
	return s.SetValue(ctx, settingsKey, string(b))
}

// Value reads a raw settings row ("" when absent).
func (s *Store) Value(ctx context.Context, key string) (string, error) {
	var v string
	err := s.db.QueryRowContext(ctx, `SELECT value FROM settings WHERE key = ?`, key).Scan(&v)
	if errors.Is(err, sql.ErrNoRows) {
		return "", nil
	}
	return v, err
}

func (s *Store) SetValue(ctx context.Context, key, value string) error {
	_, err := s.db.ExecContext(ctx, `INSERT INTO settings (key, value) VALUES (?, ?)
		ON CONFLICT (key) DO UPDATE SET value = excluded.value`, key, value)
	return err
}

// ---------- push subscriptions ----------

// PushSub is a browser's push subscription (one per installed app).
type PushSub struct {
	Endpoint string
	P256dh   string // base64url
	Auth     string // base64url
}

func (s *Store) AddPushSub(ctx context.Context, p PushSub) error {
	_, err := s.db.ExecContext(ctx, `INSERT INTO push_subscriptions (endpoint, p256dh, auth) VALUES (?, ?, ?)
		ON CONFLICT (endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth`, p.Endpoint, p.P256dh, p.Auth)
	return err
}

func (s *Store) DeletePushSub(ctx context.Context, endpoint string) error {
	_, err := s.db.ExecContext(ctx, `DELETE FROM push_subscriptions WHERE endpoint = ?`, endpoint)
	return err
}

func (s *Store) PushSubs(ctx context.Context) ([]PushSub, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT endpoint, p256dh, auth FROM push_subscriptions`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []PushSub
	for rows.Next() {
		var p PushSub
		if err := rows.Scan(&p.Endpoint, &p.P256dh, &p.Auth); err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	return out, rows.Err()
}

// ---------- phases ----------

type PhaseInfo struct {
	Phase string // current phase ("" before setup)
	Start string // date of the latest event
}

func (s *Store) CurrentPhase(ctx context.Context) (PhaseInfo, error) {
	var p PhaseInfo
	err := s.db.QueryRowContext(ctx, `SELECT phase, date FROM phase_events ORDER BY id DESC LIMIT 1`).Scan(&p.Phase, &p.Start)
	if errors.Is(err, sql.ErrNoRows) {
		return p, nil
	}
	return p, err
}

func (s *Store) AddPhaseEvent(ctx context.Context, date, phase, action string) error {
	_, err := s.db.ExecContext(ctx, `INSERT INTO phase_events (date, phase, action) VALUES (?, ?, ?)`, date, phase, action)
	return err
}

// ---------- sessions ----------

type SetsInput struct {
	SlotID     string  `json:"slot_id"`
	ExerciseID string  `json:"exercise_id"`
	Unit       string  `json:"unit"`
	PerSide    bool    `json:"per_side"`
	TargetSets int     `json:"target_sets"`
	Target     int     `json:"target"`
	LoadKg     float64 `json:"load_kg"`
	Sets       []int   `json:"sets"`
	Rating     string  `json:"rating"`
}

// FinisherInput is the finisher of a session logged before the one-bell plan.
// New sessions have none; it stays so the history is complete.
type FinisherInput struct {
	FinisherID    string `json:"finisher_id"`
	Level         int    `json:"level"`
	RoundsPlanned int    `json:"rounds_planned"`
	RoundsDone    int    `json:"rounds_done"`
	Rating        string `json:"rating"`
}

type Session struct {
	ID         int64          `json:"id"`
	ClientID   string         `json:"client_id"`
	Date       string         `json:"date"`
	Kind       string         `json:"kind"`
	TemplateID string         `json:"template_id"`
	Phase      string         `json:"phase"`
	StartedAt  string         `json:"started_at"`
	FinishedAt string         `json:"finished_at"`
	Notes      string         `json:"notes"`
	Exercises  []SetsInput    `json:"exercises"`
	Finisher   *FinisherInput `json:"finisher"`
}

func nullRating(r string) any {
	if r == "" {
		return nil
	}
	return r
}

// InsertSession stores a session atomically. A repeated client_id returns
// the existing id with created=false.
func (s *Store) InsertSession(ctx context.Context, in Session) (id int64, created bool, err error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return 0, false, err
	}
	defer tx.Rollback()
	err = tx.QueryRowContext(ctx, `SELECT id FROM sessions WHERE client_id = ?`, in.ClientID).Scan(&id)
	if err == nil {
		return id, false, nil
	}
	if !errors.Is(err, sql.ErrNoRows) {
		return 0, false, err
	}
	res, err := tx.ExecContext(ctx, `INSERT INTO sessions (client_id, date, kind, template_id, phase, started_at, finished_at, notes)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, in.ClientID, in.Date, in.Kind, in.TemplateID, in.Phase, in.StartedAt, in.FinishedAt, in.Notes)
	if err != nil {
		return 0, false, err
	}
	id, _ = res.LastInsertId()
	for pos, e := range in.Exercises {
		r, err := tx.ExecContext(ctx, `INSERT INTO session_exercises (session_id, position, slot_id, exercise_id, unit, per_side, target_sets, target, load_kg, rating)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, id, pos, e.SlotID, e.ExerciseID, e.Unit, e.PerSide, e.TargetSets, e.Target, e.LoadKg, nullRating(e.Rating))
		if err != nil {
			return 0, false, err
		}
		seID, _ := r.LastInsertId()
		for i, d := range e.Sets {
			if _, err := tx.ExecContext(ctx, `INSERT INTO session_sets (session_exercise_id, set_no, done) VALUES (?, ?, ?)`, seID, i+1, d); err != nil {
				return 0, false, err
			}
		}
	}
	return id, true, tx.Commit()
}

func (s *Store) DeleteSession(ctx context.Context, id int64) error {
	res, err := s.db.ExecContext(ctx, `DELETE FROM sessions WHERE id = ?`, id)
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return ErrNotFound
	}
	return nil
}

// loadSessions loads sessions matching where (with args), oldest first,
// including exercises, sets and finisher.
func (s *Store) loadSessions(ctx context.Context, where string, args ...any) ([]Session, error) {
	q := `SELECT id, client_id, date, kind, template_id, phase, started_at, finished_at, notes FROM sessions`
	if where != "" {
		q += " WHERE " + where
	}
	q += " ORDER BY date, started_at, id"
	rows, err := s.db.QueryContext(ctx, q, args...)
	if err != nil {
		return nil, err
	}
	var out []Session
	idx := map[int64]int{}
	for rows.Next() {
		var x Session
		if err := rows.Scan(&x.ID, &x.ClientID, &x.Date, &x.Kind, &x.TemplateID, &x.Phase, &x.StartedAt, &x.FinishedAt, &x.Notes); err != nil {
			rows.Close()
			return nil, err
		}
		x.Exercises = []SetsInput{}
		idx[x.ID] = len(out)
		out = append(out, x)
	}
	rows.Close()
	if err := rows.Err(); err != nil || len(out) == 0 {
		return out, err
	}
	ids := make([]string, 0, len(out))
	for _, x := range out {
		ids = append(ids, itoa(x.ID))
	}
	in := strings.Join(ids, ",") // integers we just read; safe to inline

	type key struct{ sid, eid int64 }
	pos := map[int64]key{}
	erows, err := s.db.QueryContext(ctx, `SELECT id, session_id, slot_id, exercise_id, unit, per_side, target_sets, target, load_kg, COALESCE(rating, '')
		FROM session_exercises WHERE session_id IN (`+in+`) ORDER BY session_id, position`)
	if err != nil {
		return nil, err
	}
	for erows.Next() {
		var eid, sid int64
		var e SetsInput
		if err := erows.Scan(&eid, &sid, &e.SlotID, &e.ExerciseID, &e.Unit, &e.PerSide, &e.TargetSets, &e.Target, &e.LoadKg, &e.Rating); err != nil {
			erows.Close()
			return nil, err
		}
		e.Sets = []int{}
		i := idx[sid]
		pos[eid] = key{sid, int64(len(out[i].Exercises))}
		out[i].Exercises = append(out[i].Exercises, e)
	}
	erows.Close()
	srows, err := s.db.QueryContext(ctx, `SELECT ss.session_exercise_id, ss.done FROM session_sets ss
		JOIN session_exercises se ON se.id = ss.session_exercise_id WHERE se.session_id IN (`+in+`) ORDER BY ss.session_exercise_id, ss.set_no`)
	if err != nil {
		return nil, err
	}
	for srows.Next() {
		var eid int64
		var d int
		if err := srows.Scan(&eid, &d); err != nil {
			srows.Close()
			return nil, err
		}
		k := pos[eid]
		ex := &out[idx[k.sid]].Exercises[k.eid]
		ex.Sets = append(ex.Sets, d)
	}
	srows.Close()
	frows, err := s.db.QueryContext(ctx, `SELECT session_id, finisher_id, level, rounds_planned, rounds_done, COALESCE(rating, '')
		FROM session_finishers WHERE session_id IN (`+in+`)`)
	if err != nil {
		return nil, err
	}
	defer frows.Close()
	for frows.Next() {
		var sid int64
		var f FinisherInput
		if err := frows.Scan(&sid, &f.FinisherID, &f.Level, &f.RoundsPlanned, &f.RoundsDone, &f.Rating); err != nil {
			return nil, err
		}
		out[idx[sid]].Finisher = &f
	}
	return out, frows.Err()
}

func itoa(n int64) string { return strconv.FormatInt(n, 10) }

func (s *Store) AllSessions(ctx context.Context) ([]Session, error) { return s.loadSessions(ctx, "") }

func (s *Store) GetSession(ctx context.Context, id int64) (Session, error) {
	out, err := s.loadSessions(ctx, "id = ?", id)
	if err != nil {
		return Session{}, err
	}
	if len(out) == 0 {
		return Session{}, ErrNotFound
	}
	return out[0], nil
}

// Results converts stored sessions to the engine's form.
func Results(sessions []Session) []programme.SessionResult {
	out := make([]programme.SessionResult, 0, len(sessions))
	for _, s := range sessions {
		r := programme.SessionResult{Date: s.Date, TemplateID: s.TemplateID, Kind: s.Kind, Phase: s.Phase}
		for _, e := range s.Exercises {
			r.Exercises = append(r.Exercises, programme.ExResult{SlotID: e.SlotID, ExerciseID: e.ExerciseID,
				TargetSets: e.TargetSets, Target: e.Target, Done: e.Sets, Rating: programme.Rating(e.Rating)})
		}
		out = append(out, r)
	}
	return out
}

// ---------- body metrics ----------

type BodyMetric struct {
	ID         int64    `json:"id"`
	MeasuredAt string   `json:"measured_at"`
	WeightKg   *float64 `json:"weight_kg"`
	WaistCm    *float64 `json:"waist_cm"`
	FatPct     *float64 `json:"fat_pct"`
	Impedance  *float64 `json:"impedance"`
	Source     string   `json:"source"`
	ExternalID *string  `json:"external_id"`
}

// AddBodyMetric inserts a metric. A repeated external_id returns the existing
// row's id with created=false.
func (s *Store) AddBodyMetric(ctx context.Context, m BodyMetric) (id int64, created bool, err error) {
	if m.ExternalID != nil {
		err := s.db.QueryRowContext(ctx, `SELECT id FROM body_metrics WHERE external_id = ?`, *m.ExternalID).Scan(&id)
		if err == nil {
			return id, false, nil
		}
		if !errors.Is(err, sql.ErrNoRows) {
			return 0, false, err
		}
	}
	res, err := s.db.ExecContext(ctx, `INSERT INTO body_metrics (measured_at, weight_kg, waist_cm, fat_pct, impedance, source, external_id)
		VALUES (?, ?, ?, ?, ?, ?, ?)`, m.MeasuredAt, m.WeightKg, m.WaistCm, m.FatPct, m.Impedance, m.Source, m.ExternalID)
	if err != nil {
		return 0, false, err
	}
	id, err = res.LastInsertId()
	return id, true, err
}

// ListBodyMetrics returns metrics measured at or after since (RFC 3339; "" = all), oldest first.
func (s *Store) ListBodyMetrics(ctx context.Context, since string) ([]BodyMetric, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT id, measured_at, weight_kg, waist_cm, fat_pct, impedance, source, external_id
		FROM body_metrics WHERE measured_at >= ? ORDER BY measured_at, id`, since)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []BodyMetric{}
	for rows.Next() {
		var m BodyMetric
		if err := rows.Scan(&m.ID, &m.MeasuredAt, &m.WeightKg, &m.WaistCm, &m.FatPct, &m.Impedance, &m.Source, &m.ExternalID); err != nil {
			return nil, err
		}
		out = append(out, m)
	}
	return out, rows.Err()
}

func (s *Store) GetBodyMetric(ctx context.Context, id int64) (BodyMetric, error) {
	var m BodyMetric
	err := s.db.QueryRowContext(ctx, `SELECT id, measured_at, weight_kg, waist_cm, fat_pct, impedance, source, external_id
		FROM body_metrics WHERE id = ?`, id).Scan(&m.ID, &m.MeasuredAt, &m.WeightKg, &m.WaistCm, &m.FatPct, &m.Impedance, &m.Source, &m.ExternalID)
	if errors.Is(err, sql.ErrNoRows) {
		return m, ErrNotFound
	}
	return m, err
}

func (s *Store) DeleteBodyMetric(ctx context.Context, id int64) error {
	res, err := s.db.ExecContext(ctx, `DELETE FROM body_metrics WHERE id = ?`, id)
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return ErrNotFound
	}
	return nil
}
