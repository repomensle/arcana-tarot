import { SUIT_META } from '../data/tarotDeck';
import { getCardDeepProfile } from '../data/tarotDeepKnowledge';
import type { DrawnCard, ElementType, SpreadConfig, SuitType, TarotCard } from '../types/tarot';

export type QuestionTopic = 'love' | 'career' | 'finance' | 'decision' | 'growth';

export interface ElementStat {
  element: ElementType;
  label: string;
  count: number;
  pct: number;
  accent: string;
}

export interface SpreadSynthesisSection {
  title: string;
  content: string;
}

export interface LocalDetailedReading {
  topic: QuestionTopic;
  topicLabel: string;
  headline: string;
  energyOverview: string;
  majorCount: number;
  reversedCount: number;
  totalCount: number;
  elements: ElementStat[];
  elementInsight: string;
  patternSignals: string[];
  sections: SpreadSynthesisSection[];
  actionAdvice: string[];
  reflectionQuestion: string;
}

const TOPIC_META: Record<
  QuestionTopic,
  { label: string; patterns: RegExp[]; advicePrefix: string; focusLens: string }
> = {
  love: {
    label: '情感与关系',
    patterns: [/爱|恋|感情|喜欢|复合|分手|婚姻|伴侣|对象|桃花|暧昧|关系|前任|老公|老婆|男友|女友|TA|他|她/i],
    advicePrefix: '在关系互动中',
    focusLens: '双方真实需求、情绪流动与关系边界',
  },
  career: {
    label: '事业与学业',
    patterns: [/工作|事业|跳槽|升职|面试|求职|职场|项目|创业|学业|考试|考研|offer|老板|同事|离职|转型|公司/i],
    advicePrefix: '在事业推进上',
    focusLens: '现实节奏、能力兑现与阶段性策略',
  },
  finance: {
    label: '财务与资源',
    patterns: [/钱|财|投资|股票|理财|收入|发财|买房|生意|副业|债务|合作|收益|赚/i],
    advicePrefix: '在资源与财务决策上',
    focusLens: '风险边界、长期价值与现金流稳健度',
  },
  decision: {
    label: '抉择与方向',
    patterns: [/选|决定|要不要|该不该|去不去|能不能|适合|方向|机会|计划|未来|结果|会怎样|怎么/i],
    advicePrefix: '面对当前抉择',
    focusLens: '核心利弊、隐藏变量与可执行的下一步',
  },
  growth: {
    label: '内在状态与综合指引',
    patterns: [],
    advicePrefix: '在当下阶段',
    focusLens: '内在能量重心、潜在盲点与顺势调整方向',
  },
};

const ELEMENT_INFO: Record<ElementType, { label: string; accent: string; trait: string }> = {
  spirit: { label: '大牌 · 灵性课题', accent: '#e5cc9b', trait: '关键转折与深层生命议题' },
  fire: { label: '火 · 行动热情', accent: '#e08b5a', trait: '行动力、创造欲与推进速度' },
  water: { label: '水 · 情感直觉', accent: '#6fa8dc', trait: '情绪共鸣、直觉感受与关系联结' },
  air: { label: '风 · 思维抉择', accent: '#9bb5d6', trait: '理性分析、沟通博弈与思虑张力' },
  earth: { label: '土 · 现实沉淀', accent: '#8fc190', trait: '落地执行、物质基础与长期积累' },
};

export function detectQuestionTopic(question: string): QuestionTopic {
  const q = question.trim();
  if (!q) return 'growth';
  for (const key of ['love', 'career', 'finance', 'decision'] as QuestionTopic[]) {
    if (TOPIC_META[key].patterns.some((re) => re.test(q))) {
      return key;
    }
  }
  return 'growth';
}

function cardPhrase(drawn: DrawnCard, card: TarotCard): string {
  const orient = drawn.isReversed ? '逆位' : '正位';
  const kws = (drawn.isReversed ? card.keywordsReversed : card.keywordsUpright).slice(0, 2).join('、');
  return `【${card.nameZh}（${orient}）】所指向的「${kws}」`;
}

function cardMeaning(drawn: DrawnCard, card: TarotCard): string {
  return drawn.isReversed ? card.meaningReversed : card.meaningUpright;
}

