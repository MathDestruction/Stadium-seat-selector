# Green Point visual improvement guide

The opening view should establish Cape Town, the selection views should make the right seats easy to recognize, and the view from a seat should make the match easy to follow. Keep one continuous scene across those steps. Treat the venue geometry, simulated availability and match as an illustration. A surveyed seat view would require measured venue data.

## What changed

| View | Creative direction | Check on the next pass |
| --- | --- | --- |
| Arrival | Set the pearl roof against a softer city and a level mountain silhouette. Use a low north entrance, figures, stairs and trees to give the building a readable scale. | Start with a cold load. The image behind the heading should line up with the live scene. Orbit towards the bay to check the water, coast, gates and fabric highlights. |
| Bowl | Clear the span and crowd, keep the edge of the roof, and use three blues to separate tiers. Gold follows the aisles of the pointed block. | Move across adjacent sections with the roof on and off. The price and stand should stay readable without covering the pointer. A drag should move the view without making a selection. |
| Section | Place chairs on individual treads. Use folded backs for unavailable seats, open blue pans for available seats, and numbered markers for the selection. Show the same row at both ends of the aisle. | Select the first and last available seats in a straight and a corner block. The marker should hold its place in grayscale. Rotate a narrow screen and verify that a group retains its numbers. |
| Sightline | Keep the real coordinates from the model and raise the eye by 1.15 m. Let the turf recede behind the green attack and dark defensive line. Put the screens above the rear concourse. | Pan to both goalposts with the roof on and off. Switch between seats and return to the block. The selected seats should still be numbered. |
| Controls | Use one locally served typeface, pearl panels, opaque green for pressed buttons and gold for the current target. Keep 44 px or larger button targets. | Check light and dark backdrops, keyboard focus, a four-person party, split rows, a narrow portrait viewport and reduced motion. |

## Framing references

These percentages compare the same projected model points at the default camera positions, before and after the visual pass. The baseline is commit `febad02`. Roof width uses sampled points on the saddle rim. Block width uses the outermost projected seat centres of Section 201. A value above 100% means the object extended beyond the viewport.

| Viewport | Original roof | Revised roof | Original block | Revised block |
| --- | ---: | ---: | ---: | ---: |
| 1440 × 900 | 45% | 63% | 37% | 59% |
| 1280 × 720 | 41% | 57% | 33% | 59% |
| 390 × 844 | 157% | 85% | 128% | 76% |

The desktop goal was 55–65% for both subjects. Phones need extra horizontal room for the stairs. In portrait the long axis of the pitch turns up the screen. If the angle changes, recapture the loading stills without the interface at 2400 × 1000, 810 × 1080 and 780 × 1688 and update the corresponding WebP files in `public`.

## How to approach the next visual pass

1. **Start with the phone.** Hand someone a portrait phone and ask them to find two seats in Section 201. Watch whether they can distinguish the first available row from the aisle and see both seats after a rotation. If they miss, compare a closer crop with the current lens in `camera-math.ts`. Keep the row labels and party controls visible in both versions.
2. **Check the seated view against a measured reference.** Use the same section, row and seat for a photograph and a capture. Align the halfway line, nearest corner flag and front rail. Correct any differences in venue geometry before adjusting the camera. Keep the eye height consistent.
3. **Check motion on hardware before adding detail.** Record frame times during the turn from a corner block into the seat. If the camera stalls, compare the same turn with a simpler distant crowd, then with fewer off-screen chairs. Change one variable per recording. Preserve the aisle edge and the nearest players.
4. **Refine the city at orbit distance.** The distant apartments still share similar outlines. Compare the bay view with a daylight aerial. Vary roof height and spacing along the visible skyline first. Keep the buildings lower in contrast than the roof and avoid adding detail that disappears at normal scale.

## Reproduce the review

Build and start the app as described in the [README](../README.md). In a second terminal, use Python with Playwright, a Chromium browser, and FFmpeg with H.264 support. Playwright's own video recorder also needs its FFmpeg component.

```sh
python3 -m pip install playwright
python3 -m playwright install chromium ffmpeg
python3 scripts/record-review.py --port 3000 --diagnostics
python3 scripts/record-review.py --port 3000 --phone
python3 scripts/record-review.py --port 3000 --phone --reduced-motion
```

Use `--software` on a machine without a GPU. Supply `--chromium /path/to/browser` to choose an executable. Each run creates a separate folder under `review-output/` and saves screenshots, WebM, MP4 and a JSON report. Keep a copy before changing the camera, materials or lights.

The recording uses real mouse or emulated touch input at fixed screen coordinates. It checks the route from arrival to Section 201, Row 1, Seats 1–2 (IDs 7561 and 7562), the view from each seat, and the return to selection. If the camera changes, inspect the new screenshots and verify the coordinates in `scripts/record-review.py` against the visible chairs. Do not replace the pointer checks with calls to the state store.

## Verification and limits

- Chromium software rendering reported 53 draw calls and about 1.56 million triangles on the revised 1440 × 900 arrival frame. The baseline sample was 83 calls and about 1.77 million triangles. Use these as scene complexity checks. Measure frame time on real hardware separately.
- The pressed roof control measured 8.95 to 1 contrast. The seat view action measured 5.45 to 1 while disabled and 8.95 to 1 when ready. Switch text and fill together. A cross-fade between these states briefly measured 1.07 to 1.
- A Chromium layout check covered six control states at 44 viewport sizes, including a party of four with split rows. All visible buttons were at least 44 CSS pixels in each dimension. A separate 480 × 380 reduced-motion run returned to 77 geometries and 17 textures after each of ten complete journeys. These counts include assets cached after the first visit.
- The camera tests project all 76 sections, trace the turn to and from the bowl and check the selected view height. Raycast tests cover all 21,880 chair centres and the 76 block centres at six aspect ratios. Geometry tests also check aisle labels, scoreboards, roof clearances, field placement and deterministic spectator layout.
- Before treating the experience as ready for a venue audience, test the full route on a physical phone and a hardware-accelerated desktop. Check GPU frame pacing, readable text at actual scale, finger accuracy near the outer aisles and comfort during the longest turn. The 3D seat map still requires a pointing device or touch for seat selection.
