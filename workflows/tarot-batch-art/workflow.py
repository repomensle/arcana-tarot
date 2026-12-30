"""
Antigravity Batch Tarot Artwork Generation Workflow (Style-Locked)
------------------------------------------------------------------
Orchestrates chunked parallel generation + multimodal style QA + automatic 2:3 WebP
normalization into public/cards/, strictly anchored to reference/style-ref-03-empress.jpg.

Run via run_workflow(ScriptPath=".../workflows/tarot-batch-art/workflow.py", Args={...}).
"""

import json
import os
from datetime import datetime, timezone
from pathlib import Path

BASE_CWD = Path.cwd().resolve()
if (BASE_CWD / "style-spec.json").is_file():
    WORKFLOW_DIR = BASE_CWD
elif (BASE_CWD / "workflows/tarot-batch-art/style-spec.json").is_file():
    WORKFLOW_DIR = BASE_CWD / "workflows/tarot-batch-art"
else:
    WORKFLOW_DIR = Path("/Users/taveywon/.gemini/antigravity/scratch/tarot-app/workflows/tarot-batch-art")
STYLE_SPEC_PATH = WORKFLOW_DIR / "style-spec.json"
MANIFEST_PATH = WORKFLOW_DIR / "cards-manifest.json"
NORMALIZE_SCRIPT = WORKFLOW_DIR / "scripts" / "normalize_card.py"
PUBLIC_CARDS_DIR = (WORKFLOW_DIR / "../../public/cards").resolve()
OUT_DIR = WORKFLOW_DIR / "out"

SAMPLE_CODES = ["card-back", "00-the-fool", "01-the-magician"]


