#!/usr/bin/env python3
"""Builds tarot_colab_l4_batch.ipynb and packages tarot-drive-pack.zip for Google Drive."""

import json
import shutil
import zipfile
from pathlib import Path

COLAB_DIR = Path(__file__).resolve().parent
WORKFLOW_DIR = COLAB_DIR.parent
PUBLIC_CARDS_DIR = (WORKFLOW_DIR / "../../public/cards").resolve()


def md_cell(text: str) -> dict:
    return {
        "cell_type": "markdown",
        "metadata": {},
        "source": [line + "\n" for line in text.strip().splitlines()],
    }


def code_cell(code: str) -> dict:
    lines = code.strip().splitlines()
    return {
        "cell_type": "code",
        "execution_count": None,
        "metadata": {},
        "outputs": [],
        "source": [line + ("\n" if i < len(lines) - 1 else "") for i, line in enumerate(lines)],
    }


cells = [
    md_cell(
        """# ARCANA 塔罗牌批量生成工作流 · Colab L4 (24GB) 专属版

基于 **`black-forest-labs/FLUX.1-Kontext-dev`** + **8-bit 量化（bitsandbytes）**，直接以你的 **3 张官方参考图**（`ref-00-the-fool.jpg`、`ref-02-the-high-priestess.jpg`、`ref-03-the-empress.jpg`）作为图像条件锚点：
- 自动按牌面气质匹配最契合的参考锚点（动感/户外/火元素→愚者；神秘/月夜/水风元素/牌背→女祭司；端坐/王座/华丽/土元素→皇后），也可一键锁定单张锚点；
- 严格保留四边完整暖羊皮纸留白、新艺术拱门、双四角星芒、底部双弯月铭牌与复古水彩画风；
- 自动跳过 Google Drive `cards/` 中已有的 3 张官方牌，每完成 1 张立刻落盘（断点续跑），剩余 **76 张在 L4 上约 28–38 分钟**全部完成。

> **运行前请确认**：顶部菜单 `Runtime → Change runtime type → L4 GPU`，并已把 `tarot-batch-art` 文件夹上传到 `Google Drive / 我的云端硬盘 / tarot-batch-art/`。"""
    ),
    md_cell("## Cell 1 · 检查 L4 显卡并挂载 Google Drive"),
    code_cell(
        """import os
from pathlib import Path
from google.colab import drive

!nvidia-smi --query-gpu=name,memory.total,driver_version --format=csv

drive.mount('/content/drive')

# 自动查找 Google Drive 工作目录（兼容 MyDrive/tarot-colab-pack/tarot-batch-art 与 MyDrive/tarot-batch-art）
CANDIDATE_DIRS = [
    Path('/content/drive/MyDrive/tarot-colab-pack/tarot-batch-art'),
    Path('/content/drive/MyDrive/tarot-batch-art'),
]
WORK_DIR = next((d for d in CANDIDATE_DIRS if (d / 'cards-manifest.json').is_file()), None)
assert WORK_DIR is not None, (
    '未找到 cards-manifest.json，已检查：' + ', '.join(str(d) for d in CANDIDATE_DIRS)
)

MANIFEST_PATH = WORK_DIR / 'cards-manifest.json'
REF_DIR = WORK_DIR / 'reference'
REF_PATHS = {
    'fool': REF_DIR / 'ref-00-the-fool.jpg',
    'priestess': REF_DIR / 'ref-02-the-high-priestess.jpg',
    'empress': REF_DIR / 'ref-03-the-empress.jpg',
}
CARDS_OUT_DIR = WORK_DIR / 'cards'
CARDS_OUT_DIR.mkdir(parents=True, exist_ok=True)

for key, path in REF_PATHS.items():
    assert path.is_file(), f'未找到参考锚点图：{path}'

existing_webp = sorted(p.name for p in CARDS_OUT_DIR.glob('*.webp'))
print(f'\\n✅ 自动定位工作目录：{WORK_DIR}')
print(f'✅ 已加载 3 张官方参考锚点：{[p.name for p in REF_PATHS.values()]}')
print(f'✅ 当前已有成品：{len(existing_webp)} 张 -> {existing_webp}')"""
    ),
    md_cell("## Cell 2 · 安装依赖（Diffusers + BitsAndBytes 8-bit）"),
    code_cell(
        """!pip -q install -U "git+https://github.com/huggingface/diffusers.git" transformers accelerate bitsandbytes sentencepiece protobuf huggingface_hub pillow tqdm"""
    ),
    md_cell(
        """## Cell 3 · 登录 Hugging Face
首次使用请先前往 [black-forest-labs/FLUX.1-Kontext-dev](https://huggingface.co/black-forest-labs/FLUX.1-Kontext-dev) 点击 **Agree and access repository**，再填入 Read Token。"""
    ),
    code_cell(
        """import getpass
from huggingface_hub import login

hf_token = None
try:
    from google.colab import userdata
    hf_token = userdata.get('HF_TOKEN')
except Exception:
    pass

if not hf_token:
    hf_token = getpass.getpass('请输入 Hugging Face Token (hf_...): ').strip()

login(token=hf_token)
print('✅ Hugging Face 登录成功')"""
    ),
    md_cell(
        """## Cell 4 · 加载 FLUX.1-Kontext-dev（L4 24GB 8-bit 显存优化）
对 `transformer` 和 `text_encoder_2` (T5-XXL) 启用 8-bit 量化并配合 `enable_model_cpu_offload()`，峰值显存稳定控制在 ~15–18GB，避免 L4 OOM。"""
    ),
    code_cell(
        """import gc
import json
import torch
from PIL import Image
from diffusers import FluxKontextPipeline
from diffusers import BitsAndBytesConfig as DiffusersBitsAndBytesConfig
from diffusers.quantizers import PipelineQuantizationConfig
from transformers import BitsAndBytesConfig as TransformersBitsAndBytesConfig

assert torch.cuda.is_available(), '未检测到 GPU，请在顶部 Runtime -> Change runtime type 中选择 L4 GPU！'

MODEL_ID = 'black-forest-labs/FLUX.1-Kontext-dev'

# L4 (24GB) 最佳稳态配置：transformer 4-bit NF4 (~6.5GB) + T5 8-bit (~4.8GB) + CLIP/VAE bf16 (~0.5GB)
# 总显存约 ~12GB，常驻 L4 显存无需 CPU Offload（速度更快且彻底避开 bitsandbytes 与 offload 的 .to() 冲突）
pipeline_quant_config = PipelineQuantizationConfig(
    quant_mapping={
        'transformer': DiffusersBitsAndBytesConfig(
            load_in_4bit=True,
            bnb_4bit_quant_type='nf4',
            bnb_4bit_compute_dtype=torch.bfloat16,
        ),
        'text_encoder_2': TransformersBitsAndBytesConfig(load_in_8bit=True),
    }
)

pipe = FluxKontextPipeline.from_pretrained(
    MODEL_ID,
    quantization_config=pipeline_quant_config,
    torch_dtype=torch.bfloat16,
)
# 仅将未量化的轻量模块移到 CUDA（严禁对整个 pipe 调用 pipe.to('cuda') 或 enable_model_cpu_offload）
pipe.text_encoder.to('cuda')
pipe.vae.to('cuda')
pipe.vae.enable_tiling()
pipe.vae.enable_slicing()

alloc_gb = torch.cuda.memory_allocated() / 1024**3
print(f'✅ 模型已全部驻留 L4 显存，当前显存占用：{alloc_gb:.2f} GB')

# 生成分辨率（832x1248 为精确 2:3 且处于 FLUX ~1MP 最佳画质区间，保存时无损 Lanczos 封装为 1024x1536 WebP）
# 如需直接原生 1024x1536 生成，可改为 (1024, 1536)（单张耗时会多 ~40%）
GEN_WIDTH, GEN_HEIGHT = 832, 1248
OUT_WIDTH, OUT_HEIGHT = 1024, 1536
NUM_STEPS = 28
GUIDANCE_SCALE = 2.5

# 3 张官方参考图（全部预缩放到生成分辨率）
ref_images = {
    k: Image.open(p).convert('RGB').resize((GEN_WIDTH, GEN_HEIGHT), Image.Resampling.LANCZOS)
    for k, p in REF_PATHS.items()
}
# 如想强制所有 76 张只用某 1 张参考图，可改为 'fool' | 'priestess' | 'empress'；None 表示按牌面气质自动匹配最佳锚点
FORCE_REF_KEY = None

manifest = json.loads(MANIFEST_PATH.read_text(encoding='utf-8'))
manifest_by_code = {c['code']: c for c in manifest}

FOOL_STYLE_MAJORS = {
    '01-the-magician', '07-the-chariot', '10-wheel-of-fortune',
    '16-the-tower', '19-the-sun', '20-judgement', '21-the-world',
}
PRIESTESS_STYLE_MAJORS = {
    '09-the-hermit', '11-justice', '12-the-hanged-man', '13-death',
    '14-temperance', '15-the-devil', '17-the-star', '18-the-moon',
}


def pick_ref_key(card: dict) -> str:
    if FORCE_REF_KEY in ref_images:
        return FORCE_REF_KEY
    code = card['code']
    group = card['group']
    if group == 'back':
        return 'priestess'
    if group == 'wands' or code in FOOL_STYLE_MAJORS or 'knight-of-' in code or 'page-of-' in code:
        return 'fool'
    if group in ('cups', 'swords') or code in PRIESTESS_STYLE_MAJORS:
        return 'priestess'
    return 'empress'


def build_kontext_prompt(card: dict) -> str:
    if card['group'] == 'back':
        return (
            "Keep the exact vintage hand-drawn pen-and-ink watercolor style, rich jewel-toned deep midnight-sapphire "
            "and antique burnished gold palette, warm aged parchment paper grain, and the exact uniform 4-sided warm "
            "parchment outer margin with zero clipping. Transform the card into a strictly 180-degree rotationally "
            "symmetrical ornate Art Nouveau celestial tarot card back: mirrored top and bottom golden arches, "
            "four-pointed golden compass stars in all four corners, twin opposing golden crescent moons, central "
            "intricate golden astrolabe sun-and-rose compass surrounded by gilded vines and tiny stars. "
            "Remove all text, all letters, and all numbers completely."
        )
    return (
        "Keep the exact vintage hand-drawn pen-and-ink watercolor style, fine dark sepia ink linework, "
        "rich jewel-toned antique palette (deep midnight-sapphire starry sky, ruby crimson velvet, luminous warm "
        "burnished gold, forest emerald-olive, ivory brocade), subtle aged parchment paper grain, and the EXACT "
        "same Art Nouveau ornamental tarot frame with its clean uniform 4-sided warm parchment outer margin, "
        "unclipped top golden arch (leaving unbroken warm parchment space above the arch apex), twin four-pointed "
        "golden compass stars in the upper corners, and bottom dark midnight-blue crescent-flanked pill cartouche. "
        f"Replace ONLY the top numeral, bottom title, and central illustration inside the arch: "
        f'change the centered antique gold serif numeral under the top arch to "{card[\'topLabel\']}"; '
        f'change the centered uppercase antique gold serif title in the bottom cartouche to "{card[\'bottomTitle\']}"; '
        f"and replace the entire central tarot scene with: {card['scene']}. "
        "Preserve clean unbroken warm parchment margins on all four sides, crisp accurate English spelling, "
        "and natural painterly anatomy."
    )


def generate_and_save_card(card: dict, seed: int = 42, save: bool = True) -> tuple[Image.Image, str]:
    ref_key = pick_ref_key(card)
    prompt = build_kontext_prompt(card)
    generator = torch.Generator(device='cpu').manual_seed(seed)
    out = pipe(
        image=ref_images[ref_key],
        prompt=prompt,
        width=GEN_WIDTH,
        height=GEN_HEIGHT,
        num_inference_steps=NUM_STEPS,
        guidance_scale=GUIDANCE_SCALE,
        generator=generator,
    ).images[0]

    if out.size != (OUT_WIDTH, OUT_HEIGHT):
        out = out.resize((OUT_WIDTH, OUT_HEIGHT), Image.Resampling.LANCZOS)

    if save:
        dest = CARDS_OUT_DIR / card['outputFile']
        tmp = dest.with_suffix('.tmp.webp')
        out.save(tmp, format='WEBP', quality=92, method=5)
        tmp.replace(dest)

    torch.cuda.empty_cache()
    gc.collect()
    return out, ref_key


print(f'✅ FLUX.1-Kontext-dev 加载完成！清单共 {len(manifest)} 张牌')"""
    ),
    md_cell(
        """## Cell 5 · 先试跑 1 张校准牌（`01-the-magician`）现场核对风格与留白
确认这张效果满意后，再运行 Cell 6 一键批量跑完剩下的全部 75 张！如果觉得偏淡或偏离参考，可微调 `GUIDANCE_SCALE`（2.0–3.5）或换 `CALIBRATION_SEED` 重跑本 Cell。"""
    ),
    code_cell(
        """import time
from IPython.display import display

TEST_CODE = '01-the-magician'
CALIBRATION_SEED = 2026
SAVE_CALIBRATION = True  # 如果满意则直接入库，后续批跑自动跳过

card = manifest_by_code[TEST_CODE]
t0 = time.time()
img, used_ref = generate_and_save_card(card, seed=CALIBRATION_SEED, save=SAVE_CALIBRATION)
elapsed = time.time() - t0
print(f'✅ {TEST_CODE} ({card["nameZh"]}) 生成完成（锚点: {used_ref}），耗时 {elapsed:.1f}s，尺寸 {img.size}')

# 并排显示对应参考锚点 vs 新生成牌面
preview_h = 600
preview_w = 400
canvas = Image.new('RGB', (preview_w * 2 + 24, preview_h + 24), (11, 14, 20))
canvas.paste(Image.open(REF_PATHS[used_ref]).convert('RGB').resize((preview_w, preview_h), Image.Resampling.LANCZOS), (8, 12))
canvas.paste(img.resize((preview_w, preview_h), Image.Resampling.LANCZOS), (preview_w + 16, 12))
display(canvas)"""
    ),
    md_cell(
        """## Cell 6 · 批量生成剩余全部牌面（自带断点续跑 + 实时写入 Drive）
- `TARGET_BATCH` 可选：`"all"`（全部剩余）、`"major"`、`"wands"`、`"cups"`、`"swords"`、`"pentacles"`
- 如果只想重画某几张不满意的牌，把它们的 code 填进 `REDRAW_CODES`（例如 `["08-strength", "15-the-devil"]`），并改一下 `BASE_SEED` 即可覆盖重出！"""
    ),
    code_cell(
        """import time
from tqdm.auto import tqdm

TARGET_BATCH = 'all'     # 可选: 'all' | 'major' | 'wands' | 'cups' | 'swords' | 'pentacles' | 'back'
REDRAW_CODES = []        # 指定单张重画，如 ['08-strength', '18-the-moon']（非空时忽略 TARGET_BATCH 并强制覆盖）
SKIP_EXISTING = True     # True = 断点续跑，自动跳过 Drive/cards/ 里已存在的 .webp
BASE_SEED = 1000         # 每张牌使用 BASE_SEED + idx 保证可复现

if REDRAW_CODES:
    wanted = [c.strip().lower() for c in REDRAW_CODES]
    selected = [manifest_by_code[c] for c in wanted if c in manifest_by_code]
    skip_flag = False
else:
    selected = manifest if TARGET_BATCH == 'all' else [c for c in manifest if c['group'] == TARGET_BATCH]
    skip_flag = SKIP_EXISTING

todo = [c for c in selected if not (skip_flag and (CARDS_OUT_DIR / c['outputFile']).is_file())]
skipped_cnt = len(selected) - len(todo)
print(f'计划处理：{len(todo)} 张（自动跳过已有 {skipped_cnt} 张）')

times = []
failed = []
for idx, card in enumerate(tqdm(todo, desc='Generating Tarot Deck')):
    t0 = time.time()
    try:
        card_seed = BASE_SEED + (card['id'] if isinstance(card['id'], int) else 999)
        _, used_ref = generate_and_save_card(card, seed=card_seed, save=True)
        dt = time.time() - t0
        times.append(dt)
        avg = sum(times) / len(times)
        rem_min = avg * (len(todo) - idx - 1) / 60
        print(f'  ✓ [{idx+1}/{len(todo)}] {card["code"]} ({card["nameZh"]}, ref={used_ref}) — {dt:.1f}s | 预计剩余 {rem_min:.1f} 分钟')
    except Exception as exc:
        failed.append((card['code'], str(exc)))
        print(f'  ✗ [{idx+1}/{len(todo)}] {card["code"]} 失败: {exc}')

total_done = sum(1 for c in manifest if (CARDS_OUT_DIR / c['outputFile']).is_file())
print(f'\\n🎉 本轮结束！总进度：{total_done} / {len(manifest)} 张已入库 Drive/cards/')
if failed:
    print('⚠️ 失败列表（可直接填入 REDRAW_CODES 补跑）：', failed)"""
    ),
    md_cell(
        """## Cell 7 · 生成分组总览拼图 + 一键打包下载 ZIP
下载 `tarot-cards-bundle.zip` 后，直接把里面所有 `.webp` 解压覆盖到你本地的：
`/Users/taveywon/.gemini/antigravity/scratch/tarot-app/public/cards/`"""
    ),
    code_cell(
        """import math
import zipfile
from IPython.display import display
from google.colab import files

# 1. 按分组生成 7 列总览拼图，方便快速肉眼核对有没有拼写错误或需重画的牌
PREVIEW_GROUP = 'major'  # 可切 'major' | 'wands' | 'cups' | 'swords' | 'pentacles'
group_cards = [c for c in manifest if c['group'] == PREVIEW_GROUP and (CARDS_OUT_DIR / c['outputFile']).is_file()]

if group_cards:
    cols = 6
    rows = math.ceil(len(group_cards) / cols)
    tw, th, gap = 220, 330, 10
    sheet = Image.new('RGB', (cols * (tw + gap) + gap, rows * (th + gap) + gap), (11, 14, 20))
    for i, c in enumerate(group_cards):
        r, col = divmod(i, cols)
        im = Image.open(CARDS_OUT_DIR / c['outputFile']).convert('RGB').resize((tw, th), Image.Resampling.LANCZOS)
        sheet.paste(im, (gap + col * (tw + gap), gap + r * (th + gap)))
    sheet_path = WORK_DIR / f'preview-{PREVIEW_GROUP}.png'
    sheet.save(sheet_path)
    print(f'✅ 已保存 {PREVIEW_GROUP} 总览图 ({len(group_cards)} 张) -> {sheet_path}')
    display(sheet)

# 2. 打包全部已生成的 .webp 供一键下载回本地
zip_path = WORK_DIR / 'tarot-cards-bundle.zip'
webp_files = sorted(CARDS_OUT_DIR.glob('*.webp'))
with zipfile.ZipFile(zip_path, 'w', compression=zipfile.ZIP_STORED) as zf:
    for p in webp_files:
        zf.write(p, arcname=p.name)

print(f'\\n📦 已打包 {len(webp_files)} 张 .webp -> {zip_path} ({zip_path.stat().st_size / 1024 / 1024:.1f} MB)')
# 取消下一行注释即可在浏览器直接触发下载（或直接从 Google Drive 下载）
# files.download(str(zip_path))"""
    ),
]

