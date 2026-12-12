# Spec Tasks

These are the tasks to be completed for the spec detailed in @docs/specs/2026-11-27-proof-of-concept-hardening/spec.md

> Created: 2026-11-27
> Status: Complete (2026-12-10; the owner signed off the final build)

## Tasks

- [x] 1. Look fixes and the visual scorecard
  - [x] 1.1 Write tests: map-role hue separation (≥ 45° or ΔE2000 ≥ 25 for roles drawn together), flight view at the S1 start is not a blank frame (luminance variance), emissive line roles above the bloom threshold and context orbits below it
  - [x] 1.2 Move `Palette.Encounter`, regenerate the Palette USS and update the art bible in doc 00
  - [x] 1.3 Add the starfield to the flight view
  - [x] 1.4 Set the default flight framing (parent limb or the target station in view)
  - [x] 1.5 Restore bloom on the emissive line roles in `OrbitLineStyle`
  - [x] 1.6 Run the scorecard on the five captures with the palette scan, fix every axis below 3, run one more fix pass, record the board in doc 07 and the captures in `docs/attachments/m7/`
  - [x] 1.7 Verify all tests pass
  - [x] 1.8 QA fix pass: emissive lines at peak 1.7 on a wider core with the halo measured on the rendered frame (PlayMode `GameSceneBloomTests`); three-quarter framing beside the target station; other body orbits and SOI rings hidden in flight view; map labels clear of the HUD panels and the node handles (PlayMode test at 1280x720); the closest-approach marker hidden during a torch leg; the board re-recorded
- [x] 2. Audio mixer and volume
  - [x] 2.1 Write tests: Music and SFX groups exist with exposed `MusicVol` and `SFXVol`, every cue routes to SFX, slider to decibel mapping, volumes persist and apply at boot, music ducks during burns
  - [x] 2.2 Rebuild or validate `GameMixer.mixer` through the Editor API
  - [x] 2.3 Add the placeholder ambient loop on Music
  - [x] 2.4 Add the Music and Effects sliders to the pause menu with persistence
  - [x] 2.5 Verify all tests pass
  - [x] 2.6 QA fix pass: torch legs duck the music and run the engine loop and cues while the drive fires (`GameSceneAudioTests`)
- [x] 3. Performance and robustness
  - [x] 3.1 Write tests: zero errors and obsolete warnings through the key steps of S1, S2 and S3 (`LogAssert.NoUnexpectedReceived`), NaN input never reaches a Transform, steady-state GC allocation of 0 B per frame at S2's busiest moment
  - [x] 3.2 Capture the profiler at S2's busiest moment and on an S3 torch leg at maximum warp; fix every failing budget until it passes; record the numbers in doc 07
  - [x] 3.3 Audit and fix the NaN guards in every view that writes a Transform
  - [x] 3.4 Turn on documentation warnings in the Simulation assembly with CS1591 as an error and add the missing XML docs
  - [x] 3.5 Verify all tests pass
  - [x] 3.6 QA fix pass: the two re-samples of a torch split step on separate frames, torch pieces at most 384 points with no per-frame nearest-point scan (orbit visuals on the S3 leg at 10⁶× from about 0.4 to 0.23 ms); the measured range in doc 07
- [x] 4. Housekeeping and standalone builds
  - [x] 4.1 Write tests or checks: project names and bundle id, build scene list holds only `Game.unity`, collab-proxy absent from the manifest, the doc link and doc-code checks pass
  - [x] 4.2 Set the product name, company name (usualexpat) and bundle id; fix `templateDefaultScene` and the build scene list
  - [x] 4.3 Remove `com.unity.collab-proxy` through the package commands
  - [x] 4.4 Trim doc 04 under 2 500 lines; reconcile the Mars preset figures in docs 02 and 04; fix the `Palette.cs` path in doc 00
  - [x] 4.5 Make the macOS (Apple silicon) development and release builds and smoke-test each from the command line
  - [x] 4.6 Add the planned "Release preparation" row to doc 07
  - [x] 4.7 Verify all tests pass
  - [x] 4.8 QA fix pass: `-smoke-input` drives the player smoke test by mouse and keyboard (both builds pass); the doc-code check finds doc 04's source files from its pointers in the repository; `UnityConnectSettings` reverted; doc nits (Encounter reason, spelling, statuses, test excerpts, slider note)
- [x] 5. Owner play-test checkpoint and final fix pass
  - [x] 5.1 Hand the owner the release build path and the play-test sheet (S1, S2, S3 goals, controls, saves, what to note); wait for their notes
  - [x] 5.2 Record the notes verbatim in `playtest-notes.md` and add each as a subtask below with its severity
  - [x] 5.3 Fix every blocker and major note with a test where one applies; fix minors or move them to the Phase 2 list in doc 07 with the owner's agreement
  - [x] 5.4 Rebuild and re-smoke-test the release build
  - [x] 5.5 Tick doc 02's definition of done with evidence links; mark M7 and phase 1 done in doc 07
  - [x] 5.6 Verify all EditMode and PlayMode tests pass
