# Spec Tasks

These are the tasks to be completed for the spec detailed in @docs/specs/2026-11-29-seamless-map-flight-zoom/spec.md

> Created: 2026-11-29
> Status: Complete (2026-12-03)

## Tasks

- [x] 1. One zoom range and the blend zone
  - [x] 1.1 Write EditMode tests: zone mapping from a distance in metres, the 5 km and 3.5 km hysteresis, the log-space glide, the up-vector slerp on the zone fraction, the orbit-angle conversion between the flight and map rigs
  - [x] 1.2 Give `CameraRig` one logical zoom distance for the player's ship; drive both rigs from it; raise the flight rig's bound to 10 km and lower the map rig's bound for the ship to 2 km
  - [x] 1.3 Implement the blend: line and marker strength, ship model and icon fades, world-up slerp, continuous direction at the handover
  - [x] 1.4 Fire `ViewModeChanged` once at the hysteresis point so input, HUD, picking and panels switch together
  - [x] 1.5 Keep other foci, the high-warp pivot and the above-100× rule clamped as specified
  - [x] 1.6 Write PlayMode tests: wheel alone from flight to map and back in S1 with frame-to-frame direction under 2° and ship screen motion under 2 % of the height, one mode change per crossing, zooming in on a body never enters flight view
  - [x] 1.7 Verify all tests pass
- [x] 2. Animated switches
  - [x] 2.1 Write tests: M and the MAP/FLIGHT button glide in 0.6 s real time (also paused), map-to-flight refocuses the ship first, the wheel cancels a glide, the high-warp switch glides both ways with VIEW-6 rules unchanged, leaving the docking view returns to the remembered flight distance
  - [x] 2.2 Implement the zoom glide with distance and orientation targets
  - [x] 2.3 Route M, the button and `FlightViewAutoSwitch` through the glide
  - [x] 2.4 Verify all tests pass
- [x] 3. Map aids in flight view
  - [x] 3.1 Write tests: the ship's orbit and plan at full strength in flight view, other orbits fading in across the blend, a node added by right-click tap and dragged in flight view changes the plan, wheel over a handle nudges instead of zooming, markers and labels present and clear of the ship, clicking a label opens its info panel without moving the camera
  - [x] 3.2 Move the planner actions into a shared planner action map enabled in both views
  - [x] 3.3 Show the map HUD layers (Ap, Pe, encounter, SOI change, closest approach, labels) in flight view with the map's declutter
  - [x] 3.4 Implement selection without refocusing in flight view, and double-click as the animated switch
  - [x] 3.5 Verify all tests pass
- [x] 4. Target readout
  - [x] 4.1 Write tests: range, closing speed sign and colour role, time and distance of closest approach match the simulation, hidden in the docking view, off-screen edge arrow placement, no per-refresh allocations
  - [x] 4.2 Build the readout element and its 10 Hz presenter
  - [x] 4.3 Build the off-screen target arrow
  - [x] 4.4 Verify all tests pass
- [x] 5. Performance, captures and documentation
  - [x] 5.1 Profile the flight, blend and map zones against VIEW-5 (0.5 ms orbit visuals, 60 fps, no per-frame GC) and fix any failing budget
  - [x] 5.2 Re-score the five M7 scorecard frames plus a mid-blend frame; fix any axis below 3
  - [x] 5.3 Update docs 01, 02 (VIEW-7, VIEW-8, VIEW-6 glide), 06, 07 (MV row) and the docs README
  - [x] 5.4 Verify all EditMode and PlayMode tests pass
- [x] 6. QA fix pass (2026-12-03, 07 "MV record")
  - [x] 6.1 The ship's orbit line through the ship in flight view: map near plane to 1 m near the ship, the current conic drawn around the craft; PlayMode check within 3 px at 45 m and 1.5 km
  - [x] 6.2 Rate-limited horizon roll across the blend zone and in every glide; roll per frame checked in the seamless zoom and glide PlayMode tests
  - [x] 6.3 Nodes from the default flight framing: picking at the drawn time, the gizmo layer above the panels; PlayMode add-and-drag without moving the camera
  - [x] 6.4 Target readout: the next closest approach (searched again once passed, earliest of near-equal minima) and the docking panel's port-to-port range in proximity operations
  - [x] 6.5 Names and markers behind a body hidden
  - [x] 6.6 VIEW-7 above 100× when pivoted, a 1 000× PlayMode case, the glide finishing before the pivot
  - [x] 6.7 A restart restores the scene's flight distance; the docking view waits for M's glide
  - [x] 6.8 Docs 01, 02, 04, 05, 06 and 07 updated
  - [x] 6.9 Verify all EditMode and PlayMode tests pass
