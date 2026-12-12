# Spec Tasks

These are the tasks to be completed for the spec detailed in @docs/specs/2026-12-06-mission-stations-and-rcs/spec.md

> Created: 2026-12-06
> Status: Complete

## Tasks

- [x] 1. Phobos Depot station and longer deadlines
  - [x] 1.1 Write tests: the Depot body (id, mu 0, port, parent Mars) leads Phobos by about 30 km over a full Mars orbit; S2 targets `phobos-depot`; "Rendezvous & dock" accepts only stations and refuses Phobos with the new text; deadlines 800 and 48.2 days; S3's Balanced leg at the start date meets the deadline; an old save targeting `phobos` loads retargeted
  - [x] 1.2 Add `Body_PhobosDepot` to the catalogue and the proof-of-concept system with the station model; remove Phobos's surface port and the surface-port code path if unused
  - [x] 1.3 Retarget the S2 contract, checklist, briefing and preset texts; double the S2 and S3 deadlines
  - [x] 1.4 Migrate saves and update the S2 save fixtures
  - [x] 1.5 Update the S2 and S3 PlayMode end-to-end tests (S2 docks at the Depot)
  - [x] 1.6 Verify all tests pass
- [x] 2. Solid small moons
  - [x] 2.1 Write tests: obstacle classification (Phobos and Deimos, not the Moon or stations); a predicted conic through Phobos ends in Impact on Phobos; a coasting ship impacts with `VesselImpact` naming Phobos; RCS flight into Phobos impacts; paths that pass clear do not
  - [x] 2.2 Add obstacle impact checks to the patched-conic prediction (closest approach plus root find, only obstacles sharing the segment's parent)
  - [x] 2.3 Add them to coasting flight events, finite burns and thrust arcs, and the proximity integrator
  - [x] 2.4 Show the IMPACT marker and the impact flow (toast, way out, log) for obstacles; check VIEW-5 still holds
  - [x] 2.5 Write a PlayMode test: a ship steered into Phobos impacts and its prediction showed it first
  - [x] 2.6 Verify all tests pass
- [x] 3. MAIN DRIVE and RCS tanks
  - [x] 3.1 Write tests: RCS data per class; mass including RCS; translation mass flow; turn cost from Δω (about 1 % of the tank per start and stop at the max slew rate); empty RCS refuses the assist with "RCS EMPTY", stops manual proximity input, still undocks and still turns in free flight; top-up fills both and the toast names both; F9 fills both; save round trip and old-save default (full)
  - [x] 3.2 Add the RCS fields to `ShipClassAsset` and the class assets; extend `ShipPropulsionState` with `RcsCapacity`, `RcsMass`, `ConsumeRcs`
  - [x] 3.3 Consume RCS in `ProximityOperations` (translation, manual rotation, assist slews) and charge free-flight turn starts and stops reported by `ShipAttitudeDirector`
  - [x] 3.4 Rework the fuel panel (MAIN DRIVE title and tooltip, RCS bar and read-out, alert colour) and the ship info panel; rename player-facing "propellant" for the main tank to "main drive"
  - [x] 3.5 Mark the RCS items of the contract board spec as brought forward
  - [x] 3.6 Verify all tests pass
- [x] 4. Attitude puffs everywhere
  - [x] 4.1 Write tests: start, stop and trim burst detection from a turn-rate history; couple sides (yaw left: right of bow, left of stern; pitch likewise; roll: tangential pair on opposite flanks); one start and one stop burst for a slew compressed into one frame; nothing while paused or below 0.5°/s except bursts
  - [x] 4.2 Drive `RcsPuffView` on every frame the player's model shows (flight and docking views), keeping the proximity translation command
  - [x] 4.3 Implement start, stop and trim bursts and the roll fix; the RCS hiss follows the puffs in free flight; no puffs with an empty RCS tank
  - [x] 4.4 Write PlayMode tests: burn alignment and the torch flip emit puffs on the expected sides and the RCS gauge drops; docking puffs still work
  - [x] 4.5 Verify all tests pass
- [x] 5. Captures, docs and milestone close
  - [x] 5.1 Capture a docking frame at the Depot and a flight-view frame of a turn's start burst to `docs/attachments/ms/`, scored at 3 or more
  - [x] 5.2 Update docs 01, 02, 04, 05, 07 (MS row Done) and the README specs table
  - [x] 5.3 Verify EditMode and PlayMode suites pass and the console is clean
- [x] 6. QA fixes
  - [x] 6.1 Move the Depot's port to its -V-bar face so undocking drifts away from Phobos; EditMode and PlayMode tests for undocking and a day of warp with no impact
  - [x] 6.2 Stop warp 10 minutes before a predicted impact with an IMPACT AHEAD toast naming the body
  - [x] 6.3 Balance the docking's RCS cost: proportional small turns (15 s minimum turn time) and an attitude hold between approach stage burns; record the measured totals in the spec and docs 02, 04 and 05
  - [x] 6.4 Rename the dev tool's "propellant" texts to "main drive"
  - [x] 6.5 Rest the wreck on the body it hit, hide its model and frame the impact site from 1.5 km
  - [x] 6.6 Verify EditMode and PlayMode suites pass and the console is clean
