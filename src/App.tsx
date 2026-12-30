import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BookOpen,
  Check,
  Copy,
  History,
  Layers,
  RotateCcw,
  Sparkles,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { TAROT_CARD_MAP, TAROT_DECK } from './data/tarotDeck';
import { buildAIPrompt, SPREAD_MAP, SPREADS } from './data/spreads';
import { cutDeckArray, shuffleArray } from './utils/physics';
import { soundEngine } from './utils/soundEngine';
import { preloadCardArtworkById, warmAllAvailableArtworks } from './utils/imagePreloader';
import {
  isDeepSeekConfigured,
  loadDeepSeekConfig,
  type DeepSeekConfig,
} from './services/deepseekTarotService';
import { ShuffleDeckStage } from './components/ShuffleDeckStage';
import { SpreadBoard } from './components/SpreadBoard';
import { ArcFanDrawer } from './components/ArcFanDrawer';
import { CardDetailModal } from './components/CardDetailModal';
import { ReadingSummaryDrawer, type ReadingDrawerTab } from './components/ReadingSummaryDrawer';
import { HistoryDrawer } from './components/HistoryDrawer';
import { DeckInspectorModal } from './components/DeckInspectorModal';
import { DeepSeekSettingsModal } from './components/DeepSeekSettingsModal';
import type { DeckMode, DrawnCard, ReadingRecord, SpreadId, TableStage } from './types/tarot';

const HISTORY_STORAGE_KEY = 'arcana_tarot_history_v1';

function buildInitialDeckIds(mode: DeckMode): number[] {
  const source = mode === 'major' ? TAROT_DECK.filter((c) => c.arcana === 'major') : TAROT_DECK;
  return shuffleArray(source.map((c) => c.id));
}

