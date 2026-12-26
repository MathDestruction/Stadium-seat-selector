#!/usr/bin/env python3
"""Capture the matchday journey through real controls on a running Next server.

Requires Python Playwright with Chromium and FFmpeg. Each run has its own folder.
    python3 scripts/record-review.py --stage 1 --port 3000
    python3 scripts/record-review.py --port 3000 --phone --reduced-motion
"""

from __future__ import annotations

import argparse
import json
import shutil
import subprocess
import tempfile
from pathlib import Path
from time import monotonic

from playwright.sync_api import Locator, Page, sync_playwright

OUTPUT = Path(__file__).resolve().parents[1] / "review-output"

# Deliberately use screen coordinates. A camera, occlusion or hit-test regression
# should fail this walk even if the underlying store would accept the seat IDs.
DESKTOP = {"width": 1440, "height": 900}
PHONE = {"width": 390, "height": 844}
BLOCK_201 = {1440: (670, 203), 390: (95, 367)}
ROW_1_SEAT_1 = {1440: (284, 592), 390: (42, 472)}


def wait_for_view(page: Page, stage: str) -> dict:
    """Wait for the real endpoint, including on slow software renderers."""
    page.wait_for_function(
        """stage => {
          const state = window.__STADIUM_DEBUG__?.getInfo()
          return state?.stage === stage && !state.isFlying
        }""", arg=stage
    )
    page.evaluate("new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done(true))))")
    return page.evaluate("window.__STADIUM_DEBUG__.getInfo()")


def drag(page: Page, dx: int, dy: int) -> None:
    size = page.viewport_size
    x, y = size["width"] // 2, size["height"] // 2
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x + dx, y + dy, steps=8)
    page.mouse.up()


def read_contrast(control: Locator) -> float:
    return control.evaluate(
        """button => {
          function luminance(css) {
            const [r, g, b] = css.match(/[0-9.]+/g).slice(0, 3).map(channel => {
              const c = Number(channel) / 255
              return c <= .04045 ? c / 12.92 : Math.pow((c+.055)/1.055, 2.4)
            })
            return .2126*r + .7152*g + .0722*b
          }
          const css = getComputedStyle(button)
          const a = luminance(css.color), b = luminance(css.backgroundColor)
          return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)
        }"""
    )


