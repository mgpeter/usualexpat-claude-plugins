# Spec Tasks

> Created: 2026-12-11
> Status: Complete (approved by the owner 2026-12-11; implemented 2026-12-11; QA fixes 2026-12-11)

## Tasks

- [x] 1. Release check and graded pay (simulation)
  - [x] 1.1 Write EditMode tests for `RepositioningCheck.Measure`, the axis scores, the pay factor, the precision bonus, every refusal reason and `ContractBoard.Release` paying and logging the graded amount
  - [x] 1.2 Add `RepositioningErrors` and `Measure`; reimplement `Evaluate` on it
  - [x] 1.3 Add the acceptance-band, minimum-pay, precision and RCS-suggest fields to `EconomySettings` and `EconomySettingsAsset`, set through the Editor
  - [x] 1.4 Add `RepositioningGrade`; make `ContractBoard.Release` complete at the graded pay and reputation, with the factor in the ledger and the log
  - [x] 1.5 Verify all tests pass
- [x] 2. Target and gap (UI)
  - [x] 2.1 Write tests for the rounded-up error formatting, the checklist rows against `Measure`, the RELEASE label and tooltip, the release of the Current contract and toast dedupe (EditMode), and the ghost line and checklist in a career (PlayMode)
  - [x] 2.2 Append `OrbitLineRole.RepositionTarget` and the `OrbitRepositionTarget` Palette role; draw the ghost orbit and its "Release orbit" label for every active repositioning contract
  - [x] 2.3 Add the release checklist (now and after plan) to the contract panel, refreshed on change at most 10 times a second without per-frame allocation
  - [x] 2.4 Show the graded pay on RELEASE PAYLOAD, enable it inside the acceptance band, list every reason in its tooltip and release the Current contract
  - [x] 2.5 Rewrite the refusal toast with every axis and rounded-up digits; make `NotificationToastController` restart a matching visible toast instead of stacking it
  - [x] 2.6 Verify all tests pass and check the panel and ghost line in Play mode
- [x] 3. Reach and trim presets
  - [x] 3.1 Write EditMode tests for `ContractOrbitPlanner` (raise, lower, plane-only, combined, about Earth, the Moon and Mars; trim plans; skipped steps; already in band) and the new `PresetOutcome` values
  - [x] 3.2 Add `ContractOrbitPlanner` (plane change at the higher node, Hohmann, circularise; trim mode)
  - [x] 3.3 Append `ReachContractOrbit` and `TrimToContractOrbit` to `ManeuverPreset`, wire them into `ManeuverEditor` and the maneuver panel without needing a selected body
  - [x] 3.4 Refine both presets on finite burns with the Broyden scheme, with the fallback toast and the RCS-trim note
  - [x] 3.5 PlayMode: Reach from the Earth station, arm, fly at the capped warp and land inside the full-pay band or one trim of it; apply time within 100 ms
  - [x] 3.6 Verify all tests pass
- [x] 4. RCS trim mode
  - [x] 4.1 Write tests for trim propagation, gas accounting and determinism (EditMode) and for entering, using and leaving the mode (PlayMode)
  - [x] 4.2 Add the `RcsTrim` input mode, the rebindable `Flight/RcsTrim` action (settings Controls page, `KeyNames`) and its entry and exit rules
  - [x] 4.3 Apply orbital-frame RCS Δv per sim step with rocket-equation gas use; block saves while thrusting
  - [x] 4.4 Add the RCS TRIM chip, the trim Δv figure, the puffs and hiss; stop on RCS EMPTY
  - [x] 4.5 PlayMode: RCS trim turns a 0.3 % orbit-size row green; verify all tests pass
- [x] 5. Verification and docs
  - [x] 5.1 PlayMode end to end from New career: accept a repositioning offer, Reach, fly, trim, release at 100 % or more; no per-frame allocation with the panel open
  - [x] 5.2 Captures into `docs/attachments/repositioning/` (ghost line and checklist, graded RELEASE, RCS trim)
  - [x] 5.3 Update docs 01, 02, 04, 05, 08, 07 and the docs README as listed in the technical spec section 8
  - [x] 5.4 Full EditMode and PlayMode suites green, console clean, release smoke tests still pass
- [x] 6. QA fixes (2026-12-11)
  - [x] 6.1 RCS trim keeps a docking reserve (`RendezvousSettings.RcsTrimReserveFraction`, 70 kg of the tug's 400 kg): pushes stop there with a toast, the panel shows "RCS RESERVE · kept for docking" and the trim Δv left above it, and entry is refused at the reserve or with an empty tank (`RcsTrimBlock.AtRcsReserve`, before the coasting rule); EditMode `RcsTrimDriveTests` and `RcsTrimGameTests`, PlayMode `GameSceneRcsTrimTests`
  - [x] 6.2 `FrameAllocationProbe` counts the "GC.Alloc" profiler marker with a self-check (`GC.GetAllocatedBytesForCurrentThread` reads 0 in the Editor); the trim, panel and ghost line paths are held to `Is.Not.AllocatingGCMemory()`
  - [x] 6.3 The Trim preset's RCS note is sized by the Δv to 90 % of each tolerance outside the band (`ContractOrbitGoal.DeltaVIntoBand`) against the RCS Δv above the reserve; Deliverable 3 reads "0.3 % outside the full-pay band (1.3 % off)"
  - [x] 6.4 Trim re-plans only the axes outside the full-pay band, in plane as well as out of it (`ContractOrbitPlanner`); `ContractOrbitPlannerTests`
  - [x] 6.5 The precision bonus is counted in the balancing run (doc 08); median 11, 90th percentile 12
  - [x] 6.6 The ghost label sits beside the ship inside the 0.5° plane tolerance (`ReleaseOrbitController.LabelAnomaly`)
  - [x] 6.7 RCS TRIM OFF toasts use the Encounter role; "the Moon" in every sentence (`ProseNames`), and "Orbit the Moon first" for a preset about another body
  - [x] 6.8 The release checklist's title names the job when it is not the Current contract ("RELEASE CHECK · 340 km at 9.6°")
  - [x] 6.9 Errors under a tenth of the last shown place read as zero; an error over a limit is still never shown as the limit
  - [x] 6.10 The trim key legend at 12 px in hull ceramic; doc 01's `RefreshRelease` and `RefreshTrim` listings copied from the code
  - [x] 6.11 Full EditMode and PlayMode suites green, console clean, Play mode re-checked
