# Spec Tasks

These are the tasks to be completed for the spec detailed in @docs/specs/2026-11-27-outer-system-and-minor-bodies/spec.md

> Created: 2026-11-27
> Status: Ready for Implementation (Phase 2, after the dynamic markets spec)

## Tasks

- [ ] 1. New bodies
  - [ ] 1.1 Write tests: every new body validates, periods and SOIs (or no-SOI flags) match doc 03, Uranus's moons lie within 1° of Uranus's equatorial plane, Triton is retrograde, Nereid propagates accurately at e about 0.75
  - [ ] 1.2 Create the belt and near-Earth asteroids through the Editor
  - [ ] 1.3 Create the minor moons of Jupiter and Saturn with their reference planes
  - [ ] 1.4 Create the Uranus and Neptune systems with Uranus's pole and Triton's retrograde orbit
  - [ ] 1.5 Record values and sources in doc 03
  - [ ] 1.6 Verify all tests pass
- [ ] 2. Belt field
  - [ ] 2.1 Write tests: deterministic generation from the seed, element ranges and Kirkwood gaps, regeneration on load, picking finds the nearest rock, selecting promotes a rock to a view target, no per-frame allocations
  - [ ] 2.2 Implement `BeltField` generation
  - [ ] 2.3 Draw the field as one point-cloud mesh with throttled updates
  - [ ] 2.4 Implement spatial-grid picking and promotion
  - [ ] 2.5 Verify all tests pass
- [ ] 3. Map at full system scale
  - [ ] 3.1 Write tests: label decluttering by priority and zoom, focused and targeted labels always shown, orbit visuals within 0.5 ms with about 60 lines, no jitter at 30 AU (position stability between frames)
  - [ ] 3.2 Implement label priorities and decluttering
  - [ ] 3.3 Verify depth and line stability at 30 AU; add the system-zoom render tier only if needed
  - [ ] 3.4 Verify all tests pass
- [ ] 4. Stations and content
  - [ ] 4.1 Write tests: the three stations have ports, boards, market profiles and clearance ports; volatiles trade; Outers board weights; belt rocks as inspection targets; NPC Outers liners
  - [ ] 4.2 Create Eros Survey Post, Miranda Deep and Triton Gate with their data
  - [ ] 4.3 Add the volatiles commodity and Outers contract weights
  - [ ] 4.4 Add Outers liners to NPC traffic
  - [ ] 4.5 Verify all tests pass
- [ ] 5. Reachability, captures and documentation
  - [ ] 5.1 Write tests: tug transfers to Eros and Bennu fit the 35 t tank's usable Δv; an elite torch trip from Earth to Triton Gate plans and flies to the handover at maximum warp
  - [ ] 5.2 Capture the map from Mercury to Neptune, the belt field and the Uranus system
  - [ ] 5.3 Update docs 00, 02, 03, 06, 07 and the docs README
  - [ ] 5.4 Verify all EditMode and PlayMode tests pass
