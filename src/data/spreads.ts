import type { DrawnCard, SpreadConfig, SpreadId, TarotCard } from '../types/tarot';
import { getCardDeepProfile } from './tarotDeepKnowledge';

export const SPREADS: SpreadConfig[] = [
  {
    id: 'daily',
    name: '每日一牌',
    shortName: '每日一牌',
    cardCount: 1,
    subtitle: '单牌直觉指引，聚焦此刻最核心的能量提示',
    stageAspect: 1.5,
    cardWidthPct: 24,
    slots: [
      {
        index: 0,
        label: '核心指引',
        shortLabel: '指引',
        description: '代表今日或当前议题最值得留意的内在状态与行动基调。',
        x: 50,
        y: 45,
      },
    ],
  },
  {
    id: 'three',
    name: '时间之流',
    shortName: '三牌阵',
    cardCount: 3,
    subtitle: '经典圣三角脉络，看清议题的来龙去脉与演变趋势',
    stageAspect: 2.0,
    cardWidthPct: 19,
    slots: [
      {
        index: 0,
        label: '过去 · 成因',
        shortLabel: '过去',
        description: '促成当下局面的前期背景、过往经验或深层诱因。',
        x: 20,
        y: 46,
      },
      {
        index: 1,
        label: '现在 · 核心',
        shortLabel: '现在',
        description: '此刻正在发生的关键课题、主要张力与你所处的位置。',
        x: 50,
        y: 43,
      },
      {
        index: 2,
        label: '未来 · 走向',
        shortLabel: '未来',
        description: '若顺着当前轨迹发展，接下来最可能呈现的趋势与建议。',
        x: 80,
        y: 46,
      },
    ],
  },
  {
    id: 'five',
    name: '十字洞察阵',
    shortName: '五牌阵',
    cardCount: 5,
    subtitle: '立体剖析现状、内外变量与可行路径，适合决策与关系议题',
    stageAspect: 1.7,
    cardWidthPct: 14.5,
    slots: [
      {
        index: 0,
        label: '核心现状',
        shortLabel: '核心',
        description: '整件事最本质的状态与当下聚焦点。',
        x: 50,
        y: 47.5,
      },
      {
        index: 1,
        label: '内在动因',
        shortLabel: '内在',
        description: '你内心真实的渴望、情绪模式或未言明的顾虑。',
        x: 22,
        y: 47.5,
      },
      {
        index: 2,
        label: '外部影响',
        shortLabel: '外部',
        description: '周围环境、他人态度或客观条件带来的助力与阻力。',
        x: 78,
        y: 47.5,
      },
      {
        index: 3,
        label: '行动建议',
        shortLabel: '建议',
        description: '现阶段最有助于打开局面的态度与具体做法。',
        x: 50,
        y: 14.5,
      },
      {
        index: 4,
        label: '潜在结果',
        shortLabel: '结果',
        description: '整合上述变量后，这段课题最可能沉淀出的走向。',
        x: 50,
        y: 80.5,
      },
    ],
  },
  {
    id: 'celtic',
    name: '凯尔特十字',
    shortName: '凯尔特十字',
    cardCount: 10,
    subtitle: '深度全景十牌阵，从潜意识根基到最终结果层层展开',
    stageAspect: 1.55,
    cardWidthPct: 10.6,
    slots: [
      {
        index: 0,
        label: '1 · 核心现况',
        shortLabel: '1 现况',
        description: '问题的中心与你此刻身处的真实氛围。',
        x: 34,
        y: 47.5,
        zIndex: 2,
      },
      {
        index: 1,
        label: '2 · 挑战与助力',
        shortLabel: '2 交叉',
        description: '直接横跨在核心之上的阻力、挑战或关键催化力量。',
        x: 34,
        y: 47.5,
        rotate: 90,
        zIndex: 3,
      },
      {
        index: 2,
        label: '3 · 潜意识根基',
        shortLabel: '3 根基',
        description: '深藏在水面之下的信念、过往沉淀或真正驱动力。',
        x: 34,
        y: 80,
      },
      {
        index: 3,
        label: '4 · 近期过往',
        shortLabel: '4 过往',
        description: '刚刚发生并正在逐渐退去影响的前情。',
        x: 14,
        y: 47.5,
      },
      {
        index: 4,
        label: '5 · 显意识目标',
        shortLabel: '5 目标',
        description: '你头脑中期待达成的理想画面或最好愿景。',
        x: 34,
        y: 15,
      },
      {
        index: 5,
        label: '6 · 近期趋势',
        shortLabel: '6 近期',
        description: '紧接着即将展开的短期变化与下一幕。',
        x: 54,
        y: 47.5,
      },
      {
        index: 6,
        label: '7 · 自我态度',
        shortLabel: '7 自我',
        description: '你在面对这件事时的内在姿态与自我定位。',
        x: 80,
        y: 85.4,
      },
      {
        index: 7,
        label: '8 · 环境他人',
        shortLabel: '8 环境',
        description: '外界反馈、关键人物或客观局势施加的影响。',
        x: 80,
        y: 61.1,
      },
      {
        index: 8,
        label: '9 · 希望与隐忧',
        shortLabel: '9 希冀',
        description: '你最渴望发生也最隐约担忧的心结所在。',
        x: 80,
        y: 36.8,
      },
      {
        index: 9,
        label: '10 · 最终走向',
        shortLabel: '10 结果',
        description: '综合所有牌面能量后指向的阶段性归宿。',
        x: 80,
        y: 12.5,
      },
    ],
  },
];

