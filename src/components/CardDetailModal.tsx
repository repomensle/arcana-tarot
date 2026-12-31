import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Briefcase,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Coins,
  Compass,
  Heart,
  HelpCircle,
  Lightbulb,
  RotateCw,
  Sparkles,
  X,
} from 'lucide-react';
import { SUIT_META, TAROT_CARD_MAP } from '../data/tarotDeck';
import { getCardDeepProfile } from '../data/tarotDeepKnowledge';
import { detectQuestionTopic } from '../utils/tarotInterpreter';
import { TarotCard3D } from './TarotCardFace';
import type { DrawnCard, SpreadConfig } from '../types/tarot';

type DetailTab = 'core' | 'love' | 'career' | 'finance' | 'symbol';

interface CardDetailModalProps {
  question?: string;
  spread: SpreadConfig;
  drawnCards: DrawnCard[];
  activeSlotIndex: number | null;
  showArtworkOverlay: boolean;
  onSelectSlot: (slotIndex: number) => void;
  onClose: () => void;
}

const TAB_ITEMS: Array<{ id: DetailTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'core', label: '核心', icon: Compass },
  { id: 'love', label: '感情', icon: Heart },
  { id: 'career', label: '事业', icon: Briefcase },
  { id: 'finance', label: '财运', icon: Coins },
  { id: 'symbol', label: '密码', icon: Sparkles },
];