function loadHistory(): ReadingRecord[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const App: React.FC = () => {
  const [spreadId, setSpreadId] = useState<SpreadId>('three');
  const [deckMode, setDeckMode] = useState<DeckMode>('full');
  const [allowReversed, setAllowReversed] = useState<boolean>(true);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [showArtworkOverlay, setShowArtworkOverlay] = useState<boolean>(false);

  const [stage, setStage] = useState<TableStage>('shuffle');
  const [question, setQuestion] = useState<string>('');
  const [deckIds, setDeckIds] = useState<number[]>(() => buildInitialDeckIds('full'));
  const [drawnCards, setDrawnCards] = useState<DrawnCard[]>([]);
  const [pullIntensity, setPullIntensity] = useState<number>(0);

  // Overlays & modals
  const [inspectSlotIndex, setInspectSlotIndex] = useState<number | null>(null);
  const [summaryOpen, setSummaryOpen] = useState<boolean>(false);
  const [summaryTab, setSummaryTab] = useState<ReadingDrawerTab>('synthesis');
  const [historyOpen, setHistoryOpen] = useState<boolean>(false);
  const [deckInspectorOpen, setDeckInspectorOpen] = useState<boolean>(false);
  const [deepSeekSettingsOpen, setDeepSeekSettingsOpen] = useState<boolean>(false);
  const [deepSeekConfig, setDeepSeekConfig] = useState<DeepSeekConfig>(() => loadDeepSeekConfig());
  const [aiReading, setAiReading] = useState<string>('');
  const [aiModelUsed, setAiModelUsed] = useState<string>('');
  const [quickCopied, setQuickCopied] = useState<boolean>(false);

  const [history, setHistory] = useState<ReadingRecord[]>(() => loadHistory());
  const sessionIdRef = useRef<string>(crypto.randomUUID?.() ?? String(Date.now()));
  const savedSessionIdsRef = useRef<Set<string>>(new Set());
  const revealTimersRef = useRef<number[]>([]);

  const spread = SPREAD_MAP[spreadId];
  const deepSeekReady = isDeepSeekConfigured(deepSeekConfig);

  useEffect(() => {
    warmAllAvailableArtworks();
  }, []);

  useEffect(() => {
    soundEngine.setEnabled(soundEnabled);
  }, [soundEnabled]);

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history.slice(0, 30)));
    } catch {
      // Ignore quota errors
    }
  }, [history]);

  const clearRevealTimers = () => {
    for (const t of revealTimersRef.current) window.clearTimeout(t);
    revealTimersRef.current = [];
  };

  useEffect(() => {
    return () => clearRevealTimers();
  }, []);

  const resetReading = useCallback(
    (nextSpreadId?: SpreadId, nextDeckMode?: DeckMode, keepQuestion = false) => {
      clearRevealTimers();
      const targetSpread = nextSpreadId ?? spreadId;
      const targetMode = nextDeckMode ?? deckMode;
      setSpreadId(targetSpread);
      setDeckMode(targetMode);
      setDeckIds(buildInitialDeckIds(targetMode));
      setDrawnCards([]);
      setPullIntensity(0);
      setInspectSlotIndex(null);
      setSummaryOpen(false);
      setAiReading('');
      setAiModelUsed('');
      setStage('shuffle');
      if (!keepQuestion) setQuestion('');
      sessionIdRef.current = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
    },
    [spreadId, deckMode],
  );

  // Determine the next empty slot index
  const nextSlotIndex = useMemo(() => {
    const taken = new Set(drawnCards.map((d) => d.slotIndex));
    for (let i = 0; i < spread.cardCount; i++) {
      if (!taken.has(i)) return i;
    }
    return -1;
  }, [drawnCards, spread.cardCount]);

  const allDrawn = drawnCards.length >= spread.cardCount;
  const unrevealedCards = useMemo(
    () => drawnCards.filter((d) => !d.isRevealed).sort((a, b) => a.slotIndex - b.slotIndex),
    [drawnCards],
  );
  const allRevealed = allDrawn && unrevealedCards.length === 0;

  // Persist reading once all cards are drawn and revealed
  useEffect(() => {
    if (!allRevealed || drawnCards.length === 0) return;
    const sid = sessionIdRef.current;
    if (savedSessionIdsRef.current.has(sid)) return;
    savedSessionIdsRef.current.add(sid);

    const record: ReadingRecord = {
      id: sid,
      timestamp: Date.now(),
      question,
      spreadId,
      deckMode,
      allowReversed,
      drawnCards,
      aiReading: aiReading || undefined,
      aiModel: aiModelUsed || undefined,
    };
    setHistory((prev) => [record, ...prev.filter((r) => r.id !== sid)].slice(0, 30));
  }, [allRevealed, drawnCards, question, spreadId, deckMode, allowReversed, aiReading, aiModelUsed]);

  // Keep saved history record synced when AI reading or edited question updates
  const handleAiReadingChange = useCallback((text: string, model: string) => {
    setAiReading(text);
    setAiModelUsed(model);
    const sid = sessionIdRef.current;
    if (savedSessionIdsRef.current.has(sid) && text.trim()) {
      setHistory((prev) =>
        prev.map((r) => (r.id === sid ? { ...r, aiReading: text, aiModel: model } : r)),
      );
    }
  }, []);

  const handleShuffleDeck = useCallback(() => {
    setDeckIds((prev) => shuffleArray(prev));
  }, []);

  const handleCutDeck = useCallback(() => {
    setDeckIds((prev) => cutDeckArray(prev));
  }, []);

  const handleDrawCard = useCallback(
    (cardId: number) => {
      if (nextSlotIndex < 0) return;
      // Immediately start high-priority decode while card is still face-down
      preloadCardArtworkById(cardId, true);
      const isReversed = allowReversed ? Math.random() < 0.34 : false;
      const newDrawn: DrawnCard = {
        slotIndex: nextSlotIndex,
        cardId,
        isReversed,
        isRevealed: false,
        drawnAt: Date.now(),
      };

      setDeckIds((prev) => prev.filter((id) => id !== cardId));
      setDrawnCards((prev) => {
        const next = [...prev, newDrawn];
        if (next.length >= spread.cardCount) {
          window.setTimeout(() => {
            setStage('reading');
          }, 320);
        }
        return next;
      });
    },
    [nextSlotIndex, allowReversed, spread.cardCount],
  );

  const handleUndoLastDraw = () => {
    if (drawnCards.length === 0) return;
    const last = drawnCards[drawnCards.length - 1];
    soundEngine.playBrush(0.5);
    setDrawnCards((prev) => prev.slice(0, -1));
    setDeckIds((prev) => {
      const insertAt = Math.floor(prev.length / 2);
      return [...prev.slice(0, insertAt), last.cardId, ...prev.slice(insertAt)];
    });
  };

  const handleCardClick = (drawn: DrawnCard) => {
    if (!drawn.isRevealed) {
      soundEngine.playFlip();
      setDrawnCards((prev) =>
        prev.map((d) => (d.slotIndex === drawn.slotIndex ? { ...d, isRevealed: true } : d)),
      );
    } else {
      setInspectSlotIndex(drawn.slotIndex);
    }
  };

  const handleRevealAll = () => {
    clearRevealTimers();
    const pending = [...unrevealedCards];
    pending.forEach((item, idx) => {
      const t = window.setTimeout(() => {
        soundEngine.playFlip();
        setDrawnCards((prev) =>
          prev.map((d) => (d.slotIndex === item.slotIndex ? { ...d, isRevealed: true } : d)),
        );
      }, idx * 210);
      revealTimersRef.current.push(t);
    });
  };

  const handleQuickCopyPrompt = async () => {
    const text = buildAIPrompt(question, spread, drawnCards, TAROT_CARD_MAP);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setQuickCopied(true);
    window.setTimeout(() => setQuickCopied(false), 2000);
  };

  const handleRestoreRecord = (record: ReadingRecord) => {
    clearRevealTimers();
    sessionIdRef.current = record.id;
    savedSessionIdsRef.current.add(record.id);
    setSpreadId(record.spreadId);
    setDeckMode(record.deckMode);
    setAllowReversed(record.allowReversed);
    setQuestion(record.question);
    setDrawnCards(record.drawnCards.map((d) => ({ ...d, isRevealed: true })));
    setAiReading(record.aiReading ?? '');
    setAiModelUsed(record.aiModel ?? '');
    setDeckIds(buildInitialDeckIds(record.deckMode));
    setInspectSlotIndex(null);
    setStage('reading');
  };

  const nextSlotLabel =
    nextSlotIndex >= 0 && spread.slots[nextSlotIndex] ? spread.slots[nextSlotIndex].label : '已完成抽牌';

  return (
    <div className="app-viewport tarot-table-bg flex flex-col overflow-hidden text-[#f0ebe1]">
      {/* Top Ceremonial Navigation Bar: spacious on iPhone (icon-only right bar, no wrapped text), 3-col centered on desktop */}
      <header className="relative z-30 flex shrink-0 flex-col gap-2.5 border-b border-[#c8a96e]/12 bg-[#0d111a]/76 px-3.5 pt-[max(0.625rem,env(safe-area-inset-top))] pb-2.5 backdrop-blur-xl md:grid md:grid-cols-[1fr_auto_1fr] md:items-center md:gap-3 md:px-6 md:py-3">
        {/* Row 1 on mobile (Brand left + 4 clean circular utility icons right) / Left & Right columns on desktop */}
        <div className="flex items-center justify-between gap-2 md:contents">
          {/* Brand wordmark with matching Arcana celestial emblem */}
          <div className="flex shrink-0 items-center md:justify-self-start">
            <button
              type="button"
              onClick={() => resetReading(spreadId, deckMode, true)}
              className="flex cursor-pointer items-center gap-2 whitespace-nowrap text-left"
            >
              <img
                src="./icons/icon.svg"
                alt=""
                aria-hidden="true"
                className="h-7 w-7 shrink-0 rounded-lg ring-1 ring-[#c8a96e]/35"
              />
              <span className="font-serif-display text-lg font-semibold tracking-[0.14em] text-[#e5cc9b] sm:text-xl">
                ARCANA
              </span>
              <span className="hidden text-xs text-[#8f96a6] xl:inline">塔罗占卜台</span>
            </button>
          </div>

          {/* Right utility controls */}
          <div className="flex shrink-0 items-center gap-1.5 md:col-start-3 md:justify-self-end">
            {/* 78 / 22 Deck Toggle (Desktop header; on mobile lives cleanly in ShuffleDeckStage to avoid header crowding) */}
            <button
              type="button"
              onClick={() => {
                const nextMode: DeckMode = deckMode === 'full' ? 'major' : 'full';
                soundEngine.playBrush(0.5);
                resetReading(spreadId, nextMode, true);
              }}
              title="切换完整78张牌或仅22张大阿尔卡那"
              className="glass-bar hidden h-8 shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full px-3 text-xs text-[#d7cfc1] tabular-nums transition-colors hover:border-[#c8a96e]/45 hover:text-[#f0ebe1] md:inline-flex"
            >
              {deckMode === 'full' ? '78张' : '22大牌'}
            </button>

            {/* Upright / Reversed Toggle (Desktop header; on mobile lives cleanly in ShuffleDeckStage) */}
            <button
              type="button"
              onClick={() => {
                soundEngine.playBrush(0.45);
                setAllowReversed((v) => !v);
              }}
              title="开启或关闭逆位抽牌"
              className={`hidden h-8 shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full border px-3 text-xs transition-colors md:inline-flex ${
                allowReversed
                  ? 'border-[#c8a96e]/42 bg-[#c8a96e]/14 text-[#e5cc9b]'
                  : 'border-[#c8a96e]/16 bg-[#11151e]/60 text-[#8a91a0] hover:text-[#d7cfc1]'
              }`}
            >
              {allowReversed ? '含逆位' : '仅正位'}
            </button>

            {/* Sound Toggle */}
            <button
              type="button"
              onClick={() => setSoundEnabled((v) => !v)}
              aria-label={soundEnabled ? '静音' : '开启音效'}
              title={soundEnabled ? '音效已开启' : '音效已静音'}
              className="glass-bar inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#c8c0b3] transition-colors hover:border-[#c8a96e]/45 hover:text-[#f0ebe1]"
            >
              {soundEnabled ? (
                <Volume2 className="h-3.5 w-3.5" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 text-[#7c8393]" />
              )}
            </button>

            {/* History Button */}
            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              aria-label="本地占卜记录"
              title="本地占卜记录"
              className="glass-bar inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full text-xs text-[#d7cfc1] transition-colors hover:border-[#c8a96e]/45 hover:text-[#f0ebe1] lg:w-auto lg:px-3"
            >
              <History className="h-3.5 w-3.5 text-[#c8a96e]" />
              <span className="hidden lg:inline">记录</span>
            </button>

            {/* DeepSeek API Settings Button (subtle antique-gold highlight when configured, no jarring bright dot) */}
            <button
              type="button"
              onClick={() => setDeepSeekSettingsOpen(true)}
              aria-label="配置 DeepSeek AI 接口"
              title={
                deepSeekReady ? `DeepSeek AI 已就绪 (${deepSeekConfig.model})` : '配置 DeepSeek API 接口'
              }
              className={`glass-bar inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full text-xs transition-colors lg:w-auto lg:px-3 ${
                deepSeekReady
                  ? 'border-[#c8a96e]/52 bg-[#c8a96e]/14 text-[#f0d8a4] hover:border-[#e5cc9b]/70'
                  : 'text-[#9aa0ad] hover:border-[#c8a96e]/45 hover:text-[#f0ebe1]'
              }`}
            >
              <Sparkles
                className={`h-3.5 w-3.5 ${deepSeekReady ? 'text-[#e5cc9b]' : 'text-[#c8a96e]/70'}`}
              />
              <span className="hidden lg:inline">DeepSeek</span>
            </button>

            {/* Deck Inspector Button */}
            <button
              type="button"
              onClick={() => setDeckInspectorOpen(true)}
              aria-label="78张牌库与批量换图核对"
              title="78张牌库与批量换图核对"
              className="glass-bar inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full text-xs text-[#d7cfc1] transition-colors hover:border-[#c8a96e]/45 hover:text-[#f0ebe1] lg:w-auto lg:px-3"
            >
              <Layers className="h-3.5 w-3.5 text-[#c8a96e]" />
              <span className="hidden lg:inline">牌库</span>
            </button>
          </div>
        </div>

        {/* Spread Segmented Selector: dead-center on desktop, full-width equal 4-col bar on mobile */}
        <nav
          aria-label="选择牌阵"
          className="flex w-full items-center justify-center md:col-start-2 md:row-start-1 md:w-auto"
        >
          <div className="glass-bar grid w-full grid-cols-4 items-center rounded-full p-0.5 md:inline-flex md:w-auto">
            {SPREADS.map((item) => {
              const active = item.id === spreadId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id !== spreadId) {
                      soundEngine.playBrush(0.5);
                      resetReading(item.id, deckMode, true);
                    }
                  }}
                  className={`cursor-pointer whitespace-nowrap rounded-full px-2 py-1.5 text-center text-xs transition-colors md:px-3.5 md:text-[13px] ${
                    active
                      ? 'bg-[#c8a96e] font-semibold text-[#0b0e14]'
                      : 'text-[#b5bcc9] hover:text-[#f0ebe1]'
                  }`}
                >
                  {item.shortName}
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      {/* Main Interactive Ceremonial Table */}
      <main className="relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden">
        <AnimatePresence mode="wait">
          {stage === 'shuffle' && (
            <motion.section
              key="stage-shuffle"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -16 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="h-full w-full"
            >
              <ShuffleDeckStage
                spread={spread}
                deckCount={deckIds.length}
                deckMode={deckMode}
                allowReversed={allowReversed}
                question={question}
                onQuestionChange={setQuestion}
                onToggleDeckMode={() => {
                  const nextMode: DeckMode = deckMode === 'full' ? 'major' : 'full';
                  soundEngine.playBrush(0.5);
                  resetReading(spreadId, nextMode, true);
                }}
                onToggleAllowReversed={() => {
                  soundEngine.playBrush(0.45);
                  setAllowReversed((v) => !v);
                }}
                onShuffleDeck={handleShuffleDeck}
                onCutDeck={handleCutDeck}
                onProceedToFan={() => setStage('fan')}
              />
            </motion.section>
          )}

          {stage === 'fan' && (
            <motion.section
              key="stage-fan"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22 }}
              className="flex h-full w-full flex-col"
            >
              {/* Top compact status bar inside fan stage: balanced 3-col alignment */}
              <div className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 pt-2.5 sm:px-6">
                <div className="justify-self-start">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playBrush(0.4);
                      resetReading(spreadId, deckMode, true);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-xs text-[#9aa0ad] transition-colors hover:bg-[#c8a96e]/12 hover:text-[#f0ebe1]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>返回洗牌</span>
                  </button>
                </div>

                <div className="min-w-0 justify-self-center">
                  {question.trim() && (
                    <p className="hidden max-w-md truncate text-center text-xs text-[#b9b2a4] md:block">
                      「{question.trim()}」
                    </p>
                  )}
                </div>

                <div className="justify-self-end">
                  <button
                    type="button"
                    disabled={drawnCards.length === 0}
                    onClick={handleUndoLastDraw}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-xs text-[#9aa0ad] transition-colors hover:bg-[#c8a96e]/12 hover:text-[#f0ebe1] disabled:pointer-events-none disabled:opacity-30"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                    <span>撤回上一张</span>
                  </button>
                </div>
              </div>

              {/* Upper area: Live Spread Slots */}
              <div className="min-h-0 flex-1">
                <SpreadBoard
                  spread={spread}
                  drawnCards={drawnCards}
                  nextSlotIndex={nextSlotIndex}
                  compact
                  pullIntensity={pullIntensity}
                  showArtworkOverlay={showArtworkOverlay}
                  onCardClick={handleCardClick}
                />
              </div>

              {/* Bottom area: Interactive Arc Fan */}
              <motion.div
                initial={{ y: 90, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 110, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 260, damping: 28 }}
                className="shrink-0"
              >
                <ArcFanDrawer
                  remainingCardIds={deckIds}
                  nextSlotLabel={nextSlotLabel}
                  drawnCount={drawnCards.length}
                  totalRequired={spread.cardCount}
                  onDrawCard={handleDrawCard}
                  onPullIntensityChange={setPullIntensity}
                />
              </motion.div>
            </motion.section>
          )}

          {stage === 'reading' && (
            <motion.section
              key="stage-reading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
              className="flex h-full w-full flex-col"
            >
              {/* Reading subtitle / question banner */}
              <div className="flex shrink-0 flex-col items-center px-4 pt-3 text-center">
                <div className="flex items-center gap-2 text-xs text-[#9aa0ad]">
                  <span className="text-[#e5cc9b]">{spread.name}</span>
                  <span className="text-[#c8a96e]/40">·</span>
                  <span>
                    {allRevealed
                      ? '点击任意牌面可放大精读详情'
                      : `已翻开 ${drawnCards.length - unrevealedCards.length} / ${drawnCards.length} 张 · 点击单张翻牌`}
                  </span>
                </div>
                {question.trim() && (
                  <p className="mt-1 max-w-xl truncate text-sm text-[#e5ded0]">「{question.trim()}」</p>
                )}
              </div>

              {/* Full ceremonial spread board */}
              <div className="min-h-0 flex-1">
                <SpreadBoard
                  spread={spread}
                  drawnCards={drawnCards}
                  nextSlotIndex={-1}
                  compact={false}
                  pullIntensity={0}
                  showArtworkOverlay={showArtworkOverlay}
                  onCardClick={handleCardClick}
                />
              </div>

              {/* Bottom floating reading controls: strictly centered dock with iOS safe-area inset */}
              <div className="flex w-full shrink-0 flex-col items-center justify-center gap-2.5 px-4 pt-1 pb-[max(1.25rem,calc(env(safe-area-inset-bottom)+0.5rem))] sm:flex-row sm:gap-3 sm:pb-6">
                {!allRevealed ? (
                  <div className="mx-auto flex items-center justify-center gap-2.5 sm:gap-3">
                    <button
                      type="button"
                      onClick={handleRevealAll}
                      className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-full bg-[#c8a96e] px-6 text-sm font-semibold text-[#0b0e14] shadow-[0_8px_24px_rgba(200,169,110,0.28)] transition-transform hover:bg-[#d8bc85] active:scale-[0.97]"
                    >
                      <Sparkles className="h-4 w-4" />
                      <span>依次翻开全部</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playCut();
                        resetReading(spreadId, deckMode, false);
                      }}
                      className="glass-bar inline-flex h-11 cursor-pointer items-center justify-center gap-1.5 rounded-full px-4 text-sm text-[#b9b2a4] transition-colors hover:border-[#c8a96e]/40 hover:text-[#f0ebe1] active:scale-[0.97]"
                    >
                      <RotateCcw className="h-4 w-4" />
                      <span>重新占卜</span>
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setSummaryTab('synthesis');
                        setSummaryOpen(true);
                      }}
                      className="mx-auto inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-full bg-[#c8a96e] px-7 text-sm font-semibold text-[#0b0e14] shadow-[0_8px_24px_rgba(200,169,110,0.28)] transition-transform hover:bg-[#d8bc85] active:scale-[0.97] sm:mx-0"
                    >
                      <BookOpen className="h-4 w-4" />
                      <span>深度牌阵解读</span>
                    </button>

                    <div className="glass-bar mx-auto grid h-11 w-full max-w-[320px] grid-cols-3 items-center rounded-full p-1 sm:mx-0 sm:inline-flex sm:w-auto sm:max-w-none">
                      <button
                        type="button"
                        onClick={() => {
                          setSummaryTab('deepseek');
                          setSummaryOpen(true);
                        }}
                        className="inline-flex h-full cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-medium text-[#e5cc9b] transition-colors hover:bg-[#c8a96e]/14 active:scale-[0.97] sm:px-3.5 sm:text-sm"
                      >
                        <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#c8a96e]" />
                        <span>DeepSeek</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleQuickCopyPrompt}
                        className="inline-flex h-full cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap border-x border-[#c8a96e]/18 px-3 text-xs text-[#e5ded0] transition-colors hover:bg-[#c8a96e]/14 active:scale-[0.97] sm:px-3.5 sm:text-sm"
                      >
                        {quickCopied ? (
                          <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        ) : (
                          <Copy className="h-3.5 w-3.5 shrink-0 text-[#c8a96e]" />
                        )}
                        <span>{quickCopied ? '已复制' : '复制提示词'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playCut();
                          resetReading(spreadId, deckMode, false);
                        }}
                        className="inline-flex h-full cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs text-[#b9b2a4] transition-colors hover:bg-[#c8a96e]/14 hover:text-[#f0ebe1] active:scale-[0.97] sm:px-3.5 sm:text-sm"
                      >
                        <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                        <span>重抽</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            </motion.section>
          )}
        </AnimatePresence>
      </main>

      {/* Modals & Drawers */}
      <CardDetailModal
        spread={spread}
        drawnCards={drawnCards}
        activeSlotIndex={inspectSlotIndex}
        showArtworkOverlay={showArtworkOverlay}
        onSelectSlot={setInspectSlotIndex}
        onClose={() => setInspectSlotIndex(null)}
      />

      <ReadingSummaryDrawer
        open={summaryOpen}
        initialTab={summaryTab}
        question={question}
        onQuestionChange={setQuestion}
        spread={spread}
        drawnCards={drawnCards}
        deepSeekConfig={deepSeekConfig}
        aiReading={aiReading}
        aiModelUsed={aiModelUsed}
        onAiReadingChange={handleAiReadingChange}
        onOpenDeepSeekSettings={() => setDeepSeekSettingsOpen(true)}
        onClose={() => setSummaryOpen(false)}
        onInspectCard={(slotIdx) => setInspectSlotIndex(slotIdx)}
      />

      <DeepSeekSettingsModal
        open={deepSeekSettingsOpen}
        onClose={() => setDeepSeekSettingsOpen(false)}
        onConfigSaved={setDeepSeekConfig}
      />

      <HistoryDrawer
        open={historyOpen}
        records={history}
        onClose={() => setHistoryOpen(false)}
        onRestoreRecord={handleRestoreRecord}
        onDeleteRecord={(id) => setHistory((prev) => prev.filter((r) => r.id !== id))}
        onClearAll={() => setHistory([])}
      />

      <DeckInspectorModal
        open={deckInspectorOpen}
        showArtworkOverlay={showArtworkOverlay}
        onToggleArtworkOverlay={setShowArtworkOverlay}
        onClose={() => setDeckInspectorOpen(false)}
      />
    </div>
  );
};

export default App;
