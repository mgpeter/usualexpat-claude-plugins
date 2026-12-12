# Spec Tasks

> Created: 2026-12-11
> Status: Complete (approved by the owner 2026-12-11; implemented 2026-12-11)

## Tasks

- [x] 1. Hull data and geometry (simulation)
  - [x] 1.1 Write EditMode tests for `StationHull` (bounding radius, capsule-to-box signed distance and normal for face, edge and corner cases, `IsInCorridor`), `ShipHull` (capsule from the port and aft extent, bounding radius) and the asset validation rules (port on a box face, keep-out margins, hold point outside the bubble)
  - [x] 1.2 Add `StationHull` and `ShipHull` in `Simulation/Maneuvers`, allocation-free
  - [x] 1.3 Add `_hullBoxes`, `_keepOutRadius`, `_corridorHalfAngleDeg` and `_corridorBaseRadius` to `CelestialBodyAsset`, and `_hullRadius` and `_hullAftExtent` to `ShipClassAsset`, with validation
  - [x] 1.4 Set the default boxes on all ten station assets and the measured hull values on the four ship classes through the Editor
  - [x] 1.5 Add the dev-overlay hull-box draw; check the boxes against `StationView.prefab` in a docking-view screenshot
  - [x] 1.6 Verify all tests pass
- [x] 2. Soft hull contact and the parent surface
  - [x] 2.1 Write EditMode tests: RCS flight into the truss, an array and a module stops at the hull and slides under sideways thrust; no pass-through at 10x; determinism across frame sequences (SIM-5, SIM-6); conic-mode contact prediction against a brute-force sampled reference; takeover at the contact time with a burn cut and the plan disarmed; `HullContact` once per episode; the port face still latches; RCS flight into the parent body is an impact
  - [x] 2.2 Apply the soft contact in `ProximityOperations.AfterSubstep` for every station about the parent, with the port-face exemption
  - [x] 2.3 Add the conic-mode contact search (bounding-sphere entry, then 0.5 m sampling and bisection) on conic, plan or station change, and the hull check at finite-burn and thrust-arc steps
  - [x] 2.4 Take the ship over at contact (retarget, `Hold` with `ProximityControl.None`, burn cut) and append `SimNotificationKind.HullContact`
  - [x] 2.5 Add the parent-surface impact to `AfterSubstep`
  - [x] 2.6 Verify all tests pass
- [x] 3. Approach around the station
  - [x] 3.1 Write EditMode tests for `ApproachPathCheck` (clear, breaching, corridor-exempt legs) and for `BeginApproach` from far-side standoffs at the Earth station (+V-bar port) and the Phobos Depot (-V-bar port), from an H-bar offset and from 5 km: the route never breaches the bubble outside the corridor, arrives within the DOCK-2 accuracy and costs at most 2 m/s more than the near side; `ApproachBlocked` when no candidate is clear
  - [x] 3.2 Add `ApproachPathCheck` and the fly-around settings to `RendezvousSettings`
  - [x] 3.3 Plan the fly-around in `BeginApproach` and extend the staged flight to two legs, with re-checks at every re-solve
  - [x] 3.4 Add the route mode to the assist and the back-off (radial out, great-circle arc, carrot pursuit, hand-over to corridor guidance), with tests for the far-side assist RCS budget (under 60 kg extra)
  - [x] 3.5 Add the `ApproachBlocked` panel note and toast; update the `RendezvousPlanner` comment on the near-side standoff
  - [x] 3.6 Verify all tests pass
- [x] 4. Warnings, clearance and feel
  - [x] 4.1 Write tests for the predicted contact on a conic and in RCS free drift, the `CollisionCourse` notification and the warp stop 60 s ahead (EditMode), and for the CLEARANCE row, the KEEP-OUT and HULL CONTACT chips, the toast text and dedupe (PlayMode)
  - [x] 4.2 Expose `PredictedContactTime` and `PredictedContactStation`; append `SimNotificationKind.CollisionCourse`; add the stop to `NextStopTime`
  - [x] 4.3 Add the PATH CROSSES STATION and HULL CONTACT toasts, the CLEARANCE row and the chips to the docking panel, and CLEARANCE in the flight-view target readout within 500 m
  - [x] 4.4 Add the scrape impulse to `DockingContactFeel` and the hull-contact cue to `GameAudio`
  - [x] 4.5 Verify all tests pass
- [x] 5. Approach path, keep-out view, verification and docs
  - [x] 5.1 Write PlayMode tests: the path line shows the fly-around before the first burn; the bubble shows within 2 km and turns to the alert role inside it outside the corridor; no per-frame allocation with both shown
  - [x] 5.2 Add `ApproachPathView` and the keep-out bubble to the flight and docking views
  - [x] 5.3 PlayMode end to end: a far-side approach and docking at the Earth station and the Phobos Depot with at least 10 m of clearance throughout; manual RCS into the truss; a drift into the station with the warp stop; the prologue's chapter 4 still passes
  - [x] 5.4 Captures into `docs/attachments/station-hulls/` (fly-around path, keep-out bubble, clearance and hull contact)
  - [x] 5.5 Update docs 05, 01 and 02 (DOCK-6 to DOCK-9), the README spec table and the roadmap
- [x] 6. QA fixes (2026-12-11)
  - [x] 6.1 Hold the hold-point attitude for free: the docking view gives the attitude director a goal that turns with the station's LVLH frame (`ShipAttitudeDirector.SetTrackingOverride`), so the model tracks it like prograde; PlayMode test: 60 s at 1x and 10 real seconds at 50x at the hold point cost under 0.5 kg; the far-side dockings log their RCS use (doc 05)
  - [x] 6.2 Keep PATH CROSSES STATION up while `PredictedContactTime` stands, its countdown refreshed about once a real second and taken down when the prediction ends; the collision-warning PlayMode test checks it 10 real seconds after it fires
  - [x] 6.3 Take the ship over at the bounding sphere's contact with its velocity kept and raise `HullContact` (toast, cue, knock) only when the capsule touches; outside RCS flight measure CLEARANCE as the capsule gap with the attitude a takeover would give, so it does not jump
  - [x] 6.4 CLOSING beside CLEARANCE in the flight-view readout is the rate the clearance shrinks (`ProximityOperations.ClearanceRate`)
  - [x] 6.5 In RCS flight measure CLEARANCE at the last substep, so a ship pressed against the hull never reads inside it; the truss test holds every frame to -0.01 m
  - [x] 6.6 Name the direction in the separation-burn hint ("straight out from the port")
  - [x] 6.7 Keep-out bubble in the alert role at 30 % alpha (was 60 %)
  - [x] 6.8 `ProjectSettings.asset` left clean; `PlayerBuilds.Build` puts the preloaded assets back after a build
  - [x] 6.9 Burn readout Δv with one decimal below 10 m/s, as the planner shows it
  - [x] 6.10 Doc 03's `CelestialBodyAsset` block backfilled (`_prices`, `_careerOnly`, `SemiMajorAxis`)
  - [x] 6.11 Verify all tests pass and re-check in Play mode
