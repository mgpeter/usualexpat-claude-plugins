# Spec Tasks

These are the tasks to be completed for the spec detailed in @docs/specs/2026-11-27-settings-rebinding-and-ui-scale/spec.md

> Created: 2026-11-27
> Status: Complete (2026-12-09)

## Tasks

- [x] 1. Settings screen
  - [x] 1.1 Write PlayMode tests: the screen opens from the main menu and the pause menu, the three tabs, each tab's reset with confirmation, keyboard navigation
  - [x] 1.2 Build the settings screen with Audio, Controls and Interface tabs
  - [x] 1.3 Move the M7 volume sliders and the tips toggle into it
  - [x] 1.4 Verify all tests pass
- [x] 2. Key rebinding
  - [x] 2.1 Write tests: rebinding an action makes the new key trigger it and the old one not, composite directions rebind individually, excluded keys cannot be bound, conflict swap within a map and with Global, Flight and Docking may share keys, overrides survive a reload, a corrupt override string falls back to defaults
  - [x] 2.2 Build the rebinding list with readable action names
  - [x] 2.3 Implement interactive rebinding, conflicts, reset and persistence
  - [x] 2.4 Verify all tests pass
- [x] 3. Key names follow bindings
  - [x] 3.1 Write tests: tooltips, the controls hint panel, toasts, docking panel key map, prologue `{key:Action}` placeholders and tips update after a rebind; the scan for hard-coded single-key patterns finds none
  - [x] 3.2 Implement the `KeyNames` service and its change event
  - [x] 3.3 Replace every literal key name in UXML, code and data with `KeyNames` lookups
  - [x] 3.4 Verify all tests pass
- [x] 4. UI scale
  - [x] 4.1 Write PlayMode tests: at 1280×720, 1920×1080, 2560×1440 and 3840×2160 no HUD panels overlap at auto and at the clamped maximum; the slider steps and the "limited to N %" note; map labels and markers follow the scale; the setting persists
  - [x] 4.2 Turn `HudScaleClamp` into `HudScale` with the user factor and the overlap clamp
  - [x] 4.3 Apply the scale to map labels, markers, tooltips and dialogue
  - [x] 4.4 Verify all tests pass
- [x] 5. Documentation and verification
  - [x] 5.1 Capture the settings tabs and the HUD at 720p and 4K
  - [x] 5.2 Update docs 01, 02, 07 and the docs README
  - [x] 5.3 Verify all EditMode and PlayMode tests pass
- [x] 6. QA fixes (2026-12-10)
  - [x] 6.1 Refuse a conflict swap that would clash itself (`KeyBindings.SwapWouldClash`, guarded in `Swap`; the dialog explains with OK only); keys the defaults share are no conflict
  - [x] 6.2 A row's RESET to a key a swap gave away asks "Already used by X. Swap?" (`KeyBindings.ResetBinding` refuses it)
  - [x] 6.3 `HudScale` checks again when a panel's geometry changes, and above 100 % keeps room for the controls hint
  - [x] 6.4 A smoke run skips loading the player's key overrides
  - [x] 6.5 Re-serialise `Game.unity` so the HUD component names `HudScale`; set the input settings before adding the test keyboard in `SettingsScreenTests`
  - [x] 6.6 Tests for each fix, docs 01, 02 and 07 and the technical spec updated, all EditMode and PlayMode tests pass
