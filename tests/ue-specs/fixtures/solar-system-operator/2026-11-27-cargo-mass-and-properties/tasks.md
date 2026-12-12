# Spec Tasks

These are the tasks to be completed for the spec detailed in @docs/specs/2026-11-27-cargo-mass-and-properties/spec.md

> Created: 2026-11-27
> Status: Complete

## Tasks

- [x] 1. Cargo hold and loading
  - [x] 1.1 Write tests: capacity by mass and volume, loading on accept at the origin and deferred loading at the next docking there, refusal with the reason when over capacity, unloading at delivery, save v4 round trip and the v3 to v4 migration on a fixture
  - [x] 1.2 Add cargo capacities to the ship classes through the Editor
  - [x] 1.3 Implement `CargoItem` and `CargoHold` in the simulation and wire loading and unloading to the contract flow
  - [x] 1.4 Extend the contract generator with cargo mass, volume and properties per kind
  - [x] 1.5 Implement save v4 with the migration
  - [x] 1.6 Verify all tests pass
- [x] 2. Mass in flight and per-leg previews
  - [x] 2.1 Write tests: the tug reference table (Δv and acceleration with 0, 10, 20, 40 t), burn duration and lead time with cargo, RCS acceleration from force over mass, per-leg Δv with two deliveries within 0.5 % of a hand calculation, reordering stops changes the schedule, torch planner acceleration at the leg's mass
  - [x] 2.2 Make one ship-mass value (dry, consumables, cargo) the input to every mass consumer
  - [x] 2.3 Implement `CargoSchedule` in `TrajectoryPredictor` and `ManeuverBudget`, and the route order in the contract list
  - [x] 2.4 Pass the leg mass to the torch planner
  - [x] 2.5 Verify all tests pass
- [x] 3. Cargo properties and jettison
  - [x] 3.1 Write tests: fragile throttling of finite burns and the torch g-cap, the dev-override damage failure, perishable pay decay to its floor, hazardous docking refusal and the 50 km no-burn zone (planner and execution cut-off), bulky volume blocking, jettison (mass drop, contract failure, standing loss, refused near stations and mid-burn)
  - [x] 3.2 Implement fragile throttling and the torch g-cap
  - [x] 3.3 Implement perishable value decay
  - [x] 3.4 Implement hazardous station acceptance and the 50 km no-burn zone
  - [x] 3.5 Implement jettison with confirmation
  - [x] 3.6 Verify all tests pass
- [x] 4. UI and balancing
  - [x] 4.1 Write PlayMode tests: contract card cargo details and the Δv preview on Accept, too heavy and too bulky blocking Accept, the manifest with jettison, per-leg Δv in the maneuver panel, the fuel meter with cargo
  - [x] 4.2 Add cargo details and the Accept preview to contract cards
  - [x] 4.3 Build the manifest in the ship info panel
  - [x] 4.4 Show per-leg Δv in the maneuver panel
  - [x] 4.5 Re-run and re-tune the economy balancing test with cargo; record the results in doc 08
  - [x] 4.6 Verify all tests pass
- [x] 5. End-to-end play and documentation
  - [x] 5.1 Write a PlayMode test: accept two cargo jobs with different destinations, fly both legs, deliver, check mass, Δv, pay and the log at each step
  - [x] 5.2 Update docs 01, 02, 04, 07, 08 and the docs README
  - [x] 5.3 Verify all EditMode and PlayMode tests pass
- [x] 6. QA fixes (2026-12-12)
  - [x] 6.1 Hazardous zone in planning: the budget flags a main-engine burn inside or into a station's 50 km zone (`BurnIssue.HazardZone`, arming refused with a toast naming the station); a burn there within the RCS above its quarter-tank docking reserve flies on RCS, a bigger one does not light; departure presets (Hohmann, "Rendezvous & dock", the transfer chart) open with a drift out on RCS to the 52 km standoff; "Rendezvous & dock" ends its drift in with a standoff stop
  - [x] 6.2 Docking refusal: the DOCKING REFUSED toast in every game, not only the prologue; Begin approach refused too, and the docking panel offers neither it nor the assist while the station refuses the cargo
  - [x] 6.3 Fragile throttle as thrust min(F, m·cap), so the acceleration holds the cap as the mass falls (`PropulsionSpec.AccelerationCap`)
  - [x] 6.4 Perishable pay now in the contract panel ("88 718 cr (72 %, perishable)"), rewritten on each whole percent
  - [x] 6.5 Moving a stop first in the route targets it in free flight, and the contract panel shows the first stop
  - [x] 6.6 Hazard classes drawn from the classes the origin accepts (plain cargo where it accepts none)
  - [x] 6.7 The v3 to v4 migration leaves cargo that does not fit the new hold at its origin and logs it (a v3 Runner with 70 t aboard keeps 15 t)
  - [x] 6.8 Docs: doc 01 (`ContractState`, `ContractBoard`, `ContractFlow`, the save), 02 (CARGO-4), 03, 04 (fragile, hazardous), 05 (the standoff stop, the drift out, the refusals), 08 (generation, the panel, the migration, the balancing re-run and the open heavy-cargo decision); "0 m³" for an empty hold
  - [x] 6.9 Verify all tests pass
