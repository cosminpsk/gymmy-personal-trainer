# 3D exercise figure Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every catalog exercise (54) plays as an interactive 3D mannequin, with
muscle highlights, in place of the 2D side-view figure.

**Architecture:** The keyframe format in `web/src/lib/rig.ts` gains optional
sideways, roll, twist and yaw angles. A pure module, `pose3d.ts`, turns a pose
into segment directions and a stick skeleton; tests use the skeleton to check the
floor and planted joints. A lazily loaded Svelte viewer points the bones of the
GDQuest mannequin along those directions with three.js and tints vertices by
muscle zone.

**Tech Stack:** Svelte 5 runes, Vite 8, Vitest 5, three.js (`three@0.180.0` +
`@types/three`), vite-plugin-pwa (Workbox), Go `embed`.

**Spec:** `docs/superpowers/specs/2026-12-06-3d-exercise-figure-design.md`

## Global Constraints

- **Model:** GDQuest Mannequiny 0.3.0, art CC-BY 4.0. The credit text is exactly
  "Mannequin: GDQuest and contributors, CC-BY 4.0".
- **Angle convention** (unchanged from `rig.ts`):
  - 0 is down, 90 is forward, 180 is up;
  - `L` is the near/left limb;
  - new fields default to 0.
- **Glow:**
  - `glow = intensity × (0.25 + 0.75 × effort)`;
  - tint = `mix(base, #e11d48, 0.2 + 0.75 × glow)` when glow > 0.01;
  - base body colour is neutral grey `#9aa3ae`;
  - primary muscles count 1, secondary 0.5 (`fromExercise`).
- **Laziness:** three.js must not be in the entry chunk. The viewer is reached only
  through a dynamic `import()`.
- **Fallback:** without WebGL, or when the model fails to load, show the body map
  (`BodyMap`), never a broken stage.
- **Touch targets:** buttons are at least 40 px tall and use the existing `.chip`
  styles.
- **Reduced motion:** start paused at `peakTime(move)`.
- **Per-side moves:** they alternate sides and show the note "Shows one side, then
  the other."
- **Gates:** `pnpm test`, `pnpm check` and `go test ./...` stay green. `pnpm build`
  succeeds and the built app works offline.

## Review Focus

1. **Switching exercises quickly in the workout player** (Next/Back several times).
   WebGL contexts must be released. Browsers cap live contexts at about 16, then
   kill the oldest. The Task 4 unmount test pins this.
2. **Opening an exercise while offline after an update.** The model must come from
   the service-worker cache (Task 3 checks `glb` is in the precache manifest).
3. **One-sided moves.** The mirrored side must keep feet planted and the bell in the
   correct hand (`moves.test.ts` checks both sides, Task 2).
4. **Tempo and hold aliases.** They must resolve to a real move with sane timing,
   with no zero-length cycles (Task 2 alias test).
5. **Lying, kneeling and plank moves.** No body part may go below the floor while
   the figure is placed by its lowest point (`moves.test.ts`, every move, every
   family task).

---

### Task 1: 3D pose maths (`pose3d.ts`) and pose fields

**Files:**
- Modify: `web/src/lib/rig.ts` (Pose fields, `mirror`, `lerpPose` defaults)
- Create: `web/src/lib/pose3d.ts`
- Test: `web/src/lib/pose3d.test.ts`, `web/src/lib/rig.test.ts`

**Interfaces:**
- Produces:
  - `Pose` gains optional `torsoRoll`, `torsoSide`, `twist`, `yaw`, and `<seg>Out`
    for `thighL`, `shinL`, `footL`, `armL`, `forearmL` and their `R` versions.
  - `type V3 = [number, number, number]`. The body frame is x forward, y up,
    z the body's right.
  - `type Seg = 'torso' | 'neck' | 'thighL' | 'shinL' | 'footL' | 'thighR' | 'shinR' | 'footR' | 'armL' | 'forearmL' | 'armR' | 'forearmR'`
  - `segmentDirs(p: Pose): Record<Seg, V3>`: unit vectors.
  - `type J3 = 'pelvis' | 'hipL' | 'hipR' | 'chest' | 'shoulderL' | 'shoulderR' | 'head' | 'kneeL' | 'ankleL' | 'toeL' | 'kneeR' | 'ankleR' | 'toeR' | 'elbowL' | 'wristL' | 'elbowR' | 'wristR'`
  - `skeleton(p: Pose): Record<J3, V3>`: metres, pelvis at the origin.
  - `RADIUS3: Record<J3, number>`: metres.
  - `SEG_LEN`: metres for a 1.75 m figure:
    - torso 0.50, neck 0.20;
    - thigh 0.44, shin 0.43, foot 0.14;
    - upper arm 0.29, forearm 0.27;
    - hip half-width 0.10, shoulder half-width 0.18.

