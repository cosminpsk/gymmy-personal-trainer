# 3D exercise figure for every exercise: design

Date: 2026-12-06 · Status: approved in conversation ("Sounds good let's do it")

## Intent

The owner is a beginner training at home with one 12 kg kettlebell. They want to
see how every exercise is done. They tried a prototype: a 3D mannequin doing the
kettlebell deadlift. You could turn the camera with a finger, pinch to zoom, jump to
front, side or back views, and the worked muscles glowed red, most strongly at the
hard part of the move. Their response: "That's looking good. Can you make it for all
exercises?"

Success: every one of the 54 catalog exercises plays in 3D on the exercise screen
during a workout and in the library. Each animation is clear enough that a beginner
gets the shape of the move: what moves, what stays still, and where the bell is. It
works offline on the iPad and on a phone.

## Goals

1. A 3D mannequin viewer replaces the 2D side-view figure wherever the figure
   appears today: the `ExerciseVisual` "Movement" view in `Workout` and
   `ExerciseDetail`. The "Muscles" chip still shows the existing front/back body map.
2. Every catalog exercise (54) has an animation. The 6 existing 2D moves are
   reworked for 3D where the 2D tricks don't carry over, such as the floor press arm
   that is only shortened on screen.
3. Interaction like the prototype:
   - drag to turn the camera;
   - pinch or scroll to zoom;
   - two-finger drag (or right-click drag) to pan;
   - Front, Side and Back buttons that swing the camera;
   - play/pause;
   - a toggle for the muscle highlights.

   The camera stays above the floor.
4. Muscle highlighting as in the prototype. The exercise's primary muscles count 1
   and secondary muscles 0.5 (`fromExercise`). Each muscle glows at
   `intensity × (0.25 + 0.75 × effort)` and tints toward `#e11d48` on a neutral grey
   body.
5. One-sided exercises show one side, then the other, as the 2D figure does. The
   viewer also keeps the note "Shows one side, then the other."
6. Works offline. The model and the 3D code are cached by the service worker.
7. Reduced motion: the viewer starts paused on the hardest moment, as the 2D figure
   does.