function cardDeepInsight(drawn: DrawnCard, card: TarotCard, topic: QuestionTopic): string {
  const profile = getCardDeepProfile(card.id);
  const orient = drawn.isReversed ? 'reversed' : 'upright';
  if (!profile) return cardMeaning(drawn, card);

  const base = orient === 'reversed' ? profile.deepReversed : profile.deepUpright;
  if (topic === 'love' || topic === 'career' || topic === 'finance') {
    return `${base} ${profile[topic][orient]}`;
  }
  return base;
}

const RANK_THEME_MAP: Record<string, string> = {
  A: '新周期起点与纯粹潜能涌现',
  II: '二元权衡、合作关系或微妙平衡',
  III: '阶段扩张、团队协作或初步显现',
  IV: '稳固结构、暂停休整或边界搭建',
  V: '冲突磨合、失落考验或打破惯性',
  VI: '能量流动、渡过难关或施受平衡',
  VII: '中途考验、策略评估与方向校准',
  VIII: '专注突破、打破设限或加速推进',
  IX: '阶段成熟、独立韧性或临近收尾',
  X: '周期闭环、极致过载或蜕变重启',
};

const SUIT_FOCUS_MAP: Record<Exclude<SuitType, 'major'>, string> = {
  wands: '行动力、热情与外部推进',
  cups: '情感流动、人际共鸣与直觉',
  swords: '理性思辨、沟通博弈与心理内耗',
  pentacles: '现实基础、财务资源与长期落地',
};

