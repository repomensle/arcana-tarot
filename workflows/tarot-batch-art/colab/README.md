# Google Colab L4 (24GB) 批量生成塔罗牌指南

本方案使用 **`black-forest-labs/FLUX.1-Kontext-dev`**（官方图像条件编辑/风格锁定模型）+ **8-bit 量化（bitsandbytes）**，在 **Colab L4 (24GB)** 上直接以你的 **3 张官方参考锚点图**（`ref-00-the-fool.jpg`、`ref-02-the-high-priestess.jpg`、`ref-03-the-empress.jpg`）作为图像条件锚点，按每张牌的气质自动匹配最契合的锚点，保留统一的四边羊皮纸留白、新艺术金拱星月边框与复古水彩画风，精准替换中央画面、顶部编号与底部英文牌名。

- **单张耗时**：L4 上约 **22–30 秒/张**（`832×1248` 原生 2:3 黄金分辨率生成，Lanczos 封装为 `1024×1536` WebP）
- **剩余 76 张总耗时**：约 **28–38 分钟**（自动跳过已入库的 3 张官方牌 + Google Drive 实时落盘断点续跑）

---

## 一、准备工作（仅需 2 分钟）

1. **申请免费的 Hugging Face 权限（首次一次即可）**
   - 打开 [black-forest-labs/FLUX.1-Kontext-dev](https://huggingface.co/black-forest-labs/FLUX.1-Kontext-dev)，登录 Hugging Face 并点击页面上的 **Agree and access repository** 同意开源协议。
   - 在 [Hugging Face Access Tokens](https://huggingface.co/settings/tokens) 创建一个 **Read** 权限 Token（`hf_...`）。
2. **上传素材包到 Google Drive**
   - 把本目录下的 **`tarot-drive-pack.zip`** 解压后（或直接上传 `drive-upload-pack` 里的全部内容），放到 Google Drive 的根目录文件夹：
     `MyDrive/tarot-batch-art/`
   - 确认目录里包含：`cards-manifest.json`、`reference/`（3 张参考锚点图：`ref-00-the-fool.jpg`、`ref-02-the-high-priestess.jpg`、`ref-03-the-empress.jpg`）、`cards/`（已预置对应的 3 张成品 `.webp`）。

---

## 二、在 Colab L4 上运行

1. 打开 [Google Colab](https://colab.research.google.com/)，上传本目录下的 **`tarot_colab_l4_batch.ipynb`**。
2. 顶部菜单选择：**代码执行程序 (Runtime) → 更改运行时类型 → `L4 GPU`**。
3. （推荐）在左侧钥匙图标 **Secrets** 中添加 `HF_TOKEN`，填入你的 `hf_...` Token（也可以在 Cell 3 手动粘贴）。
4. 依次运行：
   - **Cell 1–4**：挂载 Google Drive、安装依赖、加载 8-bit 量化版 `FLUX.1-Kontext-dev`（首次下载权重约 3–5 分钟）。
   - **Cell 5（先试跑 1 张校准）**：生成 **`01-the-magician`（魔术师）** 并与参考锚点并排显示。可按需微调 `GUIDANCE_SCALE`（默认 `2.5`）或 `SEED` 直到满意。
   - **Cell 6（批量跑完剩余全部）**：默认 `TARGET_BATCH = "all"`、`SKIP_EXISTING = True`，自动跳过已有的 3 张，每完成一张立刻写入 Google Drive 的 `cards/`，约 **28–38 分钟** 全部出齐！
   - **Cell 7（拼图验收 + 一键打包）**：自动拼出分组总览图检查有没有个别需要重画的牌（若有，在 Cell 6 填 `REDRAW_CODES = ["xx-card"]` 换个种子 25 秒单张重画即可），最后导出 `tarot-cards-bundle.zip`。

---

## 三、回传到塔罗应用（零代码改动）

把 Colab 导出的全部 `.webp` 放入本项目目录：
`/Users/taveywon/.gemini/antigravity/scratch/tarot-app/public/cards/`

启动 `npm run dev` 后，内置的自动扫描插件会立刻识别全部 79 张牌，点击右上角 **「牌库」** 即可 78/78 全套验收！
