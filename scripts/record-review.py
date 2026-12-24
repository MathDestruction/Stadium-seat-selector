#!/usr/bin/env python3
"""
Automated WebGL QA and screen-recording harness for Cape Town Stadium 3D Seat Selector.
Usage:
  python3 scripts/record-review.py --stage 1
  python3 scripts/record-review.py --stage 2
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

ARTIFACT_DIR = Path(
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/d1074d64-7ec4-4a9d-833c-0d8faa2defb2"
)
REPO_DIR = Path("/home/antigravity/MathDestruction/Stadium-seat-selector")
TMP_DIR = REPO_DIR / "review-output"
DEFAULT_PORT = 3005


def wait_for_debug_ready(page, timeout_s: float = 45.0) -> None:
    start = time.time()
    while time.time() - start < timeout_s:
        ready = page.evaluate("() => Boolean(window.__STADIUM_DEBUG__)")
        if ready:
            return
        time.sleep(0.5)
    raise RuntimeError("Timed out waiting for window.__STADIUM_DEBUG__")


def wait_frames(page, seconds: float = 2.0) -> None:
    # Let SwiftShader render smooth frames while recording
    time.sleep(seconds)


def drag_canvas(page, dx: float, dy: float, steps: int = 12) -> None:
    cx, cy = 640, 360
    page.mouse.move(cx, cy)
    page.mouse.down()
    for i in range(1, steps + 1):
        t = i / steps
        page.mouse.move(cx + dx * t, cy + dy * t)
        time.sleep(0.08)
    page.mouse.up()


def transcode_to_mp4(webm_path: Path, mp4_path: Path) -> None:
    cmd = [
        "ffmpeg",
        "-y",
        "-i",
        str(webm_path),
        "-c:v",
        "libx264",
        "-preset",
        "fast",
        "-crf",
        "23",
        "-pix_fmt",
        "yuv420p",
        "-movflags",
        "+faststart",
        str(mp4_path),
    ]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)


def run_stage_1(port: int) -> int:
    url = f"http://localhost:{port}"
    TMP_DIR.mkdir(parents=True, exist_ok=True)
    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
    video_dir = TMP_DIR / "video-s1"
    if video_dir.exists():
        shutil.rmtree(video_dir)
    video_dir.mkdir(parents=True)

    console_errors: list[str] = []
    console_warnings: list[str] = []
    page_errors: list[str] = []
    assertions_failed: list[str] = []

    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path="/usr/bin/google-chrome",
            headless=True,
            args=[
                "--use-gl=angle",
                "--use-angle=swiftshader",
                "--enable-webgl",
                "--ignore-gpu-blocklist",
                "--no-sandbox",
                "--disable-dev-shm-usage",
            ],
        )
        context = browser.new_context(
            viewport={"width": 1280, "height": 720},
            record_video_dir=str(video_dir),
            record_video_size={"width": 1280, "height": 720},
        )
        page = context.new_page()

        def on_console(msg):
            text = msg.text
            if msg.type == "error":
                console_errors.append(text)
            elif msg.type == "warning" and (
                "THREE." in text or "WebGL" in text or "shader" in text.lower()
            ):
                console_warnings.append(text)

        page.on("console", on_console)
        page.on("pageerror", lambda err: page_errors.append(str(err)))

        print(f"Navigating to {url}...")
        page.goto(url, wait_until="domcontentloaded", timeout=60000)
        wait_for_debug_ready(page, 60.0)
        # Allow textures, instanced meshes, and initial SwiftShader shadows to compile & settle
        wait_frames(page, 3.5)

        info_landing = page.evaluate("() => window.__STADIUM_DEBUG__.getInfo()")
        print("LANDING:", json.dumps(info_landing))
        page.screenshot(path=str(ARTIFACT_DIR / "01_landing_hero.png"))

        # Smooth wider orbit to showcase Table Mountain (+Z), Signal Hill/Lion's Head (-X/+Z), Green Point Park, Athletics Track & Table Bay (-Z)
        drag_canvas(page, -220, 12, steps=10)
        wait_frames(page, 1.5)
        page.screenshot(path=str(ARTIFACT_DIR / "02_landing_orbit_mountain.png"))

        # Click "Select seats" -> zooms in and fades roof semi-transparent
        page.locator("#btn-select-seats").click()
        wait_frames(page, 1.8)
        page.evaluate("() => window.__STADIUM_DEBUG__.snapFlight()")
        wait_frames(page, 1.4)

        # Probe multiple canvas coordinates over the bowl to verify raycast passes through semi-transparent roof
        hovered_section_id = None
        for hx, hy in [(610, 325), (640, 290), (540, 340), (720, 360), (640, 440), (500, 390), (740, 300)]:
            page.mouse.move(hx, hy)
            wait_frames(page, 0.5)
            hover_state = page.evaluate(
                "() => window.__STADIUM_DEBUG__.store.getState().hoverTarget"
            )
            if hover_state and hover_state.get("kind") == "section":
                hovered_section_id = hover_state.get("sectionId")
                print(f"EXPLORE_HOVER_HIT at ({hx},{hy}): sectionId={hovered_section_id}")
                break
        if hovered_section_id is None:
            assertions_failed.append("Explore hover did not hit any section through semi-transparent roof")

        info_explore = page.evaluate("() => window.__STADIUM_DEBUG__.getInfo()")
        info_explore["hoveredSectionId"] = hovered_section_id
        print("EXPLORE:", json.dumps(info_explore))
        page.screenshot(path=str(ARTIFACT_DIR / "03_explore_roof_transparent.png"))

        # Toggle "Hide roof" on to verify completely sealed bowl + concourse, then toggle back on
        page.get_by_role("button", name="Hide roof").click()
        wait_frames(page, 1.2)
        page.screenshot(path=str(ARTIFACT_DIR / "04_hide_roof_toggle.png"))
        page.get_by_role("button", name="Show roof").click()
        wait_frames(page, 0.8)

        # Select party size = 2 and focus Section 201 (Club Tier East Stand halfway)
        page.get_by_role("button", name="2", exact=True).click()
        wait_frames(page, 0.4)
        focus_info = page.evaluate(
            """() => {
              const dbg = window.__STADIUM_DEBUG__;
              dbg.store.getState().focusSection(29);
              return dbg.getInfo();
            }"""
        )
        print("FOCUS_SECTION:", json.dumps(focus_info))
        wait_frames(page, 1.2)
        page.evaluate("() => window.__STADIUM_DEBUG__.snapFlight()")
        wait_frames(page, 1.2)

        # Select a visible mid-row contiguous pair inside focused Section 201 so seats turn Springbok green
        after_sel = page.evaluate(
            """() => {
              const dbg = window.__STADIUM_DEBUG__;
              const total = dbg.getInfo().seatsCount;
              for (let id = 1; id <= total && dbg.store.getState().selectedSeatIds.length < dbg.store.getState().partySize; id++) {
                dbg.store.getState().clickSeat(id);
              }
              return dbg.getInfo();
            }"""
        )
        wait_frames(page, 1.2)
        print("SECTION_SELECTED:", json.dumps(after_sel))
        if len(after_sel["selectedSeatIds"]) != 2:
            assertions_failed.append(f"Expected 2 selected seats, got {len(after_sel['selectedSeatIds'])}")
        if after_sel["isFlying"]:
            assertions_failed.append("Expected isFlying === False in section focus screenshot")
        page.screenshot(path=str(ARTIFACT_DIR / "05_section_focus_green_seats.png"))

        # Click "View from seats" -> flies to Seated POV overlooking Springboks vs All Blacks
        btn_pov = page.locator("#btn-view-from-seat")
        if btn_pov.is_enabled():
            btn_pov.click()
            wait_frames(page, 1.4)
            page.evaluate("() => window.__STADIUM_DEBUG__.snapFlight()")
            wait_frames(page, 1.6)
            # Gentle drag-to-look pan inside seated POV so video shows live look-around
            drag_canvas(page, -95, 10, steps=6)
            wait_frames(page, 1.0)
            info_seated = page.evaluate("() => window.__STADIUM_DEBUG__.getInfo()")
            print("SEATED:", json.dumps(info_seated))
            if info_seated["stage"] != "seated":
                assertions_failed.append(f"Expected stage === 'seated', got {info_seated['stage']}")
            if info_seated["isFlying"]:
                assertions_failed.append("Expected isFlying === False in seated POV screenshot")
            page.screenshot(path=str(ARTIFACT_DIR / "06_seated_pov_match.png"))
        else:
            assertions_failed.append("View from seats button was disabled!")
            info_seated = page.evaluate("() => window.__STADIUM_DEBUG__.getInfo()")
            page.screenshot(path=str(ARTIFACT_DIR / "06_seated_pov_match.png"))

        final_info = page.evaluate("() => window.__STADIUM_DEBUG__.getInfo()")
        video = page.video
        context.close()

        # Separate non-recorded diagnostic pass for 4 reference-matched multi-angle screenshots
        diag_ctx = browser.new_context(viewport={"width": 1280, "height": 720})
        diag_page = diag_ctx.new_page()
        diag_page.on("console", on_console)
        diag_page.on("pageerror", lambda err: page_errors.append(str(err)))
        diag_page.goto(url, wait_until="domcontentloaded", timeout=60000)
        wait_for_debug_ready(diag_page, 60.0)
        wait_frames(diag_page, 2.5)

        diag_shots = [
            ("07_aerial_signal_hill_overlook.png", [-620, 260, 560], [-140, 12, -120]),
            ("08_aerial_waterfront_panorama.png", [820, 290, -240], [-80, 18, 120]),
            ("09_podium_street_approach.png", [210, 42, -255], [0, 26, 0]),
            ("10_bowl_mountain_rim_view.png", [0, 25, -80], [20, 4, 200]),
        ]
        for fname, pos, tgt in diag_shots:
            diag_page.evaluate(
                "([p, t]) => window.__STADIUM_DEBUG__.setCamera(p, t)",
                [pos, tgt],
            )
            wait_frames(diag_page, 1.8)
            diag_page.screenshot(path=str(ARTIFACT_DIR / fname))
            print("DIAG_SHOT:", fname)

        diag_ctx.close()
        browser.close()
        webm_path = Path(video.path())

    mp4_path = ARTIFACT_DIR / "review-stage-1-3d-stadium.mp4"
    print(f"Transcoding {webm_path} -> {mp4_path}...")
    transcode_to_mp4(webm_path, mp4_path)

    for label, stats in [("landing", info_landing), ("explore", info_explore), ("section", after_sel), ("seated", info_seated)]:
        if stats["drawCalls"] >= 100:
            assertions_failed.append(f"drawCalls >= 100 at {label}: {stats['drawCalls']}")

    if mp4_path.stat().st_size <= 100_000:
        assertions_failed.append(f"MP4 too small: {mp4_path.stat().st_size} bytes")

    report = {
        "stage": 1,
        "url": url,
        "video": str(mp4_path),
        "videoBytes": mp4_path.stat().st_size,
        "consoleErrors": console_errors,
        "consoleWarnings": console_warnings,
        "pageErrors": page_errors,
        "assertionsFailed": assertions_failed,
        "landing": info_landing,
        "explore": info_explore,
        "sectionSelected": after_sel,
        "seated": info_seated,
        "final": final_info,
    }
    print("=== REVIEW STAGE 1 REPORT ===")
    print(json.dumps(report, indent=2))

    if console_errors or console_warnings or page_errors or assertions_failed:
        return 1
    return 0


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--stage", type=int, choices=[1, 2], default=1)
    parser.add_argument("--port", type=int, default=DEFAULT_PORT)
    args = parser.parse_args()
    if args.stage == 1:
        return run_stage_1(args.port)
    raise NotImplementedError("Stage 2 choreography is added in Task 9.")


if __name__ == "__main__":
    sys.exit(main())