export function generateLocalDetailedReading(
  question: string,
  spread: SpreadConfig,
  drawnCards: DrawnCard[],
  cardMap: Record<number, TarotCard>,
): LocalDetailedReading {
  const sorted = [...drawnCards]
    .filter((d) => d.isRevealed)
    .sort((a, b) => a.slotIndex - b.slotIndex);

  const topic = detectQuestionTopic(question);
  const topicMeta = TOPIC_META[topic];
  const totalCount = sorted.length;

  let majorCount = 0;
  let reversedCount = 0;
  const elemCounts: Record<ElementType, number> = {
    spirit: 0,
    fire: 0,
    water: 0,
    air: 0,
    earth: 0,
  };

  for (const d of sorted) {
    const c = cardMap[d.cardId];
    if (!c) continue;
    if (c.arcana === 'major') majorCount += 1;
    if (d.isReversed) reversedCount += 1;
    elemCounts[c.element] += 1;
  }

  const elements: ElementStat[] = (['spirit', 'fire', 'water', 'air', 'earth'] as ElementType[])
    .filter((el) => elemCounts[el] > 0)
    .sort((a, b) => elemCounts[b] - elemCounts[a])
    .map((el) => ({
      element: el,
      label: ELEMENT_INFO[el].label,
      count: elemCounts[el],
      pct: totalCount > 0 ? Math.round((elemCounts[el] / totalCount) * 100) : 0,
      accent: ELEMENT_INFO[el].accent,
    }));

  const dominantElem = elements[0]?.element ?? 'spirit';
  const reversedRatio = totalCount > 0 ? reversedCount / totalCount : 0;
  const majorRatio = totalCount > 0 ? majorCount / totalCount : 0;

  // Headline & energy overview
  const qSnippet = question.trim() ? `针对「${question.trim()}」` : `结合本次${spread.name}`;
  const dominantCard = sorted[spread.id === 'three' ? 1 : 0];
  const coreCard = dominantCard ? cardMap[dominantCard.cardId] : undefined;

  const headline = coreCard
    ? `${qSnippet}：核心落点在${cardPhrase(dominantCard, coreCard)}`
    : `${qSnippet}：牌面整体脉络解读`;

  const arcanaNote =
    majorRatio >= 0.6
      ? `本局大阿尔卡那占比偏高（${majorCount}/${totalCount}），说明这件事并非琐碎插曲，而是牵动阶段格局与心智成长的关键课题。`
      : majorCount > 0
        ? `大牌与小牌交织出现（大牌 ${majorCount} 张），既有大势层面的重要节点，也保留了日常行动可主动调节的空间。`
        : `本局全部为小阿尔卡那，意味着主动权高度掌握在你当下的具体选择与行动节奏中，调整方法即可立见变化。`;

  const orientNote =
    reversedRatio >= 0.6
      ? `逆位比例较高（${reversedCount}/${totalCount}），提示当前更多处于内在消化、能量受阻或需要换视角修正的窗口期，宜先校准节奏再发力。`
      : reversedCount > 0
        ? `正逆位并存（正位 ${totalCount - reversedCount} / 逆位 ${reversedCount}），整体有推进支点，但局部仍存在待化解的心理阻力或现实卡点。`
        : `全员正位显现，能量流动顺畅明朗，牌面给出的方向相对清晰，适合顺势推进并果断落实。`;

  const energyOverview = `本次解读将围绕「${topicMeta.label}」视角，重点观察${topicMeta.focusLens}。${arcanaNote}${orientNote}`;

  const missingMinorElements = (['fire', 'water', 'air', 'earth'] as ElementType[]).filter(
    (e) => elemCounts[e] === 0,
  );
  const dignityNotes: string[] = [];
  if (totalCount >= 2) {
    if (elemCounts.fire > 0 && elemCounts.air > 0) {
      dignityNotes.push('火与风互助：想法与行动力彼此催化，推进速度较快，但需防操之过急或光说不练');
    }
    if (elemCounts.water > 0 && elemCounts.earth > 0) {
      dignityNotes.push('水与土相生：情感意愿与现实条件彼此滋养，适合稳步沉淀、踏实经营');
    }
    if (elemCounts.fire > 0 && elemCounts.water > 0) {
      dignityNotes.push('火与水张力：想冲锋的热情与顾虑重重的情绪并存，容易出现内耗拉扯，宜先稳情绪再发力');
    }
    if (elemCounts.air > 0 && elemCounts.earth > 0) {
      dignityNotes.push('风与土摩擦：理想构想与现实成本互相校准，切忌纸上谈兵或过度保守僵化');
    }
  }

  const elementInsight =
    totalCount <= 1
      ? `主元素为「${ELEMENT_INFO[dominantElem].label}」，强调${ELEMENT_INFO[dominantElem].trait}。`
      : `本局能量以「${ELEMENT_INFO[dominantElem].label}」最为集中，重点聚焦在${ELEMENT_INFO[dominantElem].trait}；${
          missingMinorElements.length > 0 && missingMinorElements.length < 4
            ? `相对稀缺的是${missingMinorElements.map((e) => ELEMENT_INFO[e].label.split(' · ')[0]).join('、')}元素，提醒你在推进时别忽略对应维度的平衡。`
            : '各元素分布较为均衡，感性、理性与落地能力可以彼此呼应。'
        }${dignityNotes.length > 0 ? ` 元素互动上，${dignityNotes.slice(0, 2).join('；')}。` : ''}`;

  // Pattern signals: repeated numbers, court card cluster, suit concentration
  const patternSignals: string[] = [];
  if (totalCount >= 2) {
    const rankCounts = new Map<string, number>();
    const suitCounts: Record<Exclude<SuitType, 'major'>, number> = {
      wands: 0,
      cups: 0,
      swords: 0,
      pentacles: 0,
    };
    let courtCount = 0;

    for (const d of sorted) {
      const c = cardMap[d.cardId];
      if (!c || c.arcana !== 'minor') continue;
      suitCounts[c.suit as Exclude<SuitType, 'major'>] += 1;
      if (['P', 'Kn', 'Q', 'K'].includes(c.romanOrRank)) {
        courtCount += 1;
      } else {
        rankCounts.set(c.romanOrRank, (rankCounts.get(c.romanOrRank) ?? 0) + 1);
      }
    }

    for (const [rank, count] of rankCounts.entries()) {
      if (count >= 2) {
        const theme = RANK_THEME_MAP[rank] ?? '阶段课题的反复强调';
        patternSignals.push(`重复数字「${rank}」×${count}：局势正在反复围绕「${theme}」发声。`);
      }
    }

    if (courtCount >= 2) {
      patternSignals.push(
        `宫廷牌共振（${courtCount} 张）：核心变量高度与「人」有关，涉及关键人物的态度、角色错位或人际博弈。`,
      );
    }

    const suitThreshold = totalCount <= 3 ? 2 : 3;
    for (const suit of ['wands', 'cups', 'swords', 'pentacles'] as Exclude<SuitType, 'major'>[]) {
      if (suitCounts[suit] >= suitThreshold) {
        patternSignals.push(
          `${SUIT_META[suit].labelZh}牌集中（${suitCounts[suit]} 张）：整件事的主战场落在「${SUIT_FOCUS_MAP[suit]}」。`,
        );
      }
    }
  }

  // Spread-specific cross-card narrative synthesis
  const sections: SpreadSynthesisSection[] = [];
  const bySlot = new Map(sorted.map((d) => [d.slotIndex, d]));

  if (spread.id === 'daily') {
    const d0 = bySlot.get(0);
    const c0 = d0 ? cardMap[d0.cardId] : null;
    if (d0 && c0) {
      sections.push({
        title: '核心能量透视',
        content: `单牌抽中${cardPhrase(d0, c0)}。${cardDeepInsight(d0, c0, topic)} ${topicMeta.advicePrefix}，把注意力收束到最关键的一步，而不必被次要噪音分散精力。`,
      });
    }
  } else if (spread.id === 'three') {
    const d0 = bySlot.get(0);
    const d1 = bySlot.get(1);
    const d2 = bySlot.get(2);
    const c0 = d0 ? cardMap[d0.cardId] : null;
    const c1 = d1 ? cardMap[d1.cardId] : null;
    const c2 = d2 ? cardMap[d2.cardId] : null;

    if (d0 && c0 && d1 && c1) {
      sections.push({
        title: '从过去到当下：局势如何形成',
        content: `前期的成因落在${cardPhrase(d0, c0)}——${cardDeepInsight(d0, c0, topic)} 这股铺垫直接将你推向当下的核心牌${cardPhrase(d1, c1)}：${cardDeepInsight(d1, c1, topic)}`,
      });
    }
    if (d1 && c1 && d2 && c2) {
      sections.push({
        title: '从现在到未来：趋势与关键转折',
        content: `若顺着当下状态自然演进，未来牌位指向${cardPhrase(d2, c2)}。${cardDeepInsight(d2, c2, topic)} 决定走向是否理想的关键，在于你是否妥善回应了当下「${c1.nameZh}」带来的核心课题。`,
      });
    }
  } else if (spread.id === 'five') {
    const d0 = bySlot.get(0);
    const d1 = bySlot.get(1);
    const d2 = bySlot.get(2);
    const d3 = bySlot.get(3);
    const d4 = bySlot.get(4);
    const c0 = d0 ? cardMap[d0.cardId] : null;
    const c1 = d1 ? cardMap[d1.cardId] : null;
    const c2 = d2 ? cardMap[d2.cardId] : null;
    const c3 = d3 ? cardMap[d3.cardId] : null;
    const c4 = d4 ? cardMap[d4.cardId] : null;

    if (d0 && c0) {
      sections.push({
        title: '局势中心：当下真正的核心',
        content: `核心位呈现${cardPhrase(d0, c0)}。${cardDeepInsight(d0, c0, topic)}`,
      });
    }
    if (d1 && c1 && d2 && c2) {
      sections.push({
        title: '内外张力：内心诉求与外部变量',
        content: `内在动因是${cardPhrase(d1, c1)}：${cardMeaning(d1, c1)} 而外部环境呈现${cardPhrase(d2, c2)}：${cardDeepInsight(d2, c2, topic)} 两者对比揭示了“你想推进的方式”与“外界实际反馈”之间的温差。`,
      });
    }
    if (d3 && c3 && d4 && c4) {
      sections.push({
        title: '破局建议与潜在走向',
        content: `行动建议位给出${cardPhrase(d3, c3)}：${cardDeepInsight(d3, c3, topic)} 若能循此调整，潜在结果指向${cardPhrase(d4, c4)}——${cardDeepInsight(d4, c4, topic)}`,
      });
    }
  } else if (spread.id === 'celtic') {
    const d0 = bySlot.get(0);
    const d1 = bySlot.get(1);
    const d2 = bySlot.get(2);
    const d4 = bySlot.get(4);
    const d5 = bySlot.get(5);
    const d9 = bySlot.get(9);
    const c0 = d0 ? cardMap[d0.cardId] : null;
    const c1 = d1 ? cardMap[d1.cardId] : null;
    const c2 = d2 ? cardMap[d2.cardId] : null;
    const c4 = d4 ? cardMap[d4.cardId] : null;
    const c5 = d5 ? cardMap[d5.cardId] : null;
    const c9 = d9 ? cardMap[d9.cardId] : null;

    if (d0 && c0 && d1 && c1) {
      sections.push({
        title: '核心十字：主局与交叉阻力',
        content: `现况核心落在${cardPhrase(d0, c0)}（${cardDeepInsight(d0, c0, topic)}），横跨其上的挑战/催化是${cardPhrase(d1, c1)}（${cardMeaning(d1, c1)}）。这意味着你在推进${topicMeta.label}时，必须先正面拆解「${c1.nameZh}」带来的张力。`,
      });
    }
    if (d2 && c2 && d4 && c4) {
      sections.push({
        title: '纵轴脉络：潜意识根基 vs 显意识愿景',
        content: `深层根基源自${cardPhrase(d2, c2)}（${cardMeaning(d2, c2)}），而你表层期待的目标是${cardPhrase(d4, c4)}（${cardMeaning(d4, c4)}）。对齐内在底色与理想目标，能显著减少内耗。`,
      });
    }
    if (d5 && c5 && d9 && c9) {
      sections.push({
        title: '近期演变与最终落点',
        content: `近期趋势首先会显现${cardPhrase(d5, c5)}（${cardMeaning(d5, c5)}），经历权杖列自我与环境的磨合后，最终走向指向${cardPhrase(d9, c9)}：${cardDeepInsight(d9, c9, topic)}`,
      });
    }
  }

  // Fallback section if partial reveal
  if (sections.length === 0 && sorted.length > 0) {
    sections.push({
      title: '当前已翻开牌面汇总',
      content: sorted
        .map((d) => {
          const slot = spread.slots[d.slotIndex];
          const card = cardMap[d.cardId];
          if (!slot || !card) return '';
          return `${slot.shortLabel}位为${cardPhrase(d, card)}。`;
        })
        .join(' '),
    });
  }

  // Actionable 3-point advice grounded in deep card profiles
  const advice: string[] = [];
  const lastDrawn = sorted[sorted.length - 1];
  const lastCard = lastDrawn ? cardMap[lastDrawn.cardId] : null;
  const adviceSlot = spread.id === 'five' ? bySlot.get(3) : dominantCard;
  const adviceCard = adviceSlot ? cardMap[adviceSlot.cardId] : null;
  const adviceProfile = adviceCard ? getCardDeepProfile(adviceCard.id) : undefined;
  const adviceOrient = adviceSlot?.isReversed ? 'reversed' : 'upright';

  if (adviceSlot && adviceCard) {
    if (adviceProfile) {
      advice.push(
        `关键行动（源自「${adviceCard.nameZh} · ${adviceSlot.isReversed ? '逆位' : '正位'}」）：${adviceProfile.advice[adviceOrient]}`,
      );
    } else {
      const firstKw = (adviceSlot.isReversed ? adviceCard.keywordsReversed : adviceCard.keywordsUpright)[0];
      advice.push(
        `${topicMeta.advicePrefix}，先围绕「${adviceCard.nameZh}（${adviceSlot.isReversed ? '逆位' : '正位'}）」的关键词「${firstKw}」做一次现实校准：优先处理最核心的一件事，避免多线消耗。`,
      );
    }
  }

  if (reversedCount > 0) {
    const revNames = sorted
      .filter((d) => d.isReversed)
      .slice(0, 2)
      .map((d) => cardMap[d.cardId]?.nameZh)
      .filter(Boolean)
      .join('、');
    advice.push(
      `疏通卡点（留意逆位牌 ${revNames}）：先向内梳理未说清的顾虑或节奏偏差，把阻塞疏通后再做不可逆的决定。`,
    );
  } else {
    advice.push(
      `顺势放大势能：当前牌面流动顺畅，建议设定一个 7–14 天内可验证的小行动节点，用实际反馈巩固当下推进节奏。`,
    );
  }

  if (lastDrawn && lastCard) {
    const lastProfile = getCardDeepProfile(lastCard.id);
    const lastOrient = lastDrawn.isReversed ? 'reversed' : 'upright';
    const suitLabel = SUIT_META[lastCard.suit].elementZh;
    if (lastProfile && lastDrawn.slotIndex !== adviceSlot?.slotIndex) {
      advice.push(
        `终局校准（${lastCard.nameZh} · ${suitLabel}）：${lastProfile.advice[lastOrient]}`,
      );
    } else {
      advice.push(
        `以终局牌「${lastCard.nameZh}（${suitLabel}）」为风向标保持阶段复盘；如需一次性获得更贴合细节的长文综合解析，可切换上方「DeepSeek AI」。`,
      );
    }
  }

  const reflectionQuestion =
    adviceProfile?.reflection[adviceOrient] ??
    '剥离外界声音后，你此刻最想诚实面对的那个核心需求是什么？';

  return {
    topic,
    topicLabel: topicMeta.label,
    headline,
    energyOverview,
    majorCount,
    reversedCount,
    totalCount,
    elements,
    elementInsight,
    patternSignals,
    sections,
    actionAdvice: advice,
    reflectionQuestion,
  };
}
