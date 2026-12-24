<img src="assets/icon.svg" width="64" height="64" alt="">

# Gymmy

A personal kettlebell trainer for one person with one 12 kg bell, training at home.
It tells you what to do today, walks you through the workout set by set, makes each
move a little harder as you get stronger, and tracks body weight. It's a mobile-first
PWA (phone and tablet) served from this Raspberry Pi over a Tailscale Service:

**https://gymmy.example-net.ts.net** (tailnet only)

## The programme

| Phase | Gate to move on | What it is |
| --- | --- | --- |
| Foundation | 10 sessions, 21 days, benchmarks | Full-body A/B workouts: hinge, squat, push, pull, carry, core |
| Build | 18 sessions, 42 days, benchmarks | Full-body A/B with harder variations (one-arm swing, get-up, press) |
| Split | open-ended | Rotating lower, push, hinge and pull days |

You start at 3 days a week and the app offers to add days as you go, working toward every day.

- **Progression** is a ladder per exercise: more reps, then another set, then a harder
  variation. Rating an exercise "Too hard" twice steps it back. Nothing is stored as
  mutable state; it's replayed from the logged sessions, so deleting a workout reverts
  its effect.
- **Phase gates**: a minimum number of sessions and days, plus benchmarks (for example
  deadlift 3 × 15). You can move on early from the Progress screen.
- **Swing unlock**: two sessions of a deadlift variant at 3 × 10 or more, rated OK or easy.
- **More days**: after a phase change, or three weeks in a row on target, Today offers
  one more day a week (practice days first: 10–15 minutes of mobility and technique).
- Exercises, templates, finishers and phases live in
  [`internal/catalog/catalog.json`](internal/catalog/catalog.json), validated at startup.

## Layout

```
cmd/server/          main: flags, HTTP server, -backup
internal/catalog/    embedded exercise catalog + validation
internal/programme/  progression, plan selection, phase gates, weekly schedule (pure)
internal/store/      SQLite queries
internal/api/        JSON API
internal/db/         open + goose migrations (migrations/)
web/                 Svelte 5 PWA, embedded into the binary
deploy/              systemd units, backup timer, install.sh
```

## Develop

```sh
make dev-api     # API on 127.0.0.1:8090 with data/dev.db
make dev-web     # Vite with HMR, proxies /api to :8090
make check       # go vet + svelte-check
make test        # Go + Vitest
make build       # web + binary -> bin/gymmy
```

Requires Go 1.27+, Node 24 and pnpm.

## The 3D exercise figure

Every exercise plays as a 3D mannequin with the working muscles glowing; drag to
rotate, pinch or scroll to zoom. Devices without WebGL, or a model that fails to
load, get the 2D body map instead. three.js sits in its own lazy chunk
(`Figure3D-*.js`), so the first screen doesn't pay for it.

- **Moves** live in `web/src/lib/moves/`, one file per family (hinge, squat, push,
  pull, core, get-up, carry, mobility). A move is a list of keyframe poses in
  `rig.ts` angles (0 down, 90 forward, 180 up) with hold and move times, effort, an
  optional bell, and the joints that must stay on the floor (`grounded`) or not
  slide (`planted`). Tempo and pause variants are aliases in `moves.ts`.
- **Placement** (`place3d.ts`) stands the skeleton on the floor by its lowest point
  and keeps the anchor joint still. `ik3.ts` builds poses from world-space hand and
  foot targets for moves that are easier to describe that way (the get-ups, halos).
- **`moves.test.ts`** checks every move on both sides: nothing below the floor,
  grounded joints down, planted joints still, the bell in hand, and every catalog
  exercise covered.

### Contact sheet

`web/dev/sheet.html` renders a grid of moves at chosen moments and camera angles,
which is the quickest way to eyeball a new or changed move. With `make dev-web`
running, open:

```
http://127.0.0.1:5173/dev/sheet.html?ids=goblet-squat,push-up&times=0,0.25,0.5,0.75&views=three,side&cell=240
```

