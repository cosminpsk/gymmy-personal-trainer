# Gymmy — kettlebell personal trainer: design

Date: 2026-12-06 · Status: approved

## Intent

The owner is a complete beginner who just bought one **12 kg kettlebell** and wants to
train at home. They want an app
that **tells them what to do today**, teaches each move, tracks progress, and steps
them up over time: **full body first, then ease into targeted muscle groups**. It must
run on this Raspberry Pi (Pi 5, 8 GB) and be reachable from their phone over
Tailscale, like their other apps. They want **graphics that highlight the muscle
groups** each exercise works, and later a **hackable smart scale** feeding body
weight in automatically.

Success: three months from now they are still training (3 days/week growing toward
daily), visibly stronger on every move, weight trending down, and they never had to
wonder "what do I do today?" or "am I doing this right?".

## Goals

1. A guided, auto-progressing programme for one 12 kg bell: Foundation → Build → Split.
2. Today screen: the next workout, ready to start in one tap.
3. Workout player: exercise cards with muscle map + how-to, set logging, rest timer,
   per-exercise difficulty rating, conditioning finisher with an interval timer.
4. Exercise library browsable by muscle group, every exercise with a front/back
   body map (primary muscles strong colour, secondary lighter).
5. Progress: per-exercise bests, weekly volume and sessions, phase progress,
   "muscles worked this week" heat map, body weight trend (7-day average) and waist.
6. Schedule that starts at 3 days/week and grows toward daily via light Practice days.
7. Body-weight ingestion endpoint so a smart scale can be wired in later.
8. Installable PWA, works offline mid-workout, served at `https://gymmy.example-net.ts.net`.

## Non-goals (v1)

- Multiple users / accounts. Single owner; the tailnet is the auth boundary.
- Nutrition or calorie tracking.
- The scale reader itself (built once the scale is bought — see "Smart scale").
- Programmes for other equipment (barbells, multiple bells). The data model records
  load per set so a heavier bell can be added later without migration pain.
- Video hosting. How-to links point out to a YouTube search for the move.

## Anti-goals (failure even if it "works")

- Pushing a beginner too hard: daily heavy full-body sessions, ego progression,
  unlocking the swing before the hinge is learned.
- Guilt mechanics: day-streaks that break, red "missed!" badges. Missing a day just
  means the next workout in order is waiting.
- Fiddly logging mid-set: logging a set must be one tap when it matches the target.
- Heavy on the Pi: must idle like Household Expenses (~20 MB RAM).

## Constraints

- Hardware: Raspberry Pi 5, arm64, Go 1.26 installed, Go 1.27.1 toolchain auto-fetched (as Household Expenses does), pnpm + Node 24
  available, Bluetooth controller present and powered.
- Network: node is tagged `tag:home-server` and already hosts Tailscale Services
  (`svc:expenses`, `svc:meter-tracking`, …). New service `svc:gymmy`, HTTPS 443 →
  `127.0.0.1:8090` (8090 is free). A new service may need approval in the Tailscale
  admin console.
- Passwordless sudo is available for install.

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | Clone the Household Expenses stack: Go stdlib `net/http` + SQLite (`modernc.org/sqlite`) + goose migrations, Svelte 5 + Vite + vite-plugin-pwa embedded into one binary; hardened systemd unit, backup timer, `install.sh` with `tailscale serve --service` | ~20 MB RAM, proven on this Pi, offline PWA; muscle diagrams must be hand-drawn SVG (no ready-made component) |
| B | Next.js like Meter Tracker | Ready-made React body-highlighter + Recharts, but ~10× memory, slow Pi builds, and that unit has been fragile |
| C | Static PWA, data in IndexedDB | Simplest, but history trapped on one phone and the Pi-side scale has nowhere to write |

Owner picked **A**.

## Reference implementation

`/home/raspi/Documents/house-hold-expenses` is the template. Reuse its structure and
patterns: `cmd/server`, `internal/{api,db}`, `migrations/`, `web/` (with
`web/embed.go`), `deploy/` (service + backup service/timer + `install.sh`),
`Makefile` targets (`dev-api`, `dev-web`, `build`, `check`, `test`,
`install-local`, `deploy-local`), static serving (gzip, ETag, SPA fallback), the
systemd hardening block, its Svelte component/router/state style and its test
layout. Skip what's specific to expenses (Tailscale identity/members, bank import,
Ollama, sqlc is optional). Own system user `gymmy`, DB at
`/var/lib/gymmy/gymmy.db`, binary `/usr/local/bin/gymmy`.

## The programme

