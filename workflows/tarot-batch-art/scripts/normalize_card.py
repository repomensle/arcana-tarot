#!/usr/bin/env python3
"""
Utilities for the tarot-batch-art workflow:
  - convert <src_image> <card_code>  : Normalize to exact 1024x1536 (2:3) WebP in public/cards/
  - status                           : Show completion progress across all 79 cards
  - export-prompts                   : Export all 79 assembled prompts to out/all-prompts.md & .jsonl
"""

import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

WORKFLOW_DIR = Path(__file__).resolve().parent.parent
STYLE_SPEC_PATH = WORKFLOW_DIR / "style-spec.json"
MANIFEST_PATH = WORKFLOW_DIR / "cards-manifest.json"
PUBLIC_CARDS_DIR = (WORKFLOW_DIR / "../../public/cards").resolve()
OUT_DIR = WORKFLOW_DIR / "out"

FFMPEG_CANDIDATES = [
    "/Users/taveywon/.local/bin/ffmpeg",
    shutil.which("ffmpeg") or "",
]


def find_ffmpeg() -> str:
    for candidate in FFMPEG_CANDIDATES:
        if candidate and os.path.isfile(candidate) and os.access(candidate, os.X_OK):
            return candidate
    raise RuntimeError("ffmpeg not found; expected at /Users/taveywon/.local/bin/ffmpeg or on PATH")


def load_spec_and_manifest():
    spec = json.loads(STYLE_SPEC_PATH.read_text(encoding="utf-8"))
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    return spec, manifest


def build_card_prompt(spec: dict, card: dict) -> str:
    style = spec["styleLock"]
    palette_lines = "; ".join(f"{k}: {v}" for k, v in style["palette"].items())
    negatives = "; ".join(spec["negativeRules"])

    if card["group"] == "back":
        return (
            f"Create a vertical 2:3 (1024x1536) tarot CARD BACK illustration strictly matching the exact artistic style, "
            f"aged warm parchment paper patina, fine dark sepia ink linework, watercolor wash texture, antique burnished gold filigree, "
            f"and deep midnight slate-indigo palette of the attached reference tarot card image.\n\n"
            f"[STYLE LOCK]\n"
            f"- Medium: {style['medium']}\n"
            f"- Palette: {palette_lines}\n\n"
            f"[CARD BACK FRAME & SYMMETRY LOCK]\n"
            f"- {spec['frameLock']['cardBack']}\n\n"
            f"[COMPOSITION]\n"
            f"- {card['scene']}\n\n"
            f"[STRICT PROHIBITIONS]\n"
            f"- {negatives}; ZERO text, ZERO letters, ZERO numbers anywhere on the card back."
        )

    return (
        f"Create a vertical 2:3 (1024x1536) tarot card illustration for '{card['bottomTitle']}' ({card['nameZh']}) "
        f"strictly matching the exact visual style, Art Nouveau ornamental border template, aged warm parchment paper grain, "
        f"fine dark sepia ink linework, delicate watercolor washes, and muted vintage palette of the attached reference card (III - THE EMPRESS).\n\n"
        f"[STYLE LOCK]\n"
        f"- Medium: {style['medium']}\n"
        f"- Palette: {palette_lines}\n"
        f"- Lighting & Atmosphere: {style['lightingAndAtmosphere']}\n"
        f"- Portraiture & Costume: {style['characterAesthetic']}\n\n"
        f"[EXACT FRAME & TYPOGRAPHY LOCK]\n"
        f"- {spec['frameLock']['cardFront']}\n"
        f"- Top arch center text (EXACT, antique gold serif): \"{card['topLabel']}\"\n"
        f"- Bottom crescent-flanked cartouche text (EXACT uppercase antique gold serif): \"{card['bottomTitle']}\"\n"
        f"- Keep all four outer parchment edges and golden Art Nouveau border completely intact and uncropped.\n\n"
        f"[CARD SUBJECT & CLASSIC ICONOGRAPHY]\n"
        f"- {card['scene']}\n\n"
        f"[STRICT PROHIBITIONS]\n"
        f"- {negatives}"
    )


def probe_image_size(src: Path) -> tuple[int, int]:
    proc = subprocess.run(
        ["sips", "-g", "pixelWidth", "-g", "pixelHeight", str(src)],
        capture_output=True,
        text=True,
        check=False,
    )
    width = 0
    height = 0
    for line in proc.stdout.splitlines():
        if "pixelWidth:" in line:
            width = int(line.split(":")[1].strip())
        elif "pixelHeight:" in line:
            height = int(line.split(":")[1].strip())
    return width, height


