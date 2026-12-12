# Spec Tasks

These are the tasks to be completed for the spec detailed in @docs/specs/2026-11-26-rendezvous-and-docking/spec.md

> Created: 2026-11-26
> Status: Complete

## Tasks

- [x] 1. Docking data and proximity operations (simulation)
  - [x] 1.1 Write tests: port data and catalog validation, `RendezvousSettings` defaults, `ProximityOperations` state changes (hand-over under 5 km, back to conic above 20 km), CW closed loop from 10 km arriving within 1 m (DOCK-2), assist capture within the 05 criteria, manual refusal above 0.3 m/s closing, attached drift under 1 mm per orbit at 10⁶× (DOCK-4), undock to an independent orbit, bit-identical repeated runs
  - [x] 1.2 Add docking ports to massless station `CelestialBodyAsset`s and the ship port to `ShipClassAsset`; give the Earth station its +V-bar port through the Editor; extend catalog validation
  - [x] 1.3 Add `RendezvousSettings` with the doc 05 thresholds
  - [x] 1.4 Implement `ProximityOperations` (`ISimSystem`, `IWarpLimiter`): terminal approach, hold point, proximity with assist or manual RCS, docked
  - [x] 1.5 Implement attaching, undocking and `DockingCompleted`; free propellant top-up and toast in the game layer
  - [x] 1.6 Verify all tests pass
- [x] 2. Rendezvous chain and closest approach
  - [x] 2.1 Write tests: `RendezvousPlanner` cases (co-orbital to phasing, other orbit to Hohmann, no window to Lambert, plane match only above 10 m/s), failure statuses, closest approach within 0.1 % of a brute-force minimum (DOCK-1), warp stop at the 5 km hand-over
  - [x] 2.2 Implement `RendezvousPlanner`
  - [x] 2.3 Apply the chain through `ManeuverEditor` with the preset refusal path (note and toast)
  - [x] 2.4 Compute closest approach on plan change and draw the map markers
  - [x] 2.5 Add the hand-over and hold-point warp stops and HUD prompts
  - [x] 2.6 Verify all tests pass
- [x] 3. Planning presets from play-testing
  - [x] 3.1 Write tests: escape to parent from low lunar orbit (exit retrograde, Earth periapsis at the parking altitude), chained Hohmann Moon to Mars (nodes and window), correct course within 25 km of the aim periapsis, refusals and their notes
  - [x] 3.2 Implement escape to parent with per-body parking altitude data
  - [x] 3.3 Implement the chained Hohmann from a moon to a planet of the same star
  - [x] 3.4 Implement correct course (Lambert seed, secant refinement on the patched prediction)
  - [x] 3.5 Add the menu entries and approximation notes to `PresetLabels` (PLAN-2)
  - [x] 3.6 Verify all tests pass
- [x] 4. HUD pass and docking UI
  - [x] 4.1 Write PlayMode tests: fuel meter values and the alert state, every mouse path in the controls audit, the map context menu, the docking checklist naming failing checks (DOCK-3)
  - [x] 4.2 Build the fuel meter
  - [x] 4.3 Add the view toggle button in the time-warp bar and the focus controls (double-click, Focus, ‹ ›)
  - [x] 4.4 Add the map context menu on stations and "Rendezvous & dock" in the target info panel and preset list
  - [x] 4.5 Build the docking panel with Begin approach, Dock (assist), Abort and Undock (B, Backspace, U) and wire manual RCS input
  - [x] 4.6 Add the docking camera framing and the station port marker
  - [x] 4.7 Verify all tests pass
- [x] 5. Scenario S1 end to end and documentation
  - [x] 5.1 Write a PlayMode test for S1 with mouse paths only: rendezvous chain, warp, approach, assist docking, top-up toast, autosave written
  - [x] 5.2 Feel pass for the approach and contact (camera, contact cue, docking sound) per the craft-game-floors game-feel and game-audio references
  - [x] 5.3 Update docs 02, 04, 05, 06, 07 and the docs README per the technical spec
  - [x] 5.4 Verify all EditMode and PlayMode tests pass
- [x] 6. Play-test QA fixes
  - [x] 6.1 Write tests: an assist engaged 0.45 m out with a 0.34 m lateral offset never puts the port behind the face and backs off; a manual 0.1 m/s contact with a lateral offset inside tolerance docks; thrusting into the face after a refusal stays outside; no hand-over prompt after undocking; the chain aims at the standoff on the arrival side; the closest approach is labelled at the velocity match; "Correct course" on course; the runtime tooltip on hover; the condensed controls hint
  - [x] 6.2 Contact as one zone (`TooFar` masked at contact), a solid port face after a refusal, back-off after an assist refusal, signed axial distance in the assist and the docking panel, `LastRefusal` cleared on re-engage, docking and undocking
  - [x] 6.3 Aim the rendezvous chain at the hold point's V-bar standoff; stop the closest-approach search at the hand-over range and hide the markers in proximity operations
  - [x] 6.4 No hand-over prompt after undocking; neutral ON COURSE note and toast for "Correct course"; "Circularise" in the UI copy
  - [x] 6.5 Runtime HUD tooltips (`HudTooltipController`) and the condensed controls hint at 1280×720
  - [x] 6.6 Update docs 01, 04, 05 and 06; verify all EditMode and PlayMode tests pass
