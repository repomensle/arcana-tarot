import { DEEP_MAJOR } from './deepKnowledgeMajor';
import { DEEP_WANDS_CUPS } from './deepKnowledgeWandsCups';
import { DEEP_SWORDS_PENTACLES } from './deepKnowledgeSwordsPentacles';

export interface OrientationPair {
  upright: string;
  reversed: string;
}

export interface CardDeepProfile {
  /** 占星与星体对应 */
  astrology: string;
  /** 数字 / 宫廷原型密码 */
  archetype: string;
  /** 牌面核心象征解码 */
  symbolism: string;
  /** 正位深层能量机制 */
  deepUpright: string;
  /** 逆位能量受阻/内化机制 */
  deepReversed: string;
  /** 感情关系切面 */
  love: OrientationPair;
  /** 事业学业切面 */
  career: OrientationPair;
  /** 财务资源切面 */
  finance: OrientationPair;
  /** 自省之问 */
  reflection: OrientationPair;
  /** 当下微调建议 */
  advice: OrientationPair;
}

export const TAROT_DEEP_KNOWLEDGE: Record<number, CardDeepProfile> = {
  ...DEEP_MAJOR,
  ...DEEP_WANDS_CUPS,
  ...DEEP_SWORDS_PENTACLES,
};

export function getCardDeepProfile(cardId: number): CardDeepProfile | undefined {
  return TAROT_DEEP_KNOWLEDGE[cardId];
}
