# Spec Tasks

These are the tasks to be completed for the spec detailed in @docs/specs/2026-11-26-high-warp-view-stability/spec.md

> Created: 2026-11-26
> Status: Complete

## Tasks

- [x] 1. `WarpViewPolicy` thresholds and maths
  - [x] 1.1 Write EditMode tests: real-time period from period and rate (elliptic and hyperbolic), pivot enter/exit hysteresis, smear enter/exit hysteresis, auto-map decision with the return delay, smoothed frame time clamp
  - [x] 1.2 Implement `WarpViewPolicy` (pure static class, constants from the technical spec)
  - [x] 1.3 Verify all tests pass
- [x] 2. View anchor and pivot glide in `ViewSync`
  - [x] 2.1 Write tests: anchor resolution chain (ship → Earth at 1 000 000×; Phobos → Mars, stops at Mars), glide maths never follows the child's motion, focus selection unchanged while pivoted, min view distance switches with the anchor
  - [x] 2.2 Split focus from view anchor; build `RenderSpace.Map` and the Sun light from the anchor
  - [x] 2.3 Implement the enter and exit glides in the parent's frame
  - [x] 2.4 Expose `ViewAnchor`, `IsPivoted`, `AnchorChanged`; clamp zoom via `CameraRig.SetMapMinDistance`
  - [x] 2.5 PlayMode test: S1 start at 1 000 000×, Earth's screen position moves less than 2 px between frames after the glide
  - [x] 2.6 Verify all tests pass
- [x] 3. Orbit smear for fast orbiters
  - [x] 3.1 Write tests: smear state per target from phase per frame, label pin point selection (apoapsis, ascending node, circular equatorial)
  - [x] 3.2 Fade icons and markers (`MapLabelsController`, craft map icon, body minimum-size icon); keep body meshes above 4 px
  - [x] 3.3 Brighten smeared orbit lines through a `MaterialPropertyBlock` (width and intensity), palette role unchanged
  - [x] 3.4 Pin labels to the orbit point; replace the focus ring with the brightened orbit
  - [x] 3.5 Verify all tests pass
- [x] 4. Automatic map switch and HUD notice
  - [x] 4.1 Write tests: flight → map above 100×, return after 0.5 s at or below 100×, manual M clears the memory, M into flight refused above 100× with the notice
  - [x] 4.2 Implement the auto-switch through the existing view-mode path so `InputModeRouter` follows
  - [x] 4.3 Add the status-line notices to `TimeWarpPanelController` (cached text, palette classes only)
  - [x] 4.4 Verify all tests pass
- [x] 5. Verification and docs
  - [x] 5.1 PlayMode allocation test covers the new per-frame paths (zero GC allocations at 1 000 000×)
  - [x] 5.2 Play-mode captures at 1×, 1 000× and 1 000 000× with the ship focused, Phobos focused, and in flight view across a warp-to burn; console clean
  - [x] 5.3 Update docs 06, 01 (§9, §10), 02 (VIEW-6) and 07
  - [x] 5.4 Verify all EditMode and PlayMode tests pass
- [x] 6. QA fixes
  - [x] 6.1 Pivot zoom: glide out on entry until the focus's orbit about the anchor fills the view (`ViewSync.PivotFramingDistance`), back to the remembered zoom on exit unless the player zoomed (`CameraRig.MapZoomRevision`); PlayMode: Phobos's orbit on screen at 1 000 000×, zoom restored at 1×
  - [x] 6.2 Refused M into flight view is deferred (`FlightViewAutoSwitch.Defer`): flight view returns when the warp drops; only a change that goes through clears the memory
  - [x] 6.3 Pause keeps the high-warp view: the rules run on `WarpViewPolicy.ViewRate` (the rate the clock resumes at while paused)
  - [x] 6.4 Smeared labels slide between the object and the pin with the smear amount
  - [x] 6.5 PlayMode fixture: wait for the anonymous sign-in before loading the scene; waits on real or sim time instead of fixed frame counts; Deimos's smear asserted from the frame rate
  - [x] 6.6 Update docs 06, 01 (§9, §10), 02 (VIEW-6) and this spec; verify all EditMode and PlayMode tests pass