def cmd_convert(src_str: str, card_code: str) -> None:
    spec, manifest = load_spec_and_manifest()
    by_code = {c["code"]: c for c in manifest}
    if card_code not in by_code:
        raise SystemExit(f"Unknown card_code: {card_code}")

    src = Path(src_str).expanduser().resolve()
    if not src.is_file():
        raise SystemExit(f"Source image not found: {src}")

    card = by_code[card_code]
    out_spec = spec["outputSpec"]
    target_w = int(out_spec["width"])
    target_h = int(out_spec["height"])
    quality = int(out_spec["quality"])

    PUBLIC_CARDS_DIR.mkdir(parents=True, exist_ok=True)
    dest = PUBLIC_CARDS_DIR / card["outputFile"]
    tmp_dest = dest.with_suffix(".tmp.webp")

    src_w, src_h = probe_image_size(src)
    src_ratio = (src_w / src_h) if (src_w and src_h) else (target_w / target_h)
    target_ratio = target_w / target_h
    ratio_diff = abs(src_ratio - target_ratio) / target_ratio

    # NEVER crop ornamental borders: exact 2:3 scales directly; any slight deviation pads cleanly with parchment tone.
    if ratio_diff <= 0.005:
        vf = f"scale={target_w}:{target_h}:flags=lanczos"
        fit_mode = "scale_exact"
    else:
        vf = (
            f"scale={target_w}:{target_h}:force_original_aspect_ratio=decrease:flags=lanczos,"
            f"pad={target_w}:{target_h}:(ow-iw)/2:(oh-ih)/2:color=#EDE3D0"
        )
        fit_mode = "pad_parchment_preserve_border"

    ffmpeg = find_ffmpeg()
    proc = subprocess.run(
        [
            ffmpeg,
            "-y",
            "-i",
            str(src),
            "-vf",
            vf,
            "-c:v",
            "libwebp",
            "-quality",
            str(quality),
            "-compression_level",
            "5",
            str(tmp_dest),
        ],
        capture_output=True,
        text=True,
        check=False,
    )
    if proc.returncode != 0:
        if tmp_dest.exists():
            tmp_dest.unlink()
        raise SystemExit(f"ffmpeg conversion failed:\n{proc.stderr}")

    tmp_dest.replace(dest)
    result = {
        "ok": True,
        "code": card_code,
        "outputPath": str(dest),
        "sizeBytes": dest.stat().st_size,
        "sourceSize": [src_w, src_h],
        "outputSize": [target_w, target_h],
        "fitMode": fit_mode,
        "ratioDiffPct": round(ratio_diff * 100, 2),
    }
    print(json.dumps(result, ensure_ascii=False))


def cmd_status() -> None:
    _, manifest = load_spec_and_manifest()
    groups: dict[str, list[dict]] = {}
    for card in manifest:
        groups.setdefault(card["group"], []).append(card)

    total_done = 0
    summary = {}
    for group, cards in groups.items():
        done = [c["code"] for c in cards if (PUBLIC_CARDS_DIR / c["outputFile"]).is_file()]
        missing = [c["code"] for c in cards if c["code"] not in done]
        total_done += len(done)
        summary[group] = {"done": len(done), "total": len(cards), "missing": missing}

    print(
        json.dumps(
            {
                "cardsDir": str(PUBLIC_CARDS_DIR),
                "completed": total_done,
                "total": len(manifest),
                "groups": summary,
            },
            ensure_ascii=False,
            indent=2,
        )
    )


def cmd_export_prompts() -> None:
    spec, manifest = load_spec_and_manifest()
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    md_path = OUT_DIR / "all-prompts.md"
    jsonl_path = OUT_DIR / "all-prompts.jsonl"

    md_lines = [
        "# 塔罗牌全套 79 张风格锁定生图提示词清单",
        "",
        f"- 参考锚点图：`{spec['referenceImage']}` (`1024×1536`, `2:3`)",
        f"- 输出目录：`public/cards/` (`.webp`)",
        "",
    ]
    jsonl_lines = []

    for card in manifest:
        prompt = build_card_prompt(spec, card)
        md_lines.extend(
            [
                f"## {card['code']} — {card['nameZh']} (`{card['outputFile']}`)",
                "",
                "```text",
                prompt,
                "```",
                "",
            ]
        )
        jsonl_lines.append(
            json.dumps(
                {
                    "id": card["id"],
                    "code": card["code"],
                    "group": card["group"],
                    "nameZh": card["nameZh"],
                    "outputFile": card["outputFile"],
                    "topLabel": card["topLabel"],
                    "bottomTitle": card["bottomTitle"],
                    "referenceImage": str((WORKFLOW_DIR / spec["referenceImage"]).resolve()),
                    "aspectRatio": spec["outputSpec"]["aspectRatio"],
                    "prompt": prompt,
                },
                ensure_ascii=False,
            )
        )

    md_path.write_text("\n".join(md_lines), encoding="utf-8")
    jsonl_path.write_text("\n".join(jsonl_lines) + "\n", encoding="utf-8")
    print(
        json.dumps(
            {
                "ok": True,
                "count": len(manifest),
                "markdown": str(md_path),
                "jsonl": str(jsonl_path),
            },
            ensure_ascii=False,
        )
    )


def main():
    if len(sys.argv) < 2:
        raise SystemExit("Usage: normalize_card.py <convert <src> <code> | status | export-prompts>")
    cmd = sys.argv[1]
    if cmd == "convert":
        if len(sys.argv) != 4:
            raise SystemExit("Usage: normalize_card.py convert <src_image> <card_code>")
        cmd_convert(sys.argv[2], sys.argv[3])
    elif cmd == "status":
        cmd_status()
    elif cmd == "export-prompts":
        cmd_export_prompts()
    else:
        raise SystemExit(f"Unknown command: {cmd}")


if __name__ == "__main__":
    main()
