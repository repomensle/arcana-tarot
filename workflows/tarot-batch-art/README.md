# 塔罗牌批量生图与严格控风工作流 (`tarot-batch-art`)

本工作流以你上传的《皇后（III · THE EMPRESS）》为**唯一风格锚点**（`reference/style-ref-03-empress.jpg`，`1024×1536` / `2:3`），全自动完成 **78 张塔罗牌 + 1 张 180° 对称牌背** 的分批生图、视觉一致性打分质检、不合格自动重画，以及无裁切 `.webp` 规范化导入 `public/cards/`。

---

## 一、已锁定的视觉基因（`style-spec.json`）

1. **画风与笔触**：复古钢笔淡彩水彩 + 慕夏新艺术运动（Art Nouveau）+ 欧洲古典藏书票线描；细密深棕褐色墨线、细腻排线、哑光水彩晕染与轻微做旧羊皮纸肌理；严禁现代光滑 3D/CG、霓虹紫光与平涂扁平风。
2. **统一配色**：暖做旧羊皮纸 `#E8DFCE` + 哑光古铜金 `#C59D54` + 午夜灰蓝星空 `#1B2436` + 复古酒红 `#7B231E` + 深森橄榄绿 `#2E3B2B` + 象牙金绣锦缎。
3. **统一满版边框（2:3 无裁切）**：
   - 极薄羊皮纸外边距 + 双层金丝细边
   - 顶部新艺术金色拱门 + 左右上角**四角星芒**藤蔓饰角 + 顶中深蓝夜空处居中**古金衬线编号**（`0`~`XXI` / `I`~`X` / `PAGE`~`KING`）
   - 底部深蓝圆角椭圆铭牌框 + 左右对称**金色弯月** + 居中**全大写古金英文牌名**（`☾ THE FOOL ☽`）
   - 前景花卉/器物适度轻压下内框线，制造层次景深
4. **牌背特殊约束**：严格 **180° 中心旋转对称**（防止抽牌前通过牌背方向辨别正逆位），零文字、零数字。

---

## 二、推荐分阶段执行方式（直接在对话中让我跑即可）

工作流支持 **断点续跑（`skip_existing: true`）**，已落盘到 `public/cards/` 的图不会重复生成；每张图都会对照参考图做 5 项视觉打分（满 10 分，低于 8 分或英文拼写/边框异常自动重画 1 次）：

1. **阶段 1 — 3 张风格校准试跑（强烈建议先跑）**
   - 参数：`{ "batch": "sample", "concurrency": 3, "qa_strict": true }`
   - 仅生成：`card-back.webp`（牌背）、`00-the-fool.webp`（愚者）、`01-the-magician.webp`（魔术师）。
   - 打开塔罗应用右上角 **「牌库」**，把这 3 张与已放好的 `03-the-empress.webp` 并排核对风格与文字，满意后再放量！
2. **阶段 2 — 批量生成 22 张大阿尔卡那**
   - 参数：`{ "batch": "major", "concurrency": 3, "max_cards": 22 }`（会自动跳过已生成的愚者/魔术师/皇后）
3. **阶段 3 — 按 4 大花色分批生成 56 张小阿尔卡那**
   - 依次运行 `batch: "wands"` / `"cups"` / `"swords"` / `"pentacles"`（每批 14 张，`max_cards: 14`）
4. **单张精准返工重画**
   - 如果某 1–2 张细节不满意，指定 `card_ids` + `skip_existing: false` 单独重画覆盖：
   - 例如：`{ "card_ids": ["06-the-lovers", "18-the-moon"], "skip_existing": false }`

---

## 三、配套工具命令

```bash
# 1. 查看当前 79 张牌的完成进度
python3 scripts/normalize_card.py status

# 2. 导出全部 79 张已组装好的完整英文 Prompt（Markdown + JSONL，可也供外部生图工具复用）
python3 scripts/normalize_card.py export-prompts

# 3. 手动把任意外部生成的图片规范化为 1024×1536 WebP 并放入 public/cards/
python3 scripts/normalize_card.py convert /path/to/image.png 00-the-fool
```
