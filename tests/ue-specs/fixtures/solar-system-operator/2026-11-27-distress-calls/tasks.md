# Spec Tasks

These are the tasks to be completed for the spec detailed in @docs/specs/2026-11-27-distress-calls/spec.md

> Created: 2026-11-27
> Status: Ready for Implementation (Phase 2, after the NPC traffic spec)

## Tasks

- [ ] 1. Call generation and broadcast
  - [ ] 1.1 Write tests: seeded generation frequency (about one reachable call per 21 days), the reachability estimate, about 25 % beyond reach, location and party faction rules, the broadcast warp stop to 1×, the card lapsing after 2 hours, accepting creates a `Distress` contract and sets the target, at most one active distress contract, determinism at 1× and maximum warp
  - [ ] 1.2 Add `DistressSettings` and the call kinds' data through the Editor
  - [ ] 1.3 Implement `DistressService` with generation, reachability and the broadcast stop
  - [ ] 1.4 Build the call card (Accept, Ignore, Set target) and its toast
  - [ ] 1.5 Verify all tests pass
- [ ] 2. Tumbling derelicts
  - [ ] 2.1 Write tests: analytic spin (axis, rate, phase at an epoch) warp-invariant, the generator's feasibility cap (ω²r at most half the RCS acceleration), the relative-rate check and "ROTATION NOT MATCHED", match-rotation mode, the assist following a 1.5°/s port and refusing above 2°/s, a manual-RCS docking at 4°/s in a scripted test, the hold point on the spin axis
  - [ ] 2.2 Add the spinning target state and the rotating port pose
  - [ ] 2.3 Extend `DockingEvaluator` with the rotating frame and the relative-rate check
  - [ ] 2.4 Add match rotation to `KinematicAttitude` and the docking panel (button and R)
  - [ ] 2.5 Make `ProximityGuidance` follow a rotating port up to 2°/s and refuse faster tumbles
  - [ ] 2.6 Verify all tests pass
- [ ] 3. Dead in space, crew rescue and decaying orbit
  - [ ] 3.1 Write tests: propellant transfer amounts and compatibility, mass and Δv after transfer, pay by amount, the NPC party resuming its leg; crew taken aboard as cargo, delivery pay decay after 5 days, failure at the life-support deadline; scripted periapsis decay per pass, re-entry below the interface altitude, completion by docking or a 10-minute hold, the planner's "ATMOSPHERE" flag
  - [ ] 3.2 Implement propellant transfer in the docking panel
  - [ ] 3.3 Implement crew rescue and delivery
  - [ ] 3.4 Implement the decaying-orbit schedule, interface altitudes as body data and the planner flag
  - [ ] 3.5 Verify all tests pass
- [ ] 4. Rewards, salvage and Guild standing
  - [ ] 4.1 Write tests: pay formula and faction standing gains, salvage loading with the hold choice and selling at stations, Guild standing changes (answer, ignore a reachable call, fail) and its effects (pay +20 % and +40 %, one fewer board offer below −10), the ship info panel showing Guild standing
  - [ ] 4.2 Implement salvage items and selling in the station services panel
  - [ ] 4.3 Implement the Guild standing track and its effects
  - [ ] 4.4 Verify all tests pass
- [ ] 5. Persistence, end-to-end play and documentation
  - [ ] 5.1 Write tests: save round trip of pending and active calls, spin state, decay schedule, Guild standing and salvage; migration from the previous save version on a fixture
  - [ ] 5.2 Write PlayMode tests: each of the four kinds end to end from broadcast to payout
  - [ ] 5.3 Feel pass for the broadcast, the tumbling approach and the rescue (cues, toasts, camera) per the craft-game-floors game-feel and game-audio references
  - [ ] 5.4 Update docs 00, 01, 02, 05, 07, 08 and the docs README
  - [ ] 5.5 Verify all EditMode and PlayMode tests pass