- [ ] **Step 1: Write the failing tests** in `pose3d.test.ts`:
  - `segmentDirs(stand).thighL ≈ [0,-1,0]`.
  - `segmentDirs({...stand, armL: 90}).armL ≈ [1,0,0]`.
  - `armLOut: 90` with `armL: 0` gives `[0,0,-1]` (left is −z). `armROut: 90`
    gives `[0,0,1]`.
  - `torsoRoll: 90` on a torso at 90 (lying face down) turns the chest-to-left
    axis upward: `skeleton(...).shoulderL[1] > skeleton(...).shoulderR[1]`.
  - `yaw: 90` turns forward (x) toward the left: `segmentDirs({...stand, yaw: 90, armL: 90}).armL ≈ [0,0,-1]`.
  - `twist: 90` with arms forward: the arm direction rotates toward the left, and
    the legs are unchanged.
  - `skeleton(stand)`: `toeL[1] ≈ ankleL[1]`, `head[1] > chest[1]`, and
    `hipL[2] < 0 < hipR[2]`.

  In `rig.test.ts`:
  - `mirror` swaps `armLOut` and `armROut`, and negates `torsoRoll`, `torsoSide`,
    `twist` and `yaw`.
  - `lerpPose` treats a missing `thighLOut` as 0.
- [ ] **Step 2: Run** `cd web && pnpm test src/lib/pose3d.test.ts src/lib/rig.test.ts`. Expected: FAIL (module missing, mirror not negating).
- [ ] **Step 3: Implement.**
  - **Direction:** pitch `a` and out `o` give
    `[sin a·cos o, −cos a·cos o, side·sin o]`, where side is −1 for L and +1 for R.
  - **Torso:** the torso and neck use pitch only, then `torsoSide` tilts them
    toward −z.
  - **Twist:** `twist` rotates the arms, shoulders and torso about the torso axis.
  - **Roll and yaw:** `torsoRoll` rotates everything about the pelvis→chest axis.
    `yaw` rotates everything about +y.
  - **Pelvis:** the hip offsets follow the pelvis frame: roll and yaw, but not
    twist.
  - **`rig.ts`:** in `mirror`, swap the `…LOut` and `…ROut` keys, and negate the
    keys in `SIGNED = ['torsoRoll','torsoSide','twist','yaw']`. In `lerpPose`, the
    fallback is 0 for any key not already handled.
- [ ] **Step 4: Run the same command.** Expected: PASS, and the rest of `pnpm test` is still green.
- [ ] **Step 5: Commit** with the message `feat(web): 3D pose directions and stick skeleton`.

### Task 2: 3D move placement, the move format, and the 6 existing moves ported

**Files:**
- Modify: `web/src/lib/rig.ts` (the `Move` type)
- Create: `web/src/lib/place3d.ts`
- Modify: `web/src/lib/moves.ts`, `web/src/lib/moves.test.ts`
- Test: `web/src/lib/place3d.test.ts`

**Interfaces:**
- Consumes: Task 1 (`skeleton`, `RADIUS3`, `J3`, `V3`).
- Produces:
  - `Move` gains:
    - `anchor3?: J3`, defaulting to the pelvis;
    - `planted?: J3[]` (joints that must not slide), with `grounded?: J3[]`
      meaning "touching the floor";
    - `bell?: { hand: 'L'|'R'|'both'; style: 'hang'|'goblet'|'stack'|'rack'|'horns' }`;
    - `frames[i].bellHand?: 'L'|'R'|'both'`;
    - `box?: { x: number; h: number; w?: number }` in metres along body x, where
      negative is behind;
    - `wall?: { x: number }`;
    - `camera?: { pitch?: number; dist?: number }`.

    The 2D `anchor`, `anchorX`, `floor` and `box` fields are removed.
  - `place3(m: Move, t: number): { joints: Record<J3, V3>; bell: V3 | null; bellHand: 'L'|'R'|'both'|null; side: 0|1; effort: number; pose: Pose }`
    - The anchor joint's x and z come from the move's first frame at t = 0.
    - The figure is shifted so `min(joint y − radius) = 0`.
  - `BELL3 = { r: 0.105, handle: 0.09 }`: bell centre offsets per style, in metres.
  - `MOVE_ALIASES: Record<string, { base: string; speed?: number; holdAt?: number }>`
  - `moveFor(id: string): Move | undefined`: resolves aliases. `speed` scales
    `move` times. `holdAt` makes a single long hold of that frame.

