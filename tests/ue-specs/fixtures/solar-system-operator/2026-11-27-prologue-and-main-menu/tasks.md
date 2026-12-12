# Spec Tasks

These are the tasks to be completed for the spec detailed in @docs/specs/2026-11-27-prologue-and-main-menu/spec.md

> Created: 2026-11-27
> Status: Complete (2026-12-09, with the QA follow-ups below)

## Tasks

- [x] 1. Main menu and launch requests
  - [x] 1.1 Write PlayMode tests: the menu scene loads first, each button (Continue enabled only with a save, New career, Prologue, Scenarios list, Settings, Quit), the first-launch prompt and its flag, the launch-request hand-off into `Game.unity`, opening `Game.unity` directly still boots S1, the pause menu's Main menu with the save offer
  - [x] 1.2 Create `MainMenu.unity` as build index 0 with the live orbital backdrop
  - [x] 1.3 Build the menu UI and the scenarios list
  - [x] 1.4 Implement `LaunchRequest` and its handling in `GameBootstrap`; retire the boot "Save found" toast
  - [x] 1.5 Add Main menu to the pause menu
  - [x] 1.6 Verify all tests pass
- [x] 2. Lesson system
  - [x] 2.1 Write tests: each condition type fires on the right sim or UI state (including transfer window open, encounter with a body and predicted periapsis in a range), scripted events (spawn craft, beacon failure, set target, graduation), allowed-action locks with their hint, step progress saved to the prologue slot, no per-frame allocations
  - [x] 2.2 Implement `PrologueChapterAsset`, `LessonStep`, conditions and events
  - [x] 2.3 Implement `PrologueDirector` and the prologue scenario start state (Kittiwake, test beacon, lunar relay, the start date against the Mars window, chapter 5's own start state)
  - [x] 2.4 Build the dialogue box, element highlighting, map-object arrows and chapter title cards
  - [x] 2.5 Add the prologue pause menu (Resume, Reset this step, Restart chapter, Skip chapter, Main menu)
  - [x] 2.6 Verify all tests pass
- [x] 3. Prologue content and safety net
  - [x] 3.1 Write PlayMode tests: an automated run completes all five chapters through the lesson API (chapter 5 at maximum warp), propellant never depletes, impact or SOI escape rolls back with an explanation (in chapter 5 only when leaving on a path short of Mars's orbit, or passing Mars without a capture), step reset restores the step start, the beacon failure forces manual RCS, the graduation sets the licensed flag
  - [x] 3.2 Author the five chapter assets from `prologue-script.md`
  - [x] 3.3 Implement the safety-net flags on the prologue scenario
  - [x] 3.4 Build the graduation licence card with the name entry
  - [x] 3.5 Verify all tests pass
- [x] 4. Live tips
  - [x] 4.1 Write tests: each trigger shows its tip once (including the two interplanetary tips), never in the prologue, flags persist, the settings toggle and Reset tips, the Replay in prologue link
  - [x] 4.2 Implement `TipService` and the info toast role
  - [x] 4.3 Add the tips toggle and reset to settings
  - [x] 4.4 Verify all tests pass
- [x] 5. Feel pass and documentation
  - [x] 5.1 Feel pass for the menu, dialogue, chapter cards and graduation per the craft-game-floors game-feel, game-audio and game-shell references
  - [x] 5.2 Capture the menu, each chapter and the graduation in Play mode
  - [x] 5.3 Update docs 00, 01, 02, 07 and the docs README
  - [x] 5.4 Verify all EditMode and PlayMode tests pass