Grounded in common beginner kettlebell guidance (StrongFirst hinge-before-swing,
3×/week full-body beginner plans, Simple & Sinister's "same session, slowly harder").

### Phases

1. **Foundation** (~weeks 1–4). Full body, alternating Workout **A** / **B**.
   Learn the hinge (wall hinge drill → KB deadlift), goblet squat, supported one-arm
   row, floor press / half-kneeling press, half get-up, dead bug, suitcase carry.
   **Swing unlock:** once KB deadlift has been logged at ≥ 3×10 rated "ok" or "too
   easy" in 2 sessions, the two-hand swing appears in the programme and the
   conditioning finisher switches to swing intervals.
2. **Build** (~weeks 5–10). Still full body A/B, more volume and harder variations:
   two-hand → one-arm swing, half → full Turkish get-up, standing press, reverse
   lunge, single-arm clean, single-leg deadlift, push-ups.
3. **Split** (week ~11 onward). Rotation of four focused days: **Lower** (squat,
   lunge, cossack), **Push + core** (press, floor press, push-up, triceps), **Hinge +
   conditioning** (swings, cleans, single-leg deadlift, get-ups), **Pull + arms** (rows,
   high pull, curls, carries). With 3 training days/week the rotation simply continues
   in order across weeks.

**Phase gate:** a phase completes when both a minimum (Foundation ≥ 10 sessions over
≥ 3 weeks; Build ≥ 18 sessions over ≥ 6 weeks) and its benchmarks are met. Example
benchmarks: Foundation → goblet squat 3×12, deadlift 3×15, row 3×12/side, 10 swings
× 5 sets; Build → one-arm swing 10/side × 5, 1 full get-up/side × 5, press 3×6/side,
goblet squat 3×15. When the gate is met the app shows a "phase complete" moment and
moves on. The owner can also "move on early" (with a one-line caution) or "repeat
this phase".

### Progression with one fixed bell

The load never changes, so difficulty climbs through, in order:
1. **Reps** within a range (e.g. target 3×8, range 8–12): when every set hit target
   and the exercise was rated "ok", next session +1–2 reps per set; "too easy" → +2.
2. **Sets**: at top of the range, add a set (to a max per exercise, usually 4–5), reset
   reps to the bottom.
3. **Variation**: at max sets × top reps, swap to the harder variation (tempo 3-s
   lowering, pause, one-arm, longer lever). Each exercise has an easier/harder link.
4. **Rest** shortens for conditioning work.

"Too hard" or missed reps → hold the same target; two "too hard" in a row → drop one
step. Each exercise keeps its own progression state. When an exercise maxes out its
whole ladder, the app suggests a heavier bell (e.g. 16 kg) as a tip — no programme
support for it in v1.

### Session shape

~25–35 min: **warm-up** (5 min checklist: halos, hip hinges, goblet squat hold,
arm circles) → **main** (4–6 exercises, auto rest timer per exercise) →
**finisher** (5–8 min conditioning: bodyweight circuit before swing unlock, then
swing intervals / EMOMs) → **summary** (what you did, what goes up next time).

### Schedule

- Owner picks training days (default Mon/Wed/Fri, 3 days/week).
- Strength sessions go on training days in programme order; missing a day never skips
  a workout — the next one in order waits.
- **Practice days** (10–15 min: mobility, hinge/swing practice, carries, get-up
  practice) can fill other days. The app offers to step up the weekly target
  (3 → 4 → 5 → 6–7) after a completed phase or after 3 consecutive weeks hitting the
  target. In Split, added days become extra strength days in the rotation (max 2
  strength days in a row, then a Practice day).
- Streaks count **weeks** that hit the target, not days.

## Exercise library and muscle graphics

- ~35–45 exercises, all doable with one 12 kg bell or bodyweight, each with: name,
  pattern (hinge / squat / lunge / push / pull / carry / core / get-up / mobility),
  **primary and secondary muscles**, 4–6 step-by-step instructions, 3–4 cues,
  common mistakes, easier and harder variation, per-side flag, default rep/time
  scheme, and a YouTube search link. Content lives in the repo as data (seeded into
  SQLite or embedded as a typed file — builder's call) and must be accurate,
  conservative beginner coaching.
- **Body map:** one hand-drawn SVG component, front + back views side by side, with
  named regions: chest, shoulders (front/side delts), rear delts, biceps, triceps,
  forearms, abs, obliques, traps, upper back/lats, lower back, glutes, hip flexors,
  quads, adductors, hamstrings, calves. Takes `{primary[], secondary[]}` or a
  per-region intensity map. Used on: exercise cards, library detail, library filter
  (tap a muscle to filter), workout summary, and progress ("muscles worked this
  week" heat map weighted by sets). Must read well in dark mode and at phone size.

## Screens

1. **Today** — phase + week badge, today's session (or "rest day — optional
   Practice"), session preview with mini muscle map, Start button; this week's dots.
2. **Workout player** — one exercise at a time: muscle map, name, target
   (e.g. "3 × 10 / side"), how-to expandable, set chips prefilled with target reps
   (tap = done as target; long-press/tap-edit to change reps), auto rest countdown
   with sound/vibrate, rating (too easy / ok / too hard) after the last set,
   finisher interval timer, summary. In-progress state survives closing the app.
3. **Library** — muscle-map filter + pattern filter + list; detail page.
4. **Progress** — phase progress (benchmarks ticked), weekly sessions + volume
   (reps × kg) chart, per-exercise history/bests, weekly muscle heat map, body
   weight chart with 7-day average, waist entries, history list of past sessions.
5. **Settings** — training days, weekly target, units (kg/lb for body weight; bell is
   kg), rest-timer sound, export CSV, reload app.
6. **First run** — 3 quick steps: training days, units, optional starting weight;
   then a short "how the programme works" card.

**Mobile first (owner's requirement): phone and tablet.** Design for a phone in
portrait first (≥ 360 px wide, bottom tab bar, big thumb-reachable controls: set
chips and Start/Done ≥ 48 px, readable at arm's length on the floor), then adapt for
tablets (portrait and landscape, ~768–1366 px): two-pane layouts where they help —
workout player with muscle map + how-to beside the set logger, library list beside
detail, progress charts in a grid — and a side rail instead of the bottom bar in
landscape. Safe-area insets, no hover-only interactions, no horizontal scroll.
Desktop just gets the tablet layout.

Visual direction: dark, energetic, the repo's existing red (`#e11d48`) as accent and
for primary muscles; reuse the existing `assets/icon.svg` "GP" icon for PWA icons.

## Data (sketch — builder refines)

- `exercises` (or embedded data), `programme` templates per phase/day.
- `sessions` (id, client_id unique, date, phase, template, kind strength/practice,
  started/finished, notes).
- `session_sets` (session, exercise, variation, set_no, target_reps/secs, done_reps/
  secs, load_kg).
- `exercise_ratings` (session, exercise, rating).
- `progression_state` per exercise (current variation, sets, reps target, streaks).
- `body_metrics` (measured_at, weight_kg, waist_cm nullable, fat_pct nullable,
  impedance nullable, source manual/scale, external_id unique nullable).
- `settings` (key/value).

## API (sketch)

`GET /api/today`, `POST /api/sessions` (whole finished session, idempotent by
`client_id`), `GET /api/sessions`, `GET /api/progress`, `GET /api/exercises`,
`GET/POST/DELETE /api/body-metrics`, `GET/PUT /api/settings`, `GET /api/export.csv`.
`POST /api/body-metrics` accepts `source: "scale"` and `external_id` for dedupe — this
is the hook for the future scale reader.

Offline: app shell precached; the in-progress workout lives on the device and is
POSTed on finish (retry with `client_id`, like the expenses outbox). Next session's
targets are computed server-side after a session is saved; offline, the player uses
the last fetched plan.

## Smart scale (later, not v1)

Recommended scale: **Xiaomi Mi Body Composition Scale 2** — broadcasts weigh-ins over
BLE; several open-source Pi readers exist (lolouk44/xiaomi_mi_scale, miscale2garmin,
bluescale). Plan: a small reader (goroutine using a Go BLE library, or a separate
helper) on the Pi listens for the scale and POSTs to `127.0.0.1:8090/api/body-metrics`.
Caveats: the scale must be in BLE range of the Pi; weight is reliable, impedance/body
fat varies by firmware. v1 only ships the endpoint and manual entry.

## Deployment

Mirror expenses: `make install-local` builds, creates the `gymmy` system user,
installs `/usr/local/bin/gymmy`, `gymmy.service` (ADDR=127.0.0.1:8090,
DB_PATH=/var/lib/gymmy/gymmy.db, GOMEMLIMIT, same hardening block, MemoryMax),
`gymmy-backup.timer`, and runs `tailscale serve --service=svc:gymmy --https=443
127.0.0.1:8090`. `make deploy-local` for updates. README documents dev, deploy,
and the scale hook.

## Testing

Same layering as expenses: Go tests for DB/migrations, every API endpoint against a
temp SQLite, and especially the **progression engine** and **phase gates** (pure
functions, table-driven); Vitest for frontend logic (workout player state, timers,
offline outbox, body-map region mapping). Before calling it done: the service runs
under systemd, `https://gymmy.example-net.ts.net` loads, and a full workout can be
completed end to end in a browser.

## Calls made by Claude (correct any)

- Phase lengths, gates, benchmarks and the reps → sets → variation → rest ladder.
- Swing unlocks after deadlift competency; finisher on every strength session.
- Extra days are light Practice days, not more heavy sessions; week-based streaks.
- Single user, no login; port 8090; `svc:gymmy`.
- Body weight unit chosen on first run (kg or lb); waist tracking optional.
- How-to video links are YouTube searches (no hosted video, no link rot).
- Xiaomi Mi Body Composition Scale 2 as the scale recommendation; reader deferred.
- No nutrition tracking in v1.
- A workout can be done on any day; training days only shape the plan and week dots.
- Dates in the Pi's local time zone (America/New_York).
- Works on both iPhone and Android: screen Wake Lock during a workout, rest timer
  beeps via Web Audio (started from a tap) and vibrates where supported.
- Go module uses the same `go 1.27.1` directive as Household Expenses (fetched automatically by GOTOOLCHAIN=auto).

## Left to the builder

Exact exercise list and wording, A/B/Split day contents within the shape above,
SVG artwork, chart rendering approach, schema details, sqlc or hand-written queries,
component breakdown, rest durations, finisher formats.