- [ ] **Step 1: Write the failing tests.**
  - **`place3d.test.ts`:**
    - for a standing pose the lowest point is at 0;
    - for a hinge with `anchor3: 'ankleL'` the ankle x and z are equal at t = 0 and
      at the bottom;
    - the `hang` bell is below the wrist midpoint;
    - the `rack` bell is near the chest;
    - mirrored side: the `L` bell follows `wristR`.
  - **`moves.test.ts`** (rewritten for 3D), for every move over 2 cycles × each
    side × 200 samples:
    - no `joint y − radius < −0.005`;
    - every `grounded` joint `|y − radius| ≤ 0.03`;
    - every `planted` joint stays within 0.02 m horizontally of its first sample in
      that side's cycle;
    - the bell's lowest point ≥ −0.005;
    - the bell is within 0.25 m of its hand.
  - **Alias test:** every `MOVE_ALIASES` base exists, and `cycleMs(moveFor(id)) > 0`.
  - **Coverage test**, initially `it.todo`: every catalog id has `moveFor(id)`. It
    becomes a real test in Task 12.
- [ ] **Step 2: Run** `pnpm test src/lib/place3d.test.ts src/lib/moves.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement `place3d.ts` and port the 6 moves** to the new fields:
  - `kb-floor-press`: upper arm `armLOut ≈ 45`, elbow on the floor, pressing
    straight up.
  - `dead-bug`: real 3D arms reaching overhead.
  - `hip-flexor-stretch`: `grounded: ['ankleL', 'kneeR']`.
  - `suitcase-carry`: `planted` unset, since it walks in place.
  - `kb-deadlift` and `box-goblet-squat`: `planted: ['ankleL','ankleR','toeL','toeR']`.
- [ ] **Step 4: Run** `pnpm test`. Expected: all pass.
- [ ] **Step 5: Commit** with the message `feat(web): place moves in 3D and port the first six`.

### Task 3: Model asset, muscle zones, and caching

**Files:**
- Create: `web/public/models/mannequin.glb`, a copy of `mannequiny-0.3.0.glb`.
  Optionally strip its animation clips with a one-off script kept in the scratchpad.
- Create: `web/public/models/CREDITS.md`
- Create: `web/src/lib/three/muscleZones.ts`
- Test: `web/src/lib/three/muscleZones.test.ts`
- Modify: `web/package.json` (add `three@0.180.0` and `@types/three` matching it),
  `web/vite.config.ts` (Workbox `globPatterns` gets `glb`, and
  `maximumFileSizeToCacheInBytes: 4 * 1024 * 1024`), `web/embed.go` (`.glb` in
  `compressible` if gzip saves more than 10%), `README.md` (Credits section).

**Interfaces:**
- Produces:
  - `muscleWeights(mesh: THREE.SkinnedMesh): Array<Partial<Record<MuscleId, number>>>`
    - The zone rules are the prototype's, from the spec's "Muscle zones" section.
    - The bind-space frame comes from the bones `pelvis`, `head`, `thighl`,
      `thighr`, `footl` and `balll`.
  - `makePainter(mesh: THREE.SkinnedMesh): (intensities: Record<string, number>, effort: number) => void`
    - Writes the `color` attribute as base `#9aa3ae` × the baked shade, tinted per
      the global glow rule.
    - Skips the write when nothing changed by more than 0.02.

- [ ] **Step 1: Write the failing tests.**
  - Load `public/models/mannequin.glb` with `GLTFLoader.parse` on an ArrayBuffer
    from `fs`.
  - If parsing needs DOM APIs that happy-dom lacks, switch the file to
    `// @vitest-environment happy-dom`. If that still fails, build a synthetic
    two-bone skinned box and assert against that instead, and ledger a ruling.
  - Assertions:
    - every id in `MUSCLE_IDS` has at least 20 vertices with weight > 0.5;
    - vertices weighted `glutes` have a mean bind-space forward coordinate below
      the pelvis bone's, and `quads` above the thigh bone's;
    - after `paint({glutes: 1}, 1)`, a glutes vertex is redder than a chest vertex.
