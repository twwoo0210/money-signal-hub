#!/usr/bin/env python3
"""Unified Quality Gate for money-signal-hub:
1) humanize-korean metrics_v2 (ending_comma_rate z-score <= +1.8, conclusion_pivot_count <= 1)
2) v73_growth_playbook lexicon & AI cliché zero-tolerance ban
3) AI-crutch caps (~거든요 <= 2, ~죠. <= 3, ~셈이죠 <= 1)
4) Title monotony check ('조건' in <= 1 title, no hollow endings)
5) Visual luminance gate (>= 135.0 on public/og-card.png and public/charts/*.png)
"""
from __future__ import annotations

import re
import sys
from pathlib import Path
from PIL import Image, ImageStat

ROOT = Path(__file__).resolve().parent.parent
GUIDES_DIR = ROOT / "src" / "content" / "guides"
CHARTS_DIR = ROOT / "public" / "charts"
PREVIEW_DIR = ROOT / "public" / "toolkit-preview"
OG_CARD = ROOT / "public" / "og-card.png"
SHORTS_COPY = ROOT / "monetization-kit" / "shorts" / "00_DEPLOY_COPY_THREADS_BLIND_SHORTS.md"

METRICS_DIR = Path(r"C:\Users\twwoo\.gemini\config\skills\humanize-korean\references")
if METRICS_DIR.is_dir():
    sys.path.insert(0, str(METRICS_DIR))
    import metrics_v2  # type: ignore
else:
    metrics_v2 = None

BANNED_WORDS = [
    "충격",
    "경악",
    "소름",
    "무조건",
    "대박",
    "폭탄",
    "초토화",
    "완벽 정리",
    "총정리",
    "킥",
    "엣지",
    "인사이트",
    "5-in-1",
]
HOLLOW_TITLE_ENDINGS = ("알아볼까?", "알아보자", "살펴보니", "알아봅니다")


def split_frontmatter(raw: str) -> tuple[str, str]:
    if raw.startswith("---"):
        parts = raw.split("---", 2)
        if len(parts) == 3:
            return parts[1], parts[2]
    return "", raw


def extract_title(fm: str) -> str:
    m = re.search(r'^title:\s*"([^"]+)"', fm, re.M)
    return m.group(1) if m else ""


def mean_luma(img_path: Path) -> float:
    with Image.open(img_path) as im:
        gray = im.convert("L")
        return float(ImageStat.Stat(gray).mean[0])


def main() -> int:
    failures: list[str] = []
    guides = sorted(GUIDES_DIR.glob("*.md"))
    if len(guides) < 16:
        failures.append(f"Expected >= 16 guides, found {len(guides)}")

    jogeon_titles: list[str] = []
    for gp in guides:
        raw = gp.read_text(encoding="utf-8")
        fm, body = split_frontmatter(raw)
        title = extract_title(fm)

        if "조건" in title:
            jogeon_titles.append(f"{gp.name}: {title}")
        for end in HOLLOW_TITLE_ENDINGS:
            if title.endswith(end):
                failures.append(f"{gp.name}: hollow title ending '{end}' in '{title}'")

        for bw in BANNED_WORDS:
            if bw in raw:
                failures.append(f"{gp.name}: banned lexicon '{bw}' found")

        geodeun = len(re.findall(r"거든요", body))
        jyo = len(re.findall(r"죠\.", body))
        sem = len(re.findall(r"셈이죠", body))
        if geodeun > 2 or jyo > 3 or sem > 1:
            failures.append(
                f"{gp.name}: AI crutch cap exceeded (거든요={geodeun}, 죠.={jyo}, 셈이죠={sem})"
            )

        if metrics_v2 is not None:
            m = metrics_v2.compute_all(body)
            ec_z = m["z_scores"].get("ending_comma_rate")
            piv = m["metrics"].get("conclusion_pivot_count", 0)
            if ec_z is not None and ec_z > 1.8:
                failures.append(f"{gp.name}: ending_comma_rate z={ec_z:+.2f} > +1.80")
            if piv > 1:
                failures.append(f"{gp.name}: conclusion_pivot_count={piv} > 1")

    if len(jogeon_titles) > 1:
        failures.append(f"'조건' appears in {len(jogeon_titles)} guide titles (>1): {jogeon_titles}")

    if SHORTS_COPY.is_file():
        sc_raw = SHORTS_COPY.read_text(encoding="utf-8")
        for bw in BANNED_WORDS:
            if bw in sc_raw:
                failures.append(f"{SHORTS_COPY.name}: banned lexicon '{bw}' found")

    visual_targets = [OG_CARD] + sorted(CHARTS_DIR.glob("*.png")) + sorted(PREVIEW_DIR.glob("*.png"))
    for vp in visual_targets:
        if not vp.is_file():
            failures.append(f"Missing visual file: {vp}")
            continue
        luma = mean_luma(vp)
        if luma < 135.0:
            failures.append(f"Visual luminance < 135.0: {vp.name} ({luma:.1f})")

    if failures:
        print("QUALITY AUDIT FAILED:")
        for f in failures:
            print(" -", f)
        return 1

    print(
        f"QUALITY AUDIT OK: {len(guides)} guides passed (0 banned words, <=1 '조건' title, "
        f"humanize metrics_v2 & crutch caps OK), {len(visual_targets)} bright editorial PNGs (luma>=135)."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
