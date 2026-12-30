export type ArcanaType = 'major' | 'minor';

export type SuitType = 'major' | 'wands' | 'cups' | 'swords' | 'pentacles';

export type ElementType = 'spirit' | 'fire' | 'water' | 'air' | 'earth';

export interface TarotCard {
  id: number;
  code: string;
  nameZh: string;
  nameEn: string;
  romanOrRank: string;
  arcana: ArcanaType;
  suit: SuitType;
  element: ElementType;
  imageFile: string;
  keywordsUpright: string[];
  keywordsReversed: string[];
  meaningUpright: string;
  meaningReversed: string;
}

export type SpreadId = 'daily' | 'three' | 'five' | 'celtic';

export interface SpreadSlot {
  index: number;
  label: string;
  shortLabel: string;
  description: string;
  /** Percentage X (0-100) in spread canvas coordinate space */
  x: number;
  /** Percentage Y (0-100) in spread canvas coordinate space */
  y: number;
  /** Optional rotation in degrees (e.g., 90 for Celtic Cross crossing card) */
  rotate?: number;
  /** Optional zIndex hint */
  zIndex?: number;
}

export interface SpreadConfig {
  id: SpreadId;
  name: string;
  shortName: string;
  cardCount: number;
  subtitle: string;
  /** Width/Height aspect hint of the spread stage */
  stageAspect: number;
  /** Base card width as percentage of stage width on desktop */
  cardWidthPct: number;
  slots: SpreadSlot[];
}

export interface DrawnCard {
  slotIndex: number;
  cardId: number;
  isReversed: boolean;
  isRevealed: boolean;
  drawnAt: number;
}

export type DeckMode = 'full' | 'major';

export type TableStage = 'shuffle' | 'fan' | 'reading';

export interface ReadingRecord {
  id: string;
  timestamp: number;
  question: string;
  spreadId: SpreadId;
  deckMode: DeckMode;
  allowReversed: boolean;
  drawnCards: DrawnCard[];
  aiReading?: string;
  aiModel?: string;
}