def record(args: argparse.Namespace) -> int:
    size = PHONE if args.phone else DESKTOP
    width = size["width"]
    args.output.mkdir(exist_ok=True, parents=True)
    result = Path(tempfile.mkdtemp(prefix="phone-" if args.phone else "desktop-", dir=args.output))
    print("Saving", result, flush=True)
    errors: list[str] = []
    frames: dict[str, dict] = {}
    url = f"http://127.0.0.1:{args.port}"
    settings = "reduce" if args.reduced_motion else "no-preference"

    def check(condition: bool, message: str) -> None:
        if not condition:
            errors.append(message)

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path=args.chromium,
            args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] if args.software else [],
        )
        context = browser.new_context(
            viewport=size, has_touch=args.phone, reduced_motion=settings,
            record_video_dir=result, record_video_size=size,
        )
        page = context.new_page()
        page.set_default_timeout(360_000 if args.software else 60_000)

        def on_console(message) -> None:
            if message.type == "error" or (
                message.type == "warning" and any(w in message.text for w in ("THREE.", "WebGL", "shader"))
            ):
                errors.append(message.text)

        page.on("console", on_console)
        page.on("pageerror", lambda error: errors.append(str(error)))
        start = monotonic()

        def capture(name: str, stage: str) -> dict:
            info = wait_for_view(page, stage)
            check(info["stage"] == stage and not info["isFlying"], f"Unsettled camera at {name}")
            check(0 < info["drawCalls"] < 100, f"Draw call budget at {name}")
            info["elapsed"] = round(monotonic() - start, 2)
            page.screenshot(path=result / f"{name}.png")
            frames[name] = info
            print(name, info, flush=True)
            return info

        def press(label: str) -> None:
            button = page.get_by_role("button", name=label, exact=True)
            if args.phone:
                button.tap()
            else:
                button.click()

        def pick(point: tuple[int, int]) -> None:
            if args.phone:
                page.touchscreen.tap(*point)
            else:
                page.mouse.click(*point)

        page.goto(url, wait_until="domcontentloaded")
        page.locator("#btn-select-seats").wait_for()
        page.evaluate("document.fonts.ready")
        capture("01-arrival", "landing")
        if not args.phone:
            drag(page, -230, 15)
            capture("02-orbit", "landing")
        press("Select seats")
        capture("03-explore", "explore")
        if not args.phone:
            page.mouse.move(*BLOCK_201[width])
            page.get_by_role("tooltip").filter(has_text="Section 201").wait_for()
            capture("03b-hover", "explore")
        press("Hide roof")
        info = capture("04-open", "explore")
        contrast = read_contrast(page.get_by_role("button", name="Show roof"))
        check(info["hideRoof"], "Hide roof did not take effect")
        check(contrast >= 4.5, f"Show roof contrast was {contrast:.2f}")
        press("2")
        pick(BLOCK_201[width])
        info = capture("05a-section", "section")
        check(info["focusedSectionId"] == 29, "Pointer missed Section 201")
        action = page.locator("#btn-view-from-seat")
        check(action.is_disabled(), "Seat view should wait for the full party")
        inactive = read_contrast(action)
        check(inactive >= 4.5, f"Inactive seat view contrast was {inactive:.2f}")
        # Cross-fading both the label and the fill causes a low-contrast frame
        # even if each endpoint passes. Allow changes in scale on press.
        fades = action.evaluate("""el => getComputedStyle(el).transitionProperty
          .split(',').some(p => ['all', 'color', 'background-color'].includes(p.trim()))""")
        check(not fades, "Seat view colours should switch without a cross-fade")
        pick(ROW_1_SEAT_1[width])
        info = capture("05b-pair", "section")
        check(info["selectedSeatIds"] == [7561, 7562], "Expected Section 201, Row 1, Seats 1–2")
        check(action.is_enabled(), "Full party should enable the seat view")
        active = read_contrast(action)
        check(active >= 4.5, f"Active seat view contrast was {active:.2f}")
        press("View from seats")
        capture("06-view", "seated")
        if not args.phone:
            drag(page, -130, 5)
            capture("06b-pan", "seated")
        press("Row 1, Seat 2")
        press("Show roof")
        info = capture("07-seat-2", "seated")
        check(not info["hideRoof"], "Show roof did not restore the canopy")
        press("Change seats")
        info = capture("08-return", "section")
        check(info["selectedSeatIds"] == [7561, 7562], "Change seats lost the selection")
        video = page.video
        context.close()
        video.save_as(result / "walkthrough.webm")
        video.delete()

        if args.diagnostics:
            # Diagnostic viewpoints are separate from the real pointer walk.
            page = browser.new_page(viewport=DESKTOP, reduced_motion="reduce")
            page.set_default_timeout(180_000)
            page.on("console", on_console)
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.goto(url)
            page.locator("#btn-select-seats").wait_for()
            for name, position, target in [
                ("09-signal-hill", [-620, 260, 560], [-140, 12, -120]),
                ("10-waterfront", [820, 290, -240], [-80, 18, 120]),
                ("11-street", [210, 42, -255], [0, 26, 0]),
                ("12-rim", [0, 25, -80], [20, 4, 200]),
            ]:
                page.evaluate("([p,t]) => window.__STADIUM_DEBUG__.setCamera(p,t)", [position, target])
                capture(name, "landing")
        browser.close()

    subprocess.run([
        "ffmpeg", "-loglevel", "error", "-i", str(result / "walkthrough.webm"),
        "-c:v", "libx264", "-crf", "20", "-preset", "veryfast", "-pix_fmt", "yuv420p",
        "-movflags", "+faststart", str(result / "walkthrough.mp4")
    ], check=True)
    check((result / "walkthrough.mp4").stat().st_size > 100_000, "Incomplete MP4")
    report = dict(url=url, viewport=size, motion=settings, frames=frames, errors=errors,
                  roofContrast=round(contrast, 2),
                  seatViewContrast=dict(disabled=round(inactive, 2), enabled=round(active, 2)))
    (result / "report.json").write_text(json.dumps(report, indent=2) + "\n")
    print("Finished", result, errors)
    return int(bool(errors))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--stage", type=int, choices=[1], default=1)
    parser.add_argument("--port", type=int, default=3005)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    parser.add_argument("--phone", action="store_true")
    parser.add_argument("--reduced-motion", action="store_true")
    parser.add_argument("--software", action="store_true", help="Use SwiftShader on machines without a GPU")
    parser.add_argument("--diagnostics", action="store_true", help="Include four additional exterior angles")
    parser.add_argument("--chromium", default=shutil.which("chromium") or shutil.which("google-chrome"))
    raise SystemExit(record(parser.parse_args()))
