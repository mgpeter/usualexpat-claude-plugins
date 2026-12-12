# Spec Tasks

These are the tasks to be completed for the spec detailed in @docs/specs/2026-11-27-dynamic-markets-and-trading/spec.md

> Created: 2026-11-27
> Status: Ready for Implementation (Phase 2, after the NPC traffic spec)

## Tasks

- [ ] 1. Station economies
  - [ ] 1.1 Write tests: the price curve and spread, daily stock updates as staggered events, prices inside their bounds and no negative stock over a simulated year at maximum warp, determinism for identical seeds, player price impact and the average-price quote
  - [ ] 1.2 Add `CommodityAsset`s and `StationEconomyAsset`s for every station through the Editor
  - [ ] 1.3 Implement the market system in the simulation
  - [ ] 1.4 Move consumable prices onto the market with their bounds
  - [ ] 1.5 Verify all tests pass
- [ ] 2. Commodity trading
  - [ ] 2.1 Write tests: buying and selling against credits, hold mass and volume and cargo properties, bought goods counting in mass and Δv, last-seen prices and their age, market reports refreshing a planet system, save round trip and migration
  - [ ] 2.2 Build the Market tab with quantities, stock levels and sparklines
  - [ ] 2.3 Implement trade cargo items and the market report item
  - [ ] 2.4 Implement the save version with the migration
  - [ ] 2.5 Verify all tests pass
- [ ] 3. NPC trade flows and events
  - [ ] 3.1 Write tests: freighters choosing destinations by price gaps with faction affinity, deliveries moving stock, recovery from a typical shortage in 30 to 60 days, event frequency and effect, the news line and log entries, events never stopping warp
  - [ ] 3.2 Extend the NPC freighter agent with trade loads
  - [ ] 3.3 Implement the market event table and the news ticker
  - [ ] 3.4 Verify all tests pass
- [ ] 4. Demand-driven pay and balancing
  - [ ] 4.1 Write tests: the demand multiplier on delivery contract pay, the trading-versus-contract Monte Carlo (trading at 40 to 70 % of contract income, below it in at least 90 % of seeds), market cost within 0.2 ms per frame with no allocations
  - [ ] 4.2 Apply the demand multiplier in the contract generator
  - [ ] 4.3 Tune economy constants until the balancing test passes; record results in doc 08
  - [ ] 4.4 Verify all tests pass
- [ ] 5. End-to-end play and documentation
  - [ ] 5.1 Write a PlayMode test: buy water at Ceres Port, deliver a contract to Jupiter, sell the water at Ganymede Yard, and check credits, prices and the log
  - [ ] 5.2 Update docs 00, 01, 02, 07, 08 and the docs README
  - [ ] 5.3 Verify all EditMode and PlayMode tests pass