def load_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def build_prompt(spec: dict, card: dict) -> str:
    style = spec["styleLock"]
    palette_lines = "; ".join(f"{k}: {v}" for k, v in style["palette"].items())
    negatives = "; ".join(spec["negativeRules"])

    if card["group"] == "back":
        return (
            f"Create a vertical 2:3 (1024x1536) tarot CARD BACK illustration strictly matching the exact artistic style, "
            f"aged warm parchment paper patina, fine dark sepia ink linework, watercolor wash texture, antique burnished gold filigree, "
            f"and deep midnight slate-indigo palette of the reference image.\n\n"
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
        f"fine dark sepia ink linework, delicate watercolor washes, and muted vintage palette of the reference card (III - THE EMPRESS).\n\n"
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


def select_cards(manifest: list, req_args: dict) -> tuple[list, list]:
    card_ids = req_args.get("card_ids") or []
    batch = req_args.get("batch", "sample")
    skip_existing = bool(req_args.get("skip_existing", True))
    max_cards = int(req_args.get("max_cards", 10))

    if card_ids:
        wanted = {str(x).strip().lower() for x in card_ids}
        selected = [
            c
            for c in manifest
            if str(c["id"]).lower() in wanted or c["code"].lower() in wanted
        ]
    elif batch == "sample":
        by_code = {c["code"]: c for c in manifest}
        selected = [by_code[code] for code in SAMPLE_CODES if code in by_code]
    elif batch == "all":
        selected = list(manifest)
    else:
        selected = [c for c in manifest if c["group"] == batch]

    skipped = []
    todo = []
    for c in selected:
        dest = PUBLIC_CARDS_DIR / c["outputFile"]
        if skip_existing and dest.is_file():
            skipped.append(c["code"])
        else:
            todo.append(c)

    if len(todo) > max_cards:
        log(f"Capping batch from {len(todo)} pending cards to max_cards={max_cards} (rerun to continue seamlessly).")
        todo = todo[:max_cards]

    return todo, skipped


def chunk_list(items: list, size: int) -> list:
    return [items[i : i + size] for i in range(0, len(items), size)]


CARD_RESULT_SCHEMA = {
    "type": "object",
    "required": ["code", "status", "output_path", "qa_score", "attempts", "qa_notes"],
    "properties": {
        "code": {"type": "string"},
        "status": {"type": "string", "enum": ["passed", "passed_with_warning", "failed"]},
        "output_path": {"type": "string"},
        "qa_score": {"type": "integer", "minimum": 0, "maximum": 10},
        "attempts": {"type": "integer", "minimum": 1},
        "qa_notes": {"type": "string"},
    },
}


# ---------------------------------------------------------------------------
# Phase 1: Load Style Spec & Resolve Batch Plan
# ---------------------------------------------------------------------------
phase("Plan Batch")
spec = load_json(STYLE_SPEC_PATH)
manifest = load_json(MANIFEST_PATH)
ref_image_path = str((WORKFLOW_DIR / spec["referenceImage"]).resolve())
all_ref_paths = [
    str((WORKFLOW_DIR / p).resolve())
    for p in spec.get("referenceImages", [spec["referenceImage"]])
]
qa_rubric_text = "\n".join(f"  - {item}" for item in spec["qaRubric"]["criteria"])
qa_threshold = int(spec["qaRubric"]["passThreshold"])

concurrency = max(1, min(6, int(args.get("concurrency", 3))))
qa_strict = bool(args.get("qa_strict", True))
max_retries = max(0, min(2, int(args.get("max_retries", 1))))

todo_cards, skipped_codes = select_cards(manifest, args)
log(f"Reference anchor: {ref_image_path}")
log(f"Target dir: {PUBLIC_CARDS_DIR}")
log(f"Selected {len(todo_cards)} card(s) to generate, skipped {len(skipped_codes)} existing card(s).")

if skipped_codes:
    log("Skipped existing:", ", ".join(skipped_codes[:12]) + (" ..." if len(skipped_codes) > 12 else ""))


def build_worker_prompt(card: dict) -> str:
    art_prompt = build_prompt(spec, card)
    qa_block = (
        f"2. Visual Style QA (STRICT):\n"
        f"   - Call `read_file` on BOTH the generated image and the reference image (`{ref_image_path}`) to compare side-by-side.\n"
        f"   - Score 0–10 against these 5 criteria (2 pts each):\n{qa_rubric_text}\n"
        f"   - CRITICAL AUTO-FAIL triggers (MUST RETRY if ANY occurs):\n"
        f"     * TOP OVERFLOW / CLIPPING: Inspect the very top edge pixel-by-pixel — the highest crown/apex of the top golden arch MUST have a clear, unbroken warm parchment strip above it (approx 2.5%–3.5% margin). If the arch apex touches or gets cut off by the top edge, AUTO-FAIL!\n"
        f"     * BORDER CLIPPING: Any of the 4 outer edges missing its clean parchment border or corner filigree.\n"
        f"     * WASHED-OUT COLOR: Palette looks dusty/faded grey instead of rich, slightly elevated jewel-toned vintage watercolor (deep sapphire-indigo sky, rich crimson, warm luminous gold, lively botanical green).\n"
        f"     * TEXT ERROR: Misspelled or garbled text (must be exact top=\"{card['topLabel']}\", bottom=\"{card['bottomTitle']}\"), or for card-back any visible text / broken 180° symmetry.\n"
        f"   - If score < {qa_threshold} or any auto-fail occurs (and attempts <= {max_retries}), re-invoke `image-generator` with the reference image AND the specific defect corrections. Up to {max_retries} retry(s).\n"
        if qa_strict
        else "2. Visual QA is disabled for this run; proceed directly to conversion after generation.\n"
    )

    return f"""Generate and finalize tarot card `{card['code']}` ({card['nameZh']} / {card['bottomTitle'] or 'Card Back'}).

Required steps (execute carefully, no shortcuts):
1. Invoke the `image-generator` subagent via `invoke_subagent` (`TypeName="image-generator"`, `Role="Tarot Artist {card['code']}"`).
   If `image-generator` fails with a transient 503 / UNAVAILABLE / rate-limit error, retry invoking `image-generator` up to 2 times before reporting failure.
   Pass it this exact brief and instruct it to strictly reference `{ref_image_path}` for art style, parchment texture, rich jewel-toned vintage color palette, sepia ink linework, and unclipped Art Nouveau celestial arch frame, generating a `2:3` vertical image:

--- BEGIN ART BRIEF ---
Reference style anchor images (MUST strictly match the shared Art Nouveau frame, 4-sided warm parchment margin, unclipped top arch, fine dark sepia ink linework, and rich vintage watercolor patina across all 3 anchors):
{chr(10).join(f"- {p}" for p in all_ref_paths)}

Aspect ratio: 2:3 vertical (1024x1536)

{art_prompt}
--- END ART BRIEF ---

{qa_block}
3. Convert and install the winning generated image into `public/cards/` by running:
   `python3 "{NORMALIZE_SCRIPT}" convert "<generated_image_abs_path>" "{card['code']}"`
   Verify exit code 0 and JSON output `"ok": true`.

4. Call `finish` with:
   - `code`: "{card['code']}"
   - `status`: "passed" if qa_score >= {qa_threshold} (or QA skipped), "passed_with_warning" if saved after retries with score < {qa_threshold}, or "failed" if generation/conversion failed.
   - `output_path`: the saved WebP path from `normalize_card.py` (or empty string on failure)
   - `qa_score`: integer 0–10
   - `attempts`: total generation attempts used
   - `qa_notes`: concise 1–2 sentence Chinese QA note describing visual consistency and any minor caveats.
"""


# ---------------------------------------------------------------------------
# Phase 2: Chunked Parallel Generation + Style QA
# ---------------------------------------------------------------------------
results = []

if todo_cards:
    chunks = chunk_list(todo_cards, concurrency)
    phase(f"Generate {len(todo_cards)} Card(s) in {len(chunks)} Chunk(s)")

    async def run_chunk(chunk: list):
        return await parallel(
            chunk,
            lambda card: agent(
                build_worker_prompt(card),
                schema=CARD_RESULT_SCHEMA,
                role=f"Art {card['code']}",
                type_name="self",
                model="flash",
            ),
        )

    async def run_all_chunks(scope):
        flat = []
        for idx, chunk in enumerate(chunks, start=1):
            chunk_res = await run_chunk(chunk)
            flat.extend(chunk_res)
            # Circuit breaker: stop immediately if image quota (429 / RESOURCE_EXHAUSTED) is hit
            quota_hit = any(
                r["status"] == "failed"
                and any(
                    tok in r.get("qa_notes", "").lower()
                    for tok in ("resource_exhausted", "429", "配额", "quota", "exhausted")
                )
                for r in chunk_res
            )
            if quota_hit and idx < len(chunks):
                log(
                    f"Quota limit detected in chunk {idx}/{len(chunks)}; stopping remaining chunks early to save tokens. "
                    f"Completed cards are saved — rerun with skip_existing=true after quota resets."
                )
                break
        log("Workflow tokens used:", tokens_used(scope)["total_tokens"])
        return flat

    # Generous per-card wall-clock budget (~180s per chunk) while still guarding against runaways
    max_wall_seconds = max(300, len(chunks) * 240)
    try:
        results = await with_budget(
            run_all_chunks,
            max_agents=len(todo_cards) + 2,
            max_seconds=max_wall_seconds,
        )
    except BudgetExceeded as exc:
        log(f"Stopped early by budget guard: {exc}")
        log("Completed cards are already saved in public/cards/; rerun with skip_existing=true to resume.")
else:
    log("No pending cards to generate for this selection.")


# ---------------------------------------------------------------------------
# Phase 3: Summary Report
# ---------------------------------------------------------------------------
phase("Summary Report")
passed = [r for r in results if r["status"] == "passed"]
warned = [r for r in results if r["status"] == "passed_with_warning"]
failed = [r for r in results if r["status"] == "failed"]

OUT_DIR.mkdir(parents=True, exist_ok=True)
report = {
    "timestamp": datetime.now(timezone.utc).isoformat(),
    "args": args,
    "referenceImage": ref_image_path,
    "counts": {
        "requested": len(todo_cards),
        "skipped_existing": len(skipped_codes),
        "passed": len(passed),
        "passed_with_warning": len(warned),
        "failed": len(failed),
    },
    "skipped_codes": skipped_codes,
    "results": results,
}
report_path = OUT_DIR / "last-run-report.json"
report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")

log(
    f"Done — passed: {len(passed)}, warning: {len(warned)}, failed: {len(failed)}, "
    f"skipped: {len(skipped_codes)}"
)
for r in results:
    log(f"  [{r['status']}] {r['code']} (QA {r['qa_score']}/10, attempts={r['attempts']}) — {r['qa_notes']}")
log(f"Full report saved to: {report_path}")
print(json.dumps(report["counts"], ensure_ascii=False))