8. Credit "Mannequin: GDQuest and contributors, CC-BY 4.0" in Settings (the "How
   the programme works" area or a new "Credits" line) and in the README.

## Non-goals

- Realistic or anatomical models, or muscle shapes. Highlights are soft patches on
  the mannequin's segments.
- Motion-captured or purchased animation packs.
- Finger poses or grip detail beyond the hand closing near the handle.
- Animating the finishers as a whole. A finisher is a list of exercises, and each of
  them is animated.
- Warm-up checklist items, unless one is also a catalog exercise.

## Anti-goals (failure even if it "works")

- A move that teaches bad form: a rounded back on hinges, knees caving in on squats,
  feet sliding when they should be planted, the bell floating away from the hand or
  sinking into the floor.
- The workout screen getting slow or janky on the iPad. The 3D code is lazily loaded
  and the app shell does not get heavier for people who never open an exercise.
- Losing the muscle map or breaking offline workouts.

## Constraints

- **Existing stack:** Svelte 5 runes and Vite, served as a PWA embedded in the Go
  binary (`web/embed.go` precomputes gzip for an extension allow-list). Workbox
  `globPatterns` currently skips `.glb`, and Workbox's default 2 MiB per-file cache
  limit applies.
- **Model:** GDQuest Mannequiny 0.3.0 (`mannequiny-0.3.0.glb`, 1.8 MB, art CC-BY
  4.0). It is a UE-style skeleton (`pelvis`, `spine_01`, `spine_02`, `neck_01`,
  `head`, `thighl`, `calfl`, `footl`, `balll`, `claviclel`, `upperarml`,
  `lowerarml`, `handl`, and the `…r` versions). The body mesh is `bony_body002`
  with vertex colours, plus small `…_1` and `…_2` meshes for the joints and eyes.
- **Library:** three.js (the prototype used r180 / npm `three@0.180.0`) with
  `GLTFLoader` and `OrbitControls`.
- **Verification:** headless Chromium on the Pi renders WebGL only through
  SwiftShader (`--use-angle=swiftshader --enable-unsafe-swiftshader`), at about
  0.2 s per frame. That's fine for stills and short clips.
- **Data:** the catalog (`internal/catalog/catalog.json`) lists `primary` and
  `secondary` muscles per exercise. The animation data lives in the web app, not the
  catalog.

## Approaches considered

1. **Extend the existing keyframe format with sideways, twist and roll angles, and
   drive the mannequin by pointing bones** *(picked)*. Each keyframe still says
   where each body segment points. 0 is down and 90 is forward, as in `rig.ts`. New
   optional fields add a sideways component and torso roll and twist. A solver
   points each bone of the mannequin that way, as the prototype does. The existing
   timing, sides and easing machinery (`sample`, `lerpPose`, `mirror`,
   `cycleMs`, `peakTime`) carries over, and the 6 existing moves keep working. A
   small pure-math 3D skeleton with the same proportions lets the tests check the
   floor and planted joints without loading the model.
2. **Author full 3D bone rotations (quaternions) per keyframe.** This is the most
   expressive, but hand-authoring quaternions for 54 moves is slow and error-prone,
   and it throws away the existing format and tests.
3. **Buy a kettlebell animation pack (TricksUp on Fab) and retarget it.** This looks
   realistic, but it's paid, doesn't cover the bodyweight and mobility moves, has no
   per-moment effort to drive the glow, and has licence questions for an app.

## Decided

- 3D replaces the 2D figure for "Movement". If WebGL isn't available or the model
  fails to load, `ExerciseVisual` shows the body map only, as it does today for an
  exercise with no animation. *(Claude's call, stated to the owner, not objected
  to.)*
- All 54 exercises get animations, built family by family. Each family is reviewed
  from rendered stills (front, side and back at the key moments) before moving on.
- The approach is extended keyframes plus bone pointing (approach 1).
- The model ships with the app; it is not fetched from GitHub at runtime.

## Design

### Pose format (extends `rig.ts`)

The existing fields keep their meaning: absolute pitch angles in the body's side
plane. 0 is down, 90 is forward, 180 is up. `L` is the near/left limb.

New optional fields, all in degrees and defaulting to 0:
- `torsoRoll`: the whole body rolls about its long axis. Positive turns the chest
  toward the body's left. This is used for the side plank and the get-up.
- `torsoSide`: the torso leans sideways. Positive is toward the left.
- `twist`: the upper torso rotates against the hips (the open book, renegade row
  and halo).
- `yaw`: the whole figure turns about vertical. Positive turns toward its left.
- Per limb segment `<seg>Out` (for example `thighLOut`, `armROut`, `forearmLOut`):
  the segment swings out of the side plane toward that limb's own outside.
  Negative means across the body.

`mirror` swaps the L and R keys, including the `…Out` keys, and negates
`torsoRoll`, `torsoSide`, `twist` and `yaw`. `lerpPose` defaults missing keys to 0,
except the defaults it already has (foot, head, arm scale). The 2D-only `armLs` and
`armRs` stop mattering in 3D. The builder may delete them along with the 2D figure.

### Move format

Move gains:
- **Props:** `box` (a seat or bench, described in body-relative metres: in front of
  or behind the anchor, and its height) and `wall` (behind the figure).
- **Bell styles:** `rack` (the bell rests on the back of the forearm at the chest)
  and `horns` (both hands on the handle sides, at the chest or head). `stack`
  covers an arm straight up.
- **Per-frame bell hand:** a frame can override which hand holds the bell, for the
  hand-to-hand swing and around-the-world.
- **Aliases:** `MOVE_ALIASES` maps tempo and paused variants to a base move with
  scaled timing. For example `kb-deadlift-tempo` is `kb-deadlift` with a slow
  lowering, and `goblet-squat-hold` is `goblet-squat` held at the bottom.

Placement in 3D: the anchor joint keeps its horizontal position. The figure's
lowest point rests on the floor. This replaces the 2D `floor: 'anchor' | 'lowest'`
split.

### Solver (`pose3d.ts`, pure, tested)

`directions(pose)` gives each segment's world direction in the body frame:
- `fwd`, `up` and the body's left;
- pitch, then `Out` toward that limb's side;
- then torso roll and twist, then yaw.

`skeleton(pose)` returns 3D joint positions for a proportioned stick skeleton with
radii, matching the mannequin's proportions within about 10%. The tests use it to
check the floor, planted joints and the bell on every move.

### Viewer (`Figure3D.svelte`, lazy-loaded)

- **Loading:** `ExerciseVisual` dynamically imports the viewer, so three.js isn't in
  the main bundle. It shows "Loading the 3D figure…" in the stage while that
  happens.
- **Setup:** the viewer loads `/models/mannequin.glb` once per app session and
  caches the parsed model. It sets up the renderer, lights, floor, shadow and
  `OrbitControls` as in the prototype at `scratchpad/3d/interactive.html`.
- **Each frame:**
  1. Restore the rest pose.
  2. Point the bones from `directions()`.
  3. Plant the figure on the floor.
  4. Place the bell and props.
  5. Repaint the vertex colours only when effort or the muscle set changes
     noticeably.
- **Stopping:** it pauses rendering when it's off screen or the tab is hidden. It
  disposes of the renderer and WebGL context when the component unmounts, which
  matters because the workout player swaps exercises.
- **Buttons:** Front, Side and Back, Muscles on/off, and Play/Pause. It uses the
  app's chip styles and the same 40 px minimum touch size.
- **Camera:** for a per-side move the default camera faces the working side.
- **Accessibility:** the canvas gets `role="img"` and the label "<name>: how the
  movement looks". The buttons are real buttons.

### Muscle zones (`muscleZones.ts`, from the prototype)

Each body vertex gets per-muscle weights, computed once from its skin weights and
which side of the bone it lies on (front, back, inner or outer). The zone rules are
the prototype's, tuned:
- **Quads:** front and outer thigh.
- **Adductors:** inner thigh.
- **Hamstrings:** back of the thigh.
- **Glutes:** back of the pelvis and the top of the back thigh.
- **Spine:** abs, obliques and lower back on `spine_01`; chest, lats and traps on
  `spine_02`.
- **Arms:** delts at the top of the upper arm, biceps in front, triceps behind.
- **Forearms:** the lower arm.
- **Calves:** the back of the calf.

The tests check that each muscle id maps to some vertices and that the main ones
land on the right side.

### Model asset

- **Where it lives:** `web/public/models/mannequin.glb`, a copy of Mannequiny 0.3.0.
  The builder may strip its unused animation clips to save space, as long as
  nothing else changes.
- **Credits:** `web/public/models/CREDITS.md` holds the source URL and licence.
- **Caching:** add `glb` to the Workbox `globPatterns` and raise
  `maximumFileSizeToCacheInBytes` so the model is cached. Add `.glb` to the
  `embed.go` gzip list if it actually shrinks the file.

### Authoring and review workflow

- **Grouping:** moves are authored in families. Each family is one commit with its
  tests passing:
  - hinge (deadlifts, wall hinge, swings, single-leg moves, clean, high pull, glute
    bridges);
  - squat and lunge (goblet squat variants, bodyweight squat, split squat, lunges,
    Cossacks);
  - push (presses, push-ups, triceps extension);
  - pull (rows, curls);
  - core (dead bugs, planks, side plank);
  - get-ups;
  - carries;
  - mobility and conditioning (halo, around-the-world, arm circles, open book, hip
    flexor stretch, step jack, mountain climber).
- **Review:** a dev page, not shipped, renders a contact sheet per family. Each row
  is one exercise at 3 or 4 key moments from a fixed side and three-quarter camera,
  with muscles on. The builder looks at every sheet and fixes anything matching the
  anti-goals before committing.
- **Form reference:** the catalog's `steps`, `cues` and `mistakes` text for each
  exercise.

### Tests

- `pose3d.test.ts`: directions for known angles, mirror and sign flips, `Out`
  toward the correct side, roll and twist.
- `moves.test.ts` (reworked for 3D):
  - every catalog exercise has a move or an alias;
  - nothing goes below the floor;
  - grounded joints stay within 3 cm of the floor;
  - planted joints don't slide more than 2 cm while they are declared planted;
  - the bell stays at or above the floor and within reach of its hand.
- `muscleZones` tests run against the real model file, if it can be parsed in
  Vitest. Otherwise they run against a small synthetic skinned mesh.
- The existing app tests stay green, and `svelte-check` stays clean.

## Left to the builder

- Exact keyframe values, timings and effort curves per exercise.
- Stick-skeleton proportions.
- Whether `figure.ts`, `MoveFigure.svelte` and the 2D parts of `rig.ts` are deleted
  or left unused. The preference is to delete dead code.
- Camera framing per move, for example lying moves from higher up.
- How props look.
- Whether to strip the GLB.
- Repaint thresholds and performance tuning.
