# Spec Tasks

These are the tasks to be completed for the spec detailed in @docs/specs/2026-11-27-porkchop-transfer-planner/spec.md

> Created: 2026-11-27
> Status: Complete (2026-12-10)
>
> Ticks: a build or test-writing subtask is ticked once it is written and compiles under the project's own compiler settings; a "Verify all tests pass" subtask only after the full EditMode and PlayMode suites have passed in the Unity Editor on the current code (done 2026-12-10, see 5.3).

## Tasks

- [x] 1. Porkchop computation
  - [x] 1.1 Write tests: the Burst-compatible Lambert kernel agrees with the managed API to 1e-9 relative on 1 000 random cells, the existing Lambert tests still pass, the minimum total-Δv cell for Earth to Mars matches `TransferWindowFinder` within 2 % and 5 days, near-180° cells are marked invalid, departure and capture Δv formulas
  - [x] 1.2 Add `com.unity.burst` and `com.unity.collections` through the package commands
  - [x] 1.3 Move the Lambert core into a Burst-compatible static kernel used by both the managed API and the job
  - [x] 1.4 Create the `OrbitalOperator.Simulation.Jobs` assembly with the grid job and the per-column and per-arrival ephemeris arrays
  - [x] 1.5 Schedule and poll the job without blocking frames; region recompute for zoom; measure the 1 s budget
  - [x] 1.6 Verify all tests pass
- [x] 2. The chart
  - [x] 2.1 Write PlayMode tests: the panel opens from the target panel, preset list and context menu; metric toggle; hover read-out values; usable-Δv contour position; zoom and reset; no per-frame allocations while idle
  - [x] 2.2 Build the panel and the heat-map texture with the Palette ramp
  - [x] 2.3 Draw the contours (usable Δv, time-of-flight lines) and the Hohmann reference marker
  - [x] 2.4 Add hover, zoom, pan, reset and the capture altitude field
  - [x] 2.5 Verify all tests pass
- [x] 3. Plan from a cell
  - [x] 3.1 Write tests: clicking a cell creates departure and capture nodes, the flown result arrives at Mars within 50 km of the chosen periapsis, refinement failure is refused with its reason, a departure from the Moon plans the escape chain first, undo and delete behave as for presets
  - [x] 3.2 Implement `ManeuverPreset.TransferFromChart` with seeding from the cell and secant refinement on the patched prediction
  - [x] 3.3 Add the capture node at the predicted periapsis and mark the picked cell on the chart
  - [x] 3.4 Verify all tests pass
- [x] 4. Torch variant
  - [x] 4.1 Write tests: the torch chart's cell values match the torch planner's cheapest-within-deadline result, time slicing stays within 2 ms per frame and the whole chart within 10 s, fusion-fuel limits are hatched, contract deadlines are drawn, clicking plans the leg with the hovered transit time
  - [x] 4.2 Implement the time-sliced coarse-to-fine torch grid
  - [x] 4.3 Draw reaction mass, its contour, fusion-fuel hatching and deadline lines
  - [x] 4.4 Plan the torch leg from a cell
  - [x] 4.5 Verify all tests pass
- [x] 5. Documentation and verification
  - [x] 5.1 Capture the chart for Earth to Mars (tug) and Earth to Jupiter (torch) in Play mode
  - [x] 5.2 Update docs 01, 02, 04, 05 (answer the open question), 07 and the docs README
  - [x] 5.3 Verify all EditMode and PlayMode tests pass
