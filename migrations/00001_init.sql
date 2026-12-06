-- +goose Up
CREATE TABLE settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL -- JSON
);

CREATE TABLE phase_events (
    id     INTEGER PRIMARY KEY,
    date   TEXT NOT NULL, -- YYYY-MM-DD
    phase  TEXT NOT NULL CHECK (phase IN ('foundation', 'build', 'split')),
    action TEXT NOT NULL CHECK (action IN ('start', 'advance', 'repeat', 'early'))
);

CREATE TABLE sessions (
    id          INTEGER PRIMARY KEY,
    client_id   TEXT NOT NULL UNIQUE,
    date        TEXT NOT NULL, -- local date the session was started
    kind        TEXT NOT NULL CHECK (kind IN ('strength', 'practice')),
    template_id TEXT NOT NULL,
    phase       TEXT NOT NULL,
    started_at  TEXT NOT NULL,
    finished_at TEXT NOT NULL,
    notes       TEXT NOT NULL DEFAULT ''
);
CREATE INDEX sessions_date ON sessions (date);

CREATE TABLE session_exercises (
    id          INTEGER PRIMARY KEY,
    session_id  INTEGER NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
    position    INTEGER NOT NULL,
    slot_id     TEXT    NOT NULL,
    exercise_id TEXT    NOT NULL,
    unit        TEXT    NOT NULL CHECK (unit IN ('reps', 'secs')),
    per_side    BOOLEAN NOT NULL,
    target_sets INTEGER NOT NULL,
    target      INTEGER NOT NULL,
    load_kg     REAL    NOT NULL,
    rating      TEXT CHECK (rating IN ('easy', 'ok', 'hard'))
);
CREATE INDEX session_exercises_session ON session_exercises (session_id);

CREATE TABLE session_sets (
    session_exercise_id INTEGER NOT NULL REFERENCES session_exercises (id) ON DELETE CASCADE,
    set_no              INTEGER NOT NULL,
    done                INTEGER NOT NULL CHECK (done >= 0),
    PRIMARY KEY (session_exercise_id, set_no)
);

CREATE TABLE session_finishers (
    session_id     INTEGER PRIMARY KEY REFERENCES sessions (id) ON DELETE CASCADE,
    finisher_id    TEXT    NOT NULL,
    level          INTEGER NOT NULL,
    rounds_planned INTEGER NOT NULL,
    rounds_done    INTEGER NOT NULL,
    rating         TEXT CHECK (rating IN ('easy', 'ok', 'hard'))
);

CREATE TABLE body_metrics (
    id          INTEGER PRIMARY KEY,
    measured_at TEXT NOT NULL,
    weight_kg   REAL,
    waist_cm    REAL,
    fat_pct     REAL,
    impedance   REAL,
    source      TEXT NOT NULL CHECK (source IN ('manual', 'scale')),
    external_id TEXT UNIQUE,
    CHECK (weight_kg IS NOT NULL OR waist_cm IS NOT NULL)
);
CREATE INDEX body_metrics_measured_at ON body_metrics (measured_at);

-- +goose Down
DROP TABLE body_metrics;
DROP TABLE session_finishers;
DROP TABLE session_sets;
DROP TABLE session_exercises;
DROP TABLE sessions;
DROP TABLE phase_events;
DROP TABLE settings;
