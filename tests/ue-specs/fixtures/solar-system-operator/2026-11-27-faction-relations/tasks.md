# Spec Tasks

These are the tasks to be completed for the spec detailed in @docs/specs/2026-11-27-faction-relations/spec.md

> Created: 2026-11-27
> Status: Ready for Implementation (Phase 2, after the dynamic markets spec)

## Tasks

- [ ] 1. Relations matrix and spill-over
  - [ ] 1.1 Write tests: the matrix is symmetric and validated, spill-over arithmetic and rounding, no cascade, clamping, the Guild excluded, the preview equals the applied change, ledger entries
  - [ ] 1.2 Add `FactionRelationsAsset` with the doc 00 defaults through the Editor
  - [ ] 1.3 Route every standing change through `Standings.Apply`
  - [ ] 1.4 Add the standing preview to contract cards
  - [ ] 1.5 Verify all tests pass
- [ ] 2. Consequences
  - [ ] 2.1 Write tests: each threshold effect at controlled stations (discount, tiers, surcharge, no offers, shipyard closed, docking and clearance refused), the distress and required-destination exceptions, refusal reasons named
  - [ ] 2.2 Apply the effects in the market, services, shipyard and clearance code
  - [ ] 2.3 Log threshold crossings
  - [ ] 2.4 Verify all tests pass
- [ ] 3. Visibility and recovery
  - [ ] 3.1 Write tests: the factions panel values and matrix grid, reparations offers appearing below −25 and their +8 effect without rival spill-over
  - [ ] 3.2 Build the factions panel
  - [ ] 3.3 Implement reparations contracts in the generator
  - [ ] 3.4 Verify all tests pass
- [ ] 4. End-to-end play and documentation
  - [ ] 4.1 Write a PlayMode test: drive a standing below −50 with dev commands, get refused docking with its reason, take a reparations contract and recover
  - [ ] 4.2 Update docs 00, 02, 07, 08 and the docs README
  - [ ] 4.3 Verify all EditMode and PlayMode tests pass