- [ ] **Step 2: Run** `pnpm test src/lib/three`. Expected: FAIL.
- [ ] **Step 3: Implement `muscleZones.ts`** from the prototype
  (`scratchpad/3d/muscles.html`, the `muscleWeights` and `painter` functions),
  typed. Install `three` and add the asset, credits and config changes.
- [ ] **Step 4: Verify.**
  - `pnpm test` passes.
  - `pnpm build && rg -c 'mannequin.glb' dist/sw.js` gives ≥ 1.
  - `rg -l 'WebGLRenderer' dist/assets/index-*.js` gives no match: three.js isn't
    in the entry chunk yet.
- [ ] **Step 5: Commit** with the message `feat(web): mannequin model, muscle zones and offline caching`.

### Task 4: The 3D viewer in the app

**Files:**
- Create: `web/src/lib/three/mannequin.ts`: load the model once and cache it; pose
  the bones from `segmentDirs`; plant the figure; place the bell and props.
- Create: `web/src/components/Figure3D.svelte`
- Modify: `web/src/components/ExerciseVisual.svelte` (dynamic import,
  `moveFor(ex.id)`, WebGL check, fallback)
- Modify: `web/src/routes/Settings.svelte` (Credits line)
- Delete: `web/src/components/MoveFigure.svelte`, `web/src/lib/figure.ts`,
  `figure.test.ts`, `figure.sheet.test.ts`, and the 2D-only parts of `rig.ts`
  (`solve`, `place`, `bellAt`, `LEN`, `RADIUS`, `VIEW`, `FLOOR`, `JOINTS`, `BELL_R`)
  together with their tests.
- Create: `web/dev/sheet.html` + `web/dev/sheet.ts`, the contact-sheet page served
  by `vite` dev only (not a build input). It takes query params `ids=a,b,c`,
  `times=0,0.3,0.6`, `view=side|three`.
- Test: `web/src/lib/three/mannequin.test.ts`, `web/src/components/ExerciseVisual.test.ts`

**Interfaces:**
- Consumes: Task 2 `place3`, `moveFor`, `Move`; Task 3 `makePainter`; Task 1
  `segmentDirs`.
- Produces:
  - `loadMannequin(url = '/models/mannequin.glb'): Promise<Mannequin>`
  - `Mannequin.instance(): { root: THREE.Object3D; pose(m: Move, t: number, intensities: Record<string,number>, muscles: boolean): { effort: number; side: 0|1 } ; dispose(): void }`
  - `Figure3D.svelte` props: `{ move: Move; intensities: Record<string, number>; label: string }`

- [ ] **Step 1: Write the failing tests.**
  - **`mannequin.test.ts`:** after `pose(moveFor('kb-deadlift')!, t)`, the world
    direction of `thighl`→`calfl` matches `segmentDirs` for that pose, rotated by
    the model's facing, within 3°. The left ankle's world x and z are equal at
    t = 0 and at the bottom.
  - **`ExerciseVisual.test.ts`** (happy-dom):
    - with `HTMLCanvasElement.getContext` returning null, it renders `BodyMap` and
      no "Movement" chip;
    - with WebGL available, the "Movement" chip exists for every catalog exercise.
- [ ] **Step 2: Run** `pnpm test src/lib/three src/components`. Expected: FAIL.
- [ ] **Step 3: Implement `mannequin.ts` and `Figure3D.svelte`.**
  - Port the prototype `scratchpad/3d/interactive.html`, with the bone mapping
    from the `ue` MAP:
    - restore the rest pose each frame;
    - aim the pelvis, spine, neck, arms, legs and feet, keeping the foot at its own
      rest angle plus the pose delta;
    - plant the anchor bone;
    - drop the lowest vertex sample to the floor (every 8th body vertex, skinned on
      the CPU via `SkinnedMesh.getVertexPosition`).
  - Props: box and wall as `MeshStandardMaterial` boxes in `#3a4350`.
  - Controls: Front, Side, Back, Muscles and Play/Pause chips.
  - Rendering:
    - `IntersectionObserver` and `visibilitychange` pause the render loop;
    - `onDestroy` disposes the renderer, controls, geometries, materials and
      `renderer.forceContextLoss()`.
  - Canvas: `role="img"`, `aria-label="{label}: how the movement looks"`.
  - Status text while loading: "Loading the 3D figure…". On failure, call
    `onfail()` so the parent swaps to `BodyMap`.
  - Reduced motion: start paused at `peakTime(move)`.
  - Per-side moves show the note "Shows one side, then the other." The default
    camera is the three-quarter view from the working side, and it swings once
    when the side changes, unless the user has moved the camera.
  - `ExerciseVisual` keeps its Movement/Muscles chips, and "Muscles" still shows
    `BodyMap`.
  - Settings Credits line: exactly "Mannequin: GDQuest and contributors, CC-BY 4.0",
    linking to `https://github.com/gdquest-demos/godot-3d-mannequin`.
