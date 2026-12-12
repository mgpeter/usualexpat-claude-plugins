# Spec Tasks

These are the tasks to be completed for the spec detailed in @docs/specs/2026-11-27-npc-traffic/spec.md

> Created: 2026-11-27
> Status: Ready for Implementation (Phase 2, after the contract board and cargo specs)

## Tasks

- [ ] 1. NPC fleet and agents
  - [ ] 1.1 Write tests: fleet generation size and faction mix from a seed, unique names, the agent's destination weights (affinity, port count, distance by class, no immediate return), dwell times, Hohmann-class legs at the next window, the torch approximation's transit time, determinism for identical seeds
  - [ ] 1.2 Add `TrafficSettings`, `NpcClassAsset`s, name lists and faction tints (Palette roles) through the Editor
  - [ ] 1.3 Implement `NpcShip`, `NpcLeg` and `NpcTraffic` (event-driven `ISimSystem`)
  - [ ] 1.4 Implement the agent rule and leg precomputation for both drive types
  - [ ] 1.5 Verify all tests pass
- [ ] 2. Level-of-detail simulation and drawing
  - [ ] 2.1 Write tests: no per-ship work per tick, NPC events never stop warp, on-demand sampling matches the leg, one simulated year identical at 1× and 10⁶× and across a midway save and load, the fleet within 0.5 ms and 0 B per frame at 10⁶× with 150 ships
  - [ ] 2.2 Draw NPC icons, labels and the targeted leg on the map with culling and the high-warp smear rules
  - [ ] 2.3 Render nearby NPC models in flight view and the visible kinematic docking and undocking glide near the player
  - [ ] 2.4 Add the map traffic filter
  - [ ] 2.5 Verify all tests pass
- [ ] 3. Docking ports and traffic control
  - [ ] 3.1 Write tests: port counts per station, NPC slot schedules, clearance assigning the earliest free port or a queue position, Begin approach locked until the slot with the countdown, G warping to the slot start, the fine and standing loss for docking without clearance or at the wrong port, PORT OCCUPIED refusals, NPCs respecting the player's slot
  - [ ] 3.2 Add ports to the station assets through the Editor
  - [ ] 3.3 Implement port schedules and the clearance service
  - [ ] 3.4 Add Request clearance (button and C), the assigned-port highlight and the countdown to the docking panel
  - [ ] 3.5 Verify all tests pass
- [ ] 4. Player interaction and contracts
  - [ ] 4.1 Write tests: selecting, focusing and targeting an NPC; the target panel fields; rendezvous chain against an NPC conic and the "target under thrust" refusal; promotion of a targeted torch ship to a full thrust arc; inspection and repositioning contracts naming an NPC
  - [ ] 4.2 Extend the target info panel for NPC ships
  - [ ] 4.3 Implement targeting, rendezvous and torch promotion
  - [ ] 4.4 Extend the contract generator with NPC targets
  - [ ] 4.5 Verify all tests pass
- [ ] 5. Persistence and documentation
  - [ ] 5.1 Write tests: save round trip of the fleet, port schedules and the player's clearance; migration from the previous save version on a fixture
  - [ ] 5.2 Implement the save version with the migration
  - [ ] 5.3 Capture a busy Earth station and Mars traffic in Play mode; update docs 00, 01, 02, 05, 06, 07 and the docs README
  - [ ] 5.4 Verify all EditMode and PlayMode tests pass