export const CardDetailModal: React.FC<CardDetailModalProps> = ({
  question = '',
  spread,
  drawnCards,
  activeSlotIndex,
  showArtworkOverlay,
  onSelectSlot,
  onClose,
}) => {
  const [inspectUpright, setInspectUpright] = useState(false);
  const [activeTab, setActiveTab] = useState<DetailTab>('core');
  const [showOpposite, setShowOpposite] = useState(false);
  const [wasOpen, setWasOpen] = useState(false);

  const revealedList = [...drawnCards]
    .filter((d) => d.isRevealed)
    .sort((a, b) => a.slotIndex - b.slotIndex);

  const currentIdx = revealedList.findIndex((d) => d.slotIndex === activeSlotIndex);
  const currentDrawn = currentIdx >= 0 ? revealedList[currentIdx] : null;
  const card = currentDrawn ? TAROT_CARD_MAP[currentDrawn.cardId] : null;
  const slot = currentDrawn ? spread.slots[currentDrawn.slotIndex] : null;
  const profile = card ? getCardDeepProfile(card.id) : undefined;
  const matchedDomain = detectQuestionTopic(question);

  const isOpen = activeSlotIndex !== null;

  useEffect(() => {
    if (isOpen && !wasOpen) {
      setActiveTab('core');
    }
    setWasOpen(isOpen);
  }, [isOpen, wasOpen]);

  useEffect(() => {
    setInspectUpright(false);
    setShowOpposite(false);
  }, [activeSlotIndex]);

  useEffect(() => {
    if (activeSlotIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft' && currentIdx > 0) {
        onSelectSlot(revealedList[currentIdx - 1].slotIndex);
      }
      if (e.key === 'ArrowRight' && currentIdx >= 0 && currentIdx < revealedList.length - 1) {
        onSelectSlot(revealedList[currentIdx + 1].slotIndex);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeSlotIndex, currentIdx, revealedList, onClose, onSelectSlot]);

  const orient = currentDrawn?.isReversed ? 'reversed' : 'upright';
  const oppOrient = currentDrawn?.isReversed ? 'upright' : 'reversed';

  return (
    <AnimatePresence>
      {currentDrawn && card && slot && (
        <motion.div
          key="card-detail-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          className="app-viewport z-50 flex items-center justify-center bg-[#06080d]/78 p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md sm:p-6"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ type: 'spring', stiffness: 320, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-panel relative flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl shadow-[0_24px_60px_-12px_rgba(4,7,14,0.68)]"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#c8a96e]/15 px-5 py-3 sm:px-6">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-medium text-[#e5cc9b]">{slot.label}</span>
                <span className="text-[#c8a96e]/35">·</span>
                <span className="tabular-nums text-[#8d95a6]">
                  {currentIdx + 1} / {revealedList.length}
                </span>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="关闭牌面详情"
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[#9aa0ad] transition-colors hover:bg-[#c8a96e]/15 hover:text-[#f0ebe1]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="thin-scroll grid flex-1 grid-cols-1 gap-5 overflow-y-auto p-5 sm:grid-cols-[276px_1fr] sm:gap-7 sm:p-6">
              {/* Left: 3D tiltable large card */}
              <div className="flex flex-col items-center justify-center sm:justify-start">
                <div className="w-[210px] sm:w-[264px]">
                  <TarotCard3D
                    card={card}
                    isRevealed
                    isReversed={currentDrawn.isReversed && !inspectUpright}
                    showArtworkOverlay={showArtworkOverlay}
                    size="lg"
                    shadowMode="elevated"
                    interactiveTilt
                  />
                </div>
                {currentDrawn.isReversed && (
                  <button
                    type="button"
                    onClick={() => setInspectUpright((v) => !v)}
                    className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#c8a96e]/25 bg-[#121723]/80 px-3 py-1 text-xs text-[#d7cfc1] transition-colors hover:border-[#c8a96e]/55 hover:text-[#f0ebe1]"
                  >
                    <RotateCw className="h-3.5 w-3.5 text-[#c8a96e]" />
                    <span>{inspectUpright ? '恢复逆位朝向' : '临时扶正查看牌面'}</span>
                  </button>
                )}
              </div>

              {/* Right: Compact tabbed card reader */}
              <div className="flex min-h-0 flex-col justify-between gap-4">
                <div className="space-y-3.5">
                  {/* Card Identity */}
                  <div>
                    <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                      <h2 className="font-serif-display text-2xl font-semibold tracking-tight text-[#f3eee4] sm:text-3xl">
                        {card.nameZh}
                      </h2>
                      <span className="font-serif-display text-sm text-[#9aa0ad] sm:text-base">
                        {card.nameEn}
                      </span>
                      <span
                        className={`ml-auto rounded px-2 py-0.5 text-xs font-medium ${
                          currentDrawn.isReversed
                            ? 'bg-[#c8a96e]/16 text-[#e5cc9b] ring-1 ring-[#c8a96e]/35'
                            : 'bg-emerald-500/12 text-emerald-300 ring-1 ring-emerald-400/25'
                        }`}
                      >
                        {currentDrawn.isReversed ? '逆位' : '正位'}
                      </span>
                    </div>

                    <p className="mt-1 text-xs text-[#9aa0ad]">
                      {SUIT_META[card.suit].labelZh} · {profile?.astrology ?? SUIT_META[card.suit].elementZh}
                      {profile ? ` · ${profile.archetype}` : ` · #${String(card.id).padStart(2, '0')}`}
                    </p>

                    {/* De-emphasized quiet single-line slot context */}
                    <p className="mt-1 text-xs leading-relaxed text-[#7f8798]">
                      牌位「{slot.shortLabel}」：{slot.description}
                    </p>
                  </div>

                  {/* Active orientation keywords */}
                  <div className="flex flex-wrap gap-1.5">
                    {(currentDrawn.isReversed ? card.keywordsReversed : card.keywordsUpright).map((kw) => (
                      <span
                        key={kw}
                        className="rounded-md border border-[#c8a96e]/22 bg-[#161c2a] px-2.5 py-0.5 text-xs text-[#e5ded0]"
                      >
                        {kw}
                      </span>
                    ))}
                  </div>

                  {/* Compact 5-Tab Segmented Bar */}
                  <div className="grid grid-cols-5 gap-1 rounded-xl border border-[#c8a96e]/18 bg-[#0c1018]/85 p-1">
                    {TAB_ITEMS.map(({ id, label, icon: Icon }) => {
                      const active = activeTab === id;
                      const isMatched =
                        (id === 'love' && matchedDomain === 'love') ||
                        (id === 'career' && matchedDomain === 'career') ||
                        (id === 'finance' && matchedDomain === 'finance');
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setActiveTab(id)}
                          className={`relative inline-flex cursor-pointer items-center justify-center gap-1 rounded-lg py-1.5 text-xs transition-colors ${
                            active
                              ? 'bg-[#c8a96e] font-semibold text-[#0b0e14]'
                              : 'text-[#a8afbe] hover:bg-[#c8a96e]/10 hover:text-[#f0ebe1]'
                          }`}
                        >
                          <Icon className="hidden h-3 w-3 sm:inline-block" />
                          <span>{label}</span>
                          {isMatched && !active && (
                            <span
                              title="贴合当前提问"
                              className="h-1.5 w-1.5 rounded-full bg-[#e5cc9b]"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Tab Content Panel */}
                  <div className="min-h-[196px]">
                    {activeTab === 'core' && (
                      <div className="space-y-3">
                        <div className="rounded-xl border border-[#c8a96e]/18 bg-[#111622]/78 p-4">
                          <div className="text-[11px] font-medium text-[#c8a96e]">
                            {currentDrawn.isReversed ? '逆位能量机制' : '正位核心深解'}
                          </div>
                          <p className="mt-1.5 text-sm leading-relaxed text-[#f0ebe1]">
                            {profile
                              ? orient === 'reversed'
                                ? profile.deepReversed
                                : profile.deepUpright
                              : currentDrawn.isReversed
                                ? card.meaningReversed
                                : card.meaningUpright}
                          </p>
                        </div>

                        {profile && (
                          <div className="rounded-xl border border-[#c8a96e]/20 bg-[#151b28]/85 px-4 py-3">
                            <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#e5cc9b]">
                              <Lightbulb className="h-3.5 w-3.5 text-[#c8a96e]" />
                              <span>当下微调建议</span>
                            </div>
                            <p className="mt-1 text-xs leading-relaxed text-[#dfd8cb]">
                              {profile.advice[orient]}
                            </p>
                          </div>
                        )}

                        <div className="pt-0.5">
                          <button
                            type="button"
                            onClick={() => setShowOpposite((v) => !v)}
                            className="inline-flex cursor-pointer items-center gap-1 text-xs text-[#8b92a1] transition-colors hover:text-[#e5cc9b]"
                          >
                            <span>
                              {showOpposite
                                ? `收起${currentDrawn.isReversed ? '正位' : '逆位'}对照`
                                : `查看${currentDrawn.isReversed ? '正位' : '逆位'}对照`}
                            </span>
                            {showOpposite ? (
                              <ChevronUp className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )}
                          </button>

                          {showOpposite && (
                            <div className="mt-2 rounded-lg border border-[#c8a96e]/12 bg-[#0c1018]/65 px-3.5 py-2.5 text-xs">
                              <div className="text-[#a8afbe]">
                                {currentDrawn.isReversed ? '正位关键词' : '逆位关键词'}：
                                {(currentDrawn.isReversed ? card.keywordsUpright : card.keywordsReversed).join(' · ')}
                              </div>
                              <p className="mt-1 leading-relaxed text-[#9aa0ad]">
                                {profile
                                  ? oppOrient === 'reversed'
                                    ? profile.deepReversed
                                    : profile.deepUpright
                                  : currentDrawn.isReversed
                                    ? card.meaningUpright
                                    : card.meaningReversed}
                              </p>
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {(activeTab === 'love' || activeTab === 'career' || activeTab === 'finance') && (
                      <div className="space-y-3">
                        <div className="rounded-xl border border-[#c8a96e]/18 bg-[#111622]/78 p-4">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-medium text-[#e5cc9b]">
                              {activeTab === 'love'
                                ? '感情关系切面'
                                : activeTab === 'career'
                                  ? '事业学业切面'
                                  : '财务资源切面'}{' '}
                              · {currentDrawn.isReversed ? '逆位' : '正位'}
                            </span>
                            {matchedDomain === activeTab && (
                              <span className="rounded-full bg-[#c8a96e]/18 px-2 py-0.5 text-[10px] text-[#e5cc9b]">
                                贴合你的提问
                              </span>
                            )}
                          </div>
                          <p className="mt-2 text-sm leading-relaxed text-[#f0ebe1]">
                            {profile
                              ? profile[activeTab][orient]
                              : currentDrawn.isReversed
                                ? card.meaningReversed
                                : card.meaningUpright}
                          </p>
                        </div>

                        {profile && (
                          <div className="rounded-lg border border-[#c8a96e]/12 bg-[#0c1018]/65 px-3.5 py-2.5">
                            <div className="text-[11px] text-[#8b92a1]">
                              若为{currentDrawn.isReversed ? '正位' : '逆位'}参考
                            </div>
                            <p className="mt-1 text-xs leading-relaxed text-[#9aa0ad]">
                              {profile[activeTab][oppOrient]}
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    {activeTab === 'symbol' && (
                      <div className="space-y-3">
                        <div className="rounded-xl border border-[#c8a96e]/18 bg-[#111622]/78 p-4">
                          <div className="text-[11px] font-medium text-[#c8a96e]">牌面象征解码</div>
                          <p className="mt-1.5 text-sm leading-relaxed text-[#e8e1d4]">
                            {profile?.symbolism ?? (currentDrawn.isReversed ? card.meaningReversed : card.meaningUpright)}
                          </p>
                        </div>

                        {profile && (
                          <>
                            <div className="grid grid-cols-2 gap-2.5">
                              <div className="rounded-lg border border-[#c8a96e]/14 bg-[#0d121c]/80 px-3 py-2">
                                <div className="text-[10px] text-[#8b92a1]">占星与元素</div>
                                <div className="mt-0.5 text-xs font-medium text-[#dfd8cb]">
                                  {profile.astrology}
                                </div>
                              </div>
                              <div className="rounded-lg border border-[#c8a96e]/14 bg-[#0d121c]/80 px-3 py-2">
                                <div className="text-[10px] text-[#8b92a1]">数字 / 原型</div>
                                <div className="mt-0.5 text-xs font-medium text-[#dfd8cb]">
                                  {profile.archetype}
                                </div>
                              </div>
                            </div>

                            <div className="rounded-xl border border-[#c8a96e]/22 bg-[#151b28]/85 px-4 py-3">
                              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#e5cc9b]">
                                <HelpCircle className="h-3.5 w-3.5 text-[#c8a96e]" />
                                <span>自省之问</span>
                              </div>
                              <p className="mt-1 text-xs leading-relaxed text-[#f0ebe1]">
                                「{profile.reflection[orient]}」
                              </p>
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Prev / Next navigation across drawn cards */}
                {revealedList.length > 1 && (
                  <div className="flex items-center justify-between border-t border-[#c8a96e]/14 pt-3">
                    <button
                      type="button"
                      disabled={currentIdx <= 0}
                      onClick={() => currentIdx > 0 && onSelectSlot(revealedList[currentIdx - 1].slotIndex)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-full px-3 py-1.5 text-xs text-[#e5ded0] transition-colors hover:bg-[#c8a96e]/15 disabled:cursor-not-allowed disabled:opacity-35"
                    >
                      <ChevronLeft className="h-4 w-4" />
                      <span>上一张</span>
                    </button>
                    <span className="hidden text-xs text-[#7f8696] sm:inline">支持键盘 ← → 切换</span>
                    <button
                      type="button"
                      disabled={currentIdx >= revealedList.length - 1}
                      onClick={() =>
                        currentIdx < revealedList.length - 1 &&
                        onSelectSlot(revealedList[currentIdx + 1].slotIndex)
                      }
                      className="inline-flex cursor-pointer items-center gap-1 rounded-full px-3 py-1.5 text-xs text-[#e5ded0] transition-colors hover:bg-[#c8a96e]/15 disabled:cursor-not-allowed disabled:opacity-35"
                    >
                      <span>下一张</span>
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