export const SPREAD_MAP: Record<SpreadId, SpreadConfig> = Object.fromEntries(
  SPREADS.map((s) => [s.id, s]),
) as Record<SpreadId, SpreadConfig>;

export function buildAIPrompt(
  question: string,
  spread: SpreadConfig,
  drawnCards: DrawnCard[],
  cardMap: Record<number, TarotCard>,
): string {
  const sorted = [...drawnCards].sort((a, b) => a.slotIndex - b.slotIndex);
  const lines: string[] = [
    '请作为一名专业、温和且富有洞察力的塔罗解读师，结合以下抽牌结果做整体连贯解读：',
    '',
    `- **占卜问题**：${question.trim() || '（静心默念，未填写具体问题，请结合整体能量给出指引）'}`,
    `- **使用牌阵**：${spread.name}（${spread.cardCount}张）`,
    '',
    '### 抽牌明细',
  ];

  for (const drawn of sorted) {
    const slot = spread.slots[drawn.slotIndex];
    const card = cardMap[drawn.cardId];
    if (!slot || !card) continue;
    const orientation = drawn.isReversed ? '逆位' : '正位';
    const keywords = (drawn.isReversed ? card.keywordsReversed : card.keywordsUpright).join(' / ');
    const profile = getCardDeepProfile(card.id);
    const meta = profile ? `（${profile.astrology} · ${profile.archetype}）` : '';
    const depth = profile
      ? ` — 机制：${drawn.isReversed ? profile.deepReversed : profile.deepUpright}`
      : '';
    lines.push(
      `${drawn.slotIndex + 1}. **${slot.label}**（${slot.description}）：【${card.nameZh} · ${card.nameEn}】${orientation}${meta} — 关键词：${keywords}${depth}`,
    );
  }

  lines.push(
    '',
    '### 解读期望（请一次性给出完整透彻的答案）',
    '1. 先直白给出核心结论，正面回应用户问题，不要模棱两可。',
    '2. 提炼牌阵能量、大小牌比例、元素互助/张力及重复数字或宫廷牌信号。',
    '3. 结合牌面象征与正逆位心理机制逐位解析，重点串联牌与牌之间的因果联动。',
    '4. 结尾给出 3 条具体、可立刻落地的行动步骤，以及 1 个直击核心的自省之问。',
  );

  return lines.join('\n');
}
