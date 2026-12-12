# Spec Tasks

These are the tasks to be completed for the spec detailed in @docs/specs/2026-11-27-contracts-saves-and-debug/spec.md

> Created: 2026-11-27
> Status: Complete

## Tasks

- [x] 1. Contract flow
  - [x] 1.1 Write tests: accept sets the target, completion only on docking at the contract's port while active, payout to credits, deadline failure and its toast, the reward formula including the speed bonus, the warp stop one day before a deadline, mission log entries and their cap of 50
  - [x] 1.2 Add `bonusFraction` to the contract template and the reward computation
  - [x] 1.3 Create the S1 and S2 contract assets through the Editor with the placeholder values
  - [x] 1.4 Wire acceptance, the target, completion on `DockingCompleted` and failure in the game layer; show credits in the HUD
  - [x] 1.5 Build the mission log panel
  - [x] 1.6 Verify all tests pass
- [x] 2. Scenario S2 and Phobos Depot
  - [x] 2.1 Write tests: the no-SOI flag for Phobos, Depot port pose in Phobos's LVLH frame, surface-port tolerances, Phobos gravity in the proximity integrator within 20 km, the rendezvous chain against Phobos, S2 start state (docked, full tanks, contract offered, about 60 days before the window)
  - [x] 2.2 Flag bodies without an SOI in catalog validation and the celestial system
  - [x] 2.3 Add the Phobos Depot surface port through the Editor
  - [x] 2.4 Add Phobos point-mass gravity to proximity mode and keep its warp cap
  - [x] 2.5 Implement the S2 start and the scenario registry (S1, S2; MT adds S3)
  - [x] 2.6 Verify all tests pass
- [x] 3. Saves and the pause menu
  - [x] 3.1 Write tests: v2 round trip (docked state, credits, log, scenario, contract fields), v1 to v2 migration on a fixture, save refused during burns and proximity operations with a reason, load in place then 30 sim days equal to not reloading (SIM-6), autosave on docking and on warp-to (SAVE-2), `.bak` fallback and refusing a too-new file
  - [x] 3.2 Extend the save data to v2 with the migration
  - [x] 3.3 Implement load in place through the bootstrap rebind path
  - [x] 3.4 Add the manual and autosave slots and the boot "Save found" toast
  - [x] 3.5 Build the Esc pause menu (Resume, Save, Load, Restart as scenario, Quit) and the F5 and F8 keys
  - [x] 3.6 Verify all tests pass
- [x] 4. Debug overlay, dev commands and ship info
  - [x] 4.1 Write tests: the F3 overlay reflects live sim values (elements, apsides, SOI, events, limiter state), event warp-to, each dev command, the ship info panel values, no per-frame allocations in the overlay
  - [x] 4.2 Build the F3 sim overlay with the event timeline
  - [x] 4.3 Add the map orbit debugger on a debug layer
  - [x] 4.4 Add the dev commands (set warp, circular orbit around a body, add propellant, complete or fail the contract, load a fixture save)
  - [x] 4.5 Build the ship info panel
  - [x] 4.6 Add the profiler markers
  - [x] 4.7 Verify all tests pass
- [x] 5. S1 and S2 end to end and documentation
  - [x] 5.1 Write PlayMode tests: S1 through its contract to payout; S2 with presets and the dev orbit command for the Mars arrival, through Depot docking to payout, recording the Δv used
  - [x] 5.2 Feel pass for the contract moments (offer, accept, payout cue and toast) per the craft-game-floors game-feel and game-audio references
  - [x] 5.3 Update docs 01, 02, 03, 05, 07 and the docs README per the technical spec
  - [x] 5.4 Verify all EditMode and PlayMode tests pass
