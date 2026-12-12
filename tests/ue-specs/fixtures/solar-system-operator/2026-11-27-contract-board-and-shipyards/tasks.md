# Spec Tasks

These are the tasks to be completed for the spec detailed in @docs/specs/2026-11-27-contract-board-and-shipyards/spec.md

> Created: 2026-11-27
> Status: Complete (QA fixes of 2026-12-10 applied and verified)

## Tasks

- [x] 1. Consumables
  - [x] 1.1 Write tests: RCS propellant use from the RCS mass flow during the assist and manual RCS, empty RCS refusing the assist with "RCS EMPTY", fusion fuel use per thrust hour scaled by throttle, the torch cutting off at empty fusion fuel, the torch planner flagging legs over the fusion-fuel budget, consumables in the ship mass, save round trip
  - [x] 1.2 Add RCS tank and fusion-fuel tank data to ship classes and engines; extend `ShipPropulsionState` with the three consumables
  - [x] 1.3 Consume RCS propellant in `ProximityOperations` and fusion fuel in thrust-arc execution and prediction
  - [x] 1.4 Extend the HUD fuel meter (RCS bar, fusion thrust hours) and the ship info panel; F9 fills all consumables
  - [x] 1.5 Verify all tests pass
- [x] 2. Contract generation, credits and standing
  - [x] 2.1 Write tests: seeded boards are identical for identical seeds, 3 to 5 offers per station, refresh every 7 days with staggered times, the four kinds' completion rules (including the inspection hold and repositioning tolerances), the reward formula and tier multipliers, feasibility badges, at most 3 active contracts, standing changes and tier thresholds, ledger entries
  - [x] 2.2 Add `EconomySettings`, `ContractBoardAsset` and the new destinations (lunar orbit depot, three relay satellites) through the Editor
  - [x] 2.3 Implement `ContractGenerator` and the board refresh in the simulation
  - [x] 2.4 Implement the four contract kinds' completion rules on top of the M6 contract flow
  - [x] 2.5 Implement the `Ledger`, credits and faction standing with tiers
  - [x] 2.6 Verify all tests pass
- [x] 3. Station services and shipyards
  - [x] 3.1 Write tests: station prices per consumable, fill and partial purchase, the docking refuel offer replacing the free top-up, shipyard stock and standing gates, trade-in value and consumable transfer, purchase blocked when not allowed (with the reason)
  - [x] 3.2 Add station prices and shipyard stock data through the Editor
  - [x] 3.3 Build the station panel (Board, Services, Shipyard, Info tabs)
  - [x] 3.4 Implement buying consumables and the docking refuel offer
  - [x] 3.5 Implement shipyard purchase with trade-in and the rebind of the new ship
  - [x] 3.6 Verify all tests pass
- [x] 4. Balancing and persistence
  - [x] 4.1 Write tests: the Monte Carlo balancing test (median 10 to 15 contracts to the Courier, 90th percentile at most 20), save v3 round trip and the v2 to v3 migration on a fixture, determinism after save and load
  - [x] 4.2 Implement save v3 with the migration
  - [x] 4.3 Tune the economy constants until the balancing test passes; record the method and results in a new doc 08, "Economy"
  - [x] 4.4 Verify all tests pass
- [x] 5. End-to-end play and documentation
  - [x] 5.1 Write a PlayMode test: new career at the Earth station, take and complete one cargo job, refuel, check credits, standing and the log
  - [x] 5.2 Feel pass for payouts, purchases and the shipyard (cues, toasts) per the craft-game-floors game-feel and game-audio references
  - [x] 5.3 Update docs 00, 01, 02, 05, 07, the new doc 08 and the docs README
  - [x] 5.4 Verify all EditMode and PlayMode tests pass
- [x] 6. QA fixes (2026-12-10)
  - [x] 6.1 Lunar depot routes: `RouteEstimator.Between` costs a station about a moon reached from its planet's orbit as the presets fly it: the wait is `PresetPlanner.TryHohmannDeparture`'s own (from the Earth station up to about 13.7 days for the Moon to cross its plane), the arrival adds `PlaneChange` at the station's orbit by `SteepArrivalAngle` (90°; the aimed encounter arrives about 75° from the depot's plane, 1 980 m/s), and `RouteEstimate.WaitAllowance` samples the longest wait an acceptance before the board's refresh can meet. `ContractGenerator` counts that allowance and, for every kind but a courier, at least the transit plus `ArrivalAllowance` (1.5 days). Seed 42's iss-0 now reads 6 208 m/s. Tests: `ContractGeneratorTests.Routes_PriceTheHohmannDeltaVAndTransit`, `KindTerms_FollowTheSpecRanges`, `LunarRouteEstimateTests` (12 seeds, five weeks, each offer taken at four moments: the preset's departure, the capture plus a day and the Δv against the card), and `GameSceneCareerEndToEndTests` over seeds 17 and 42.
  - [x] 6.2 Balancing input: `GreedyCareerPlayer` recomputes the window wait when it takes a job and checks it against the time allowed (4.3 reruns it).
  - [x] 6.3 Ceres Port sells hydrogen at 600 cr/t, so a tug that delivers there can refuel and leave (`CareerGameTests.EveryDestinationATugCanReach_SellsItsHydrogen_AndOffersAWayOn`; `ConsumablesGameTests` reads the new price and `StationServicesGameTests.StationWithoutHydrogen_SellsTheTugOnlyRcs` now docks at Europa Station).
  - [x] 6.4 The card's usable Δv is the planner's budget above the 5 % reserve (`ContractFitEstimator.UsableDeltaV`, `ReserveFraction`), the figure "Δv left after plan" shows (`ContractEconomyTests.UsableDeltaV_IsThePlannersBudgetAboveTheReserve`); docs 01 §5.3 and 02 ECON-5 follow.
  - [x] 6.5 The "Rendezvous & dock" impact guard is decided on the plan with the chain, whatever the plan before it did: refused when the plan with the chain hits a body, whether after one of the chain's nodes or before them (a chain added to an impacting Lambert probe could sit after the impact, the QA case's "next node 4 400 s after the impact"). `RendezvousImpactGuardTests`: from a 92 x 102 km lunar orbit, after an impacting burn, after a Lambert probe and alone, the preset returns PlannedImpact with the plan as it was, or Ok with no impact in the plan; doc 05.
  - [x] 6.6 `StationPanelController` named in task 2.4's note; `Game.unity`'s component identifier rewritten to `StationPanelController` through the Editor.
  - [x] 6.7 Cards: the issuer line wraps instead of cutting the faction's name; a disabled BUY, FILL, BUY or FILL ALL button has the muted `hull-slate` border (`Hud.uss`).
  - [x] 6.8 Career-only bodies: `CelestialBodyAsset.CareerOnly` on the lunar orbit depot and the three relays; outside a career `GameBootstrap` hides them (`ViewSync.SetHidden`) and Tab skips hidden targets (`ViewSync.FocusNext`/`FocusPrevious`). They stay in the simulation, so a career save loads in any session. Tests: `CareerGameTests` (the flags), `GameSceneInteractionTests.CareerOnlyBodies_AreHiddenInAScenario_AndTabSkipsThem`, `GameScenePrologueLessonTests`, `GameSceneCareerBoardTests`; docs 00 and 01.
  - [x] 6.9 Verify: EditMode and PlayMode green, the balancing rerun (4.3) with doc 08's Results, a Play-mode check with captures
