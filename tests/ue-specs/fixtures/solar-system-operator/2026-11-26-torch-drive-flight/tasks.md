# Spec Tasks

These are the tasks to be completed for the spec detailed in @docs/specs/2026-11-26-torch-drive-flight/spec.md

> Created: 2026-11-26
> Status: Complete

## Tasks

- [x] 1. Propulsion tiers and torch ship data
  - [x] 1.1 Write tests: engine tiers and derived Isp, rocket-equation reaction mass over an integrated Δv, crew g-limit checks, catalog validation of the new assets
  - [x] 1.2 Extend `EngineAsset`, `PropulsionSpec` and `ShipClassAsset` (exhaust velocity, max thrust, min throttle, tier, crew g-limit, reaction-mass capacity). As built: no separate reaction-mass field; the existing tank capacity (`PropellantCapacity`) holds reaction mass for every tier
  - [x] 1.3 Create the three torch engines and ship classes (cruise, standard, elite) through the Editor
  - [x] 1.4 Extend `ManeuverBudget` for continuous-thrust legs
  - [x] 1.5 Verify all tests pass
- [x] 2. Thrust-arc simulation
  - [x] 2.1 Research spike: compare profile shooting and ZEM/ZEV guidance on the reference trips; record the choice and why in doc 04
  - [x] 2.2 Write tests: reference-trip transit times within 2 % of the technical spec's table for all three tiers, arrival within 1 km and 1 m/s, identical results at 1× and maximum warp, bit-identical repeated runs, SOI crossings located along arcs
  - [x] 2.3 Implement the deterministic RK4 integrator with Hermite dense output and SOI root-finding
  - [x] 2.4 Implement `ThrustArcSegment` and the common segment shape in `TrajectoryPredictor`, execution by sampling, return to analytic coast
  - [x] 2.5 Implement the guidance chosen in 2.1 with arrival handover and torch exclusion zones
  - [x] 2.6 Warp stops at flip, handover and arrival; allow full warp during torch legs
  - [x] 2.7 Verify all tests pass
- [x] 3. Torch transfer planner and UI
  - [x] 3.1 Write tests: planner modes (fastest, cheapest within deadline, balanced), flags, time-sliced recompute budget, panel formatting (km/s, AU, days, g)
  - [x] 3.2 Add the `TorchLeg` plan element and time-sliced resolution
  - [x] 3.3 Torch section in the maneuver panel; timeline phase bars with the flip
  - [x] 3.4 Map drawing: thrust-arc polylines, flip marker, arrival ghost, daily speed labels
  - [x] 3.5 Flight view: throttle-scaled plume, g-meter, flip slew with the drive off
  - [x] 3.6 Verify all tests pass
- [x] 4. The wider system
  - [x] 4.1 Write tests: new body assets validate, derived SOIs and periods match doc 03 values, stations have exclusion zones
  - [x] 4.2 Create Mercury, Venus, Ceres, Vesta, the Jupiter and Saturn systems and the four stations through the Editor
  - [x] 4.3 Verify map rendering and picking at system scale (0.3 to 10 AU); add a system-zoom render tier only if needed
  - [x] 4.4 Verify all tests pass
- [x] 5. Scenario S3 and documentation
  - [x] 5.1 Write a PlayMode test for S3 end to end (plan, burn, flip, brake, handover, dock, payout)
  - [x] 5.2 Implement the S3 start and its contract
  - [x] 5.3 Feel pass and captures (departure, flip, braking into Jupiter's system, docking at Ganymede Yard)
  - [x] 5.4 Update docs 00, 02, 03, 04, 05, 06 and 07
  - [x] 5.5 Verify all EditMode and PlayMode tests pass
- [x] 6. QA fixes (2026-11-27)
  - [x] 6.1 Planner: an unarmed leg whose departure came within 120 s resolves again once instead of restarting every frame (`TorchPlannerUiTests`)
  - [x] 6.2 Finite burns of torch ships held to the crew limit (`ShipPropulsionState.BurnEngine`): the Runner and Lance fly separation and "Rendezvous & dock" burns (`TorchStationDepartureTests`)
  - [x] 6.3 EXECUTE PLAN arms the separation node ahead of a leg locked in a station's zone; flag text and the S3 briefing say how to leave the zone; either push direction works
  - [x] 6.4 The leg's deadline starts at the active contract's; `MissesDeadline` in every mode
  - [x] 6.5 One Δv unit per panel and gauge (km/s for torch ships); target header keeps "Operator Tug" whole; torch map labels never overlap; closest-approach speed in a station's rotating frame
  - [x] 6.6 Deliverable 1 from the Earth station for all three tiers, flown at 1x and maximum warp; S3 hand-over checked in the yard's rotating frame