- `ids`: exercise ids, comma separated.
- `times`: fractions of the whole loop (both sides for per-side moves).
- `views`: any of `front`, `three`, `side`, `back`, `top`.
- `cell`: tile size in pixels.

To save it as an image, screenshot the `#sheet` element once `window.done` is true
(for example with Playwright).

## Deploy (on this Pi)

```sh
make install-local   # first time: gymmy user, systemd unit, backup timer, tailscale serve
make deploy-local    # rebuild + restart
make logs            # follow logs
make backup          # copy a live snapshot into ./backups
```

- `gymmy.service` runs `/usr/local/bin/gymmy` as user `gymmy` on `127.0.0.1:8090`
  with the database at `/var/lib/gymmy/gymmy.db` (hardened, `MemoryMax=128M`).
- `gymmy-backup.timer` takes a `VACUUM INTO` snapshot at 03:45 every night into
  `/var/lib/gymmy/backups/` and keeps 30 days.
- `install.sh` runs `tailscale serve --service=svc:gymmy --https=443 127.0.0.1:8090`.
  A new service must be approved once under **Services** in the Tailscale admin
  console (or auto-approved via `autoApprovers.services` for `tag:home-server`).

## API

| Method | Path | |
| --- | --- | --- |
| GET | `/api/health` | `{"ok":true}` |
| GET | `/api/catalog` | exercises, muscles, phases (ETag) |
| POST | `/api/setup` | first run: `{strength_days, units, weight?}` |
| GET | `/api/today` | today's plan, practice option, week, gate, offer (409 until setup) |
| POST | `/api/phase` | `{action: "advance" \| "early" \| "repeat"}` |
| GET, PUT | `/api/settings` | PUT is a partial update |
| POST | `/api/offer/{accept\|dismiss}` | answer the "add a day" offer |
| POST | `/api/sessions` | log a workout; idempotent on `client_id` |
| GET | `/api/sessions?limit=&before_id=` | history, newest first |
| GET, DELETE | `/api/sessions/{id}` | one workout |
| GET | `/api/body-metrics?days=` | `{metrics, avg7}` |
| POST | `/api/body-metrics` | add a weigh-in (see below) |
| DELETE | `/api/body-metrics/{id}` | |
| GET | `/api/progress` | weekly totals, bests, muscles this week, gate |
| GET | `/api/export/sets.csv`, `/api/export/body.csv` | spreadsheets |

## Smart scale hook

The app already accepts weigh-ins from a machine. A scale reader running on the Pi posts
to the local port (no Tailscale needed):

```sh
curl -s http://127.0.0.1:8090/api/body-metrics \
  -H 'Content-Type: application/json' \
  -d '{"weight": 81.2, "unit": "kg", "measured_at": "2026-12-07T07:01:00Z",
       "source": "scale", "external_id": "mi-2026-12-07T07:01:00Z", "impedance": 480}'
```

- `unit` is `kg` or `lb`; `waist` (cm or inches, by unit) and `fat_pct` are optional.
- `external_id` makes it safe to resend: the same id returns the existing entry (200)
  instead of adding a duplicate. Use the scale's own timestamp.
- Entries from the scale show "(scale)" on the Progress screen.

**Recommended scale: Xiaomi Mi Body Composition Scale 2.** It broadcasts each weigh-in
over Bluetooth LE, and open-source Pi readers already decode it (for example
`lolouk44/xiaomi_mi_scale`, `miscale2garmin`, `bluescale`). The plan is a small reader
on the Pi that listens for the scale and posts as above.

Caveats:

- The scale has to be within Bluetooth range of the Pi.
- Weight is reliable. Impedance and body-fat numbers vary by firmware, so treat them as
  a rough trend.
- v1 ships the endpoint and manual entry only. The reader comes once the scale is bought.

## Credits

The 3D exercise figure is **Mannequiny** by GDQuest and contributors
(<https://github.com/gdquest-demos/godot-3d-mannequin>), licensed CC-BY 4.0.
`web/public/models/mannequin.glb` is that model with its animation clips removed.

## License

[MIT](LICENSE), except the 3D figure and its pictures, which are CC-BY 4.0 (see Credits).