- [ ] **Step 4: Verify.**
  - `pnpm test && pnpm check` pass.
  - Drive the dev app with playwright-core and SwiftShader: open
    `#/library/kb-deadlift`, tap Side and Back, and screenshot each. Switch the
    workout player's exercises 20 times, and confirm no "Too many active WebGL
    contexts" console warning.
- [ ] **Step 5: Commit** with the message `feat(web): interactive 3D exercise figure replaces the 2D figure`.

### Tasks 5–12: Author each family

Each family task has the same steps:

1. Add the ids to an `AUTHORED` list in `moves.test.ts`, so the per-move tests run
   for them and fail because the moves are missing.
2. Run `pnpm test src/lib/moves.test.ts`. Expected: FAIL for the new ids.
3. Write the keyframes in `moves.ts` (or `moves/<family>.ts` once `moves.ts`
   passes about 400 lines, re-exported from `moves.ts`). Use the catalog's
   `steps`, `cues` and `mistakes` for form. Each frame has `effort`: 1 for the hard
   moment, 0 to 0.5 for rest positions.
4. Render the family's contact sheet at the side and three-quarter views
   (`web/dev/sheet.html` via the scratchpad capture script) and look at every
   image. Fix anything matching the spec's anti-goals:
   - rounded back on hinges;
   - knees caving;
   - feet sliding;
   - bell floating or in the floor;
   - limbs through the body.
5. Run `pnpm test`. Expected: PASS.
6. Commit with the message `feat(web): 3D animations for <family>`.

| Task | Family | Ids |
|---|---|---|
| 5 | Hinge | wall-hinge (wall prop), kb-deadlift-tempo (alias), two-hand-swing, one-arm-swing, hand-to-hand-swing (per-frame `bellHand`), kickstand-rdl, single-leg-rdl, one-arm-clean (ends in `rack`), kb-high-pull, glute-bridge, kb-glute-bridge |
| 6 | Squat and lunge | goblet-squat, goblet-squat-tempo (alias), goblet-squat-pause (alias with a hold), goblet-squat-hold (alias `holdAt`), bodyweight-squat, split-squat, goblet-reverse-lunge, rack-reverse-lunge, assisted-cossack, goblet-cossack (`thighOut` for the wide stance, `yaw`-free) |
| 7 | Push | half-kneeling-press, standing-press, clean-and-press, incline-push-up (box prop), push-up, close-grip-push-up, overhead-triceps-extension |
| 8 | Pull | supported-row (box prop), bent-over-row, renegade-row (two bells are not available: one bell, the other hand on the floor), kb-curl, kb-hammer-curl |
| 9 | Core | kb-dead-bug, plank, plank-pull-through, side-plank (`torsoRoll`) |
| 10 | Get-ups | tgu-to-elbow, half-get-up, turkish-get-up (`stack` bell throughout, `torsoRoll` and `yaw` through the sweep) |
| 11 | Carries | rack-carry (`rack`), overhead-carry (`stack`); suitcase-carry already exists |
| 12 | Mobility and conditioning | halo (`horns`, `twist`-free, the bell circles the head), around-the-world (per-frame `bellHand`), arm-circles, t-spine-rotation (side-lying, `twist`), step-jack (`thighOut`, `armOut`), mountain-climber. Then switch the coverage test from `it.todo` to a real test: every catalog id has a move. |

### Task 13: Finish

**Files:**
- Modify: `README.md` (the 3D figure, credits, and how to run the contact sheet)

- [ ] **Step 1:** `cd web && pnpm test && pnpm check && pnpm build && cd .. && go test ./...` all pass.
- [ ] **Step 2:** Check the built output.
  - `ls -la web/dist/assets | sort -k5 -n | tail`: the entry chunk is under
    200 KB, and three.js lives in a separate lazy chunk.
- [ ] **Step 3:** Commit with the message `docs: 3D exercise figure`.
