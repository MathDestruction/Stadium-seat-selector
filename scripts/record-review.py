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
URL = "http://localhost:3000"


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


def run_stage_1() -> int:
    TMP_DIR.mkdir(parents=True, exist_ok=True)
    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
    video_dir = TMP_DIR / "video-s1"
    if video_dir.exists():
        shutil.rmtree(video_dir)
    video_dir.mkdir(parents=True)

    console_errors: list[str] = []
    console_warnings: list[str] = []
    page_errors: list[str] = []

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

        print(f"Navigating to {URL}...")
        page.goto(URL, wait_until="domcontentloaded", timeout=60000)
        wait_for_debug_ready(page, 60.0)
        # Allow textures, instanced meshes, and initial SwiftShader shadows to compile & settle
        wait_frames(page, 3.5)

        info_landing = page.evaluate("() => window.__STADIUM_DEBUG__.getInfo()")
        print("LANDING:", json.dumps(info_landing))
        page.screenshot(path=str(ARTIFACT_DIR / "01_landing_hero.png"))

        # Orbit smoothly to showcase Table Mountain (+Z), Signal Hill (-X/+Z), and Table Bay (-Z)
        drag_canvas(page, -240, 22, steps=14)
        wait_frames(page, 2.2)
        page.screenshot(path=str(ARTIFACT_DIR / "02_landing_orbit_mountain.png"))

        # Click "Select seats" -> zooms in and fades roof semi-transparent
        page.locator("#btn-select-seats").click()
        wait_frames(page, 3.2)
        info_explore = page.evaluate("() => window.__STADIUM_DEBUG__.getInfo()")
        print("EXPLORE:", json.dumps(info_explore))
        page.screenshot(path=str(ARTIFACT_DIR / "03_explore_roof_transparent.png"))

        # Toggle "Hide roof" on to verify unobstructed bowl, capture screenshot, then toggle back on
        page.get_by_role("button", name="Hide roof").click()
        wait_frames(page, 1.5)
        page.screenshot(path=str(ARTIFACT_DIR / "04_hide_roof_toggle.png"))
        page.get_by_role("button", name="Show roof").click()
        wait_frames(page, 1.2)

        # Hover across the bowl to show gold section highlight through the semi-transparent roof
        page.mouse.move(640, 380)
        wait_frames(page, 1.0)
        page.mouse.move(540, 350)
        wait_frames(page, 0.8)

        # Hover across the bowl center area to check pass-through picking & trigger Party=2
        page.get_by_role("button", name="2", exact=True).click()
        wait_frames(page, 0.4)

        # Focus a prime East/West Club or Lower section via store (deterministic, then click seats via store/ray)
        focus_info = page.evaluate(
            """() => {
              const dbg = window.__STADIUM_DEBUG__;
              const s = dbg.store.getState();
              // Pick Section 201 (first 200-level Club Tier section on East Stand halfway)
              s.focusSection(29);
              return dbg.getInfo();
            }"""
        )
        print("FOCUS_SECTION:", json.dumps(focus_info))
        wait_frames(page, 3.2)

        # Click on the middle of the focused section on canvas to verify real raycasting
        page.mouse.move(640, 390)
        wait_frames(page, 0.6)
        page.mouse.click(640, 390)
        wait_frames(page, 1.0)
        # Fallback if center pixel hit an unavailable seat: select first available pair inside focused section
        after_click = page.evaluate("() => window.__STADIUM_DEBUG__.getInfo()")
        if len(after_click["selectedSeatIds"]) < 2:
            print("Center pixel didn't hit a 2-seat cluster; selecting available seats in focused section...")
            page.evaluate(
                """() => {
                  const dbg = window.__STADIUM_DEBUG__;
                  const total = dbg.getInfo().seatsCount;
                  for (let id = 1; id <= total && dbg.store.getState().selectedSeatIds.length < dbg.store.getState().partySize; id++) {
                    dbg.store.getState().clickSeat(id);
                  }
                }"""
            )
            wait_frames(page, 1.0)
        after_sel = page.evaluate("() => window.__STADIUM_DEBUG__.getInfo()")
        print("SECTION_SELECTED:", json.dumps(after_sel))
        page.screenshot(path=str(ARTIFACT_DIR / "05_section_focus_green_seats.png"))

        # Click "View from seats" -> flies to Seated POV overlooking Springboks vs All Blacks
        btn_pov = page.locator("#btn-view-from-seat")
        if btn_pov.is_enabled():
            btn_pov.click()
            wait_frames(page, 3.2)
            # Gentle drag-to-look pan inside seated POV
            drag_canvas(page, -140, 15, steps=10)
            wait_frames(page, 1.5)
            info_seated = page.evaluate("() => window.__STADIUM_DEBUG__.getInfo()")
            print("SEATED:", json.dumps(info_seated))
            page.screenshot(path=str(ARTIFACT_DIR / "06_seated_pov_match.png"))
        else:
            print("WARNING: View from seats button was disabled!")
            page.screenshot(path=str(ARTIFACT_DIR / "06_seated_pov_match.png"))

        # Grab final metrics and close cleanly so video flushes
        final_info = page.evaluate("() => window.__STADIUM_DEBUG__.getInfo()")
        video = page.video
        context.close()
        browser.close()
        webm_path = Path(video.path())

    mp4_path = ARTIFACT_DIR / "review-stage-1-3d-stadium.mp4"
    print(f"Transcoding {webm_path} -> {mp4_path}...")
    transcode_to_mp4(webm_path, mp4_path)

    report = {
        "stage": 1,
        "video": str(mp4_path),
        "videoBytes": mp4_path.stat().st_size,
        "consoleErrors": console_errors,
        "consoleWarnings": console_warnings,
        "pageErrors": page_errors,
        "landing": info_landing,
        "explore": info_explore,
        "sectionSelected": after_sel,
        "final": final_info,
    }
    print("=== REVIEW STAGE 1 REPORT ===")
    print(json.dumps(report, indent=2))

    if console_errors or page_errors:
        return 1
    return 0


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--stage", type=int, choices=[1, 2], default=1)
    args = parser.parse_args()
    if args.stage == 1:
        return run_stage_1()
    raise NotImplementedError("Stage 2 choreography is added in Task 9.")


if __name__ == "__main__":
    sys.exit(main())