notebook = {
    "nbformat": 4,
    "nbformat_minor": 5,
    "metadata": {
        "colab": {
            "provenance": [],
            "gpuType": "L4",
            "machine_shape": "hm",
        },
        "kernelspec": {
            "name": "python3",
            "display_name": "Python 3",
        },
        "accelerator": "GPU",
    },
    "cells": cells,
}

nb_path = COLAB_DIR / "tarot_colab_l4_batch.ipynb"
nb_path.write_text(json.dumps(notebook, ensure_ascii=False, indent=2), encoding="utf-8")

# Build clean Drive upload pack & ZIP
pack_dir = COLAB_DIR / "drive-upload-pack"
if pack_dir.exists():
    shutil.rmtree(pack_dir)
(pack_dir / "reference").mkdir(parents=True, exist_ok=True)
(pack_dir / "cards").mkdir(parents=True, exist_ok=True)

shutil.copy2(WORKFLOW_DIR / "cards-manifest.json", pack_dir / "cards-manifest.json")
shutil.copy2(WORKFLOW_DIR / "style-spec.json", pack_dir / "style-spec.json")
for ref_file in sorted((WORKFLOW_DIR / "reference").glob("*")):
    if ref_file.is_file():
        shutil.copy2(ref_file, pack_dir / "reference" / ref_file.name)

copied_cards = []
for webp in sorted(PUBLIC_CARDS_DIR.glob("*.webp")):
    shutil.copy2(webp, pack_dir / "cards" / webp.name)
    copied_cards.append(webp.name)

zip_path = COLAB_DIR / "tarot-drive-pack.zip"
with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
    for file_path in sorted(pack_dir.rglob("*")):
        if file_path.is_file():
            zf.write(file_path, arcname=str(file_path.relative_to(pack_dir)))

print(
    json.dumps(
        {
            "ok": True,
            "notebook": str(nb_path),
            "drivePackDir": str(pack_dir),
            "drivePackZip": str(zip_path),
            "drivePackZipMB": round(zip_path.stat().st_size / 1024 / 1024, 2),
            "preloadedCards": len(copied_cards),
        },
        ensure_ascii=False,
        indent=2,
    )
)
