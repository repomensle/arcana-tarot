import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, RotateCw, X } from 'lucide-react';
import { SUIT_META, TAROT_CARD_MAP } from '../data/tarotDeck';
import { TarotCard3D } from './TarotCardFace';
import type { DrawnCard, SpreadConfig } from '../types/tarot';

interface CardDetailModalProps {
  spread: SpreadConfig;
  drawnCards: DrawnCard[];
  activeSlotIndex: number | null;
  showArtworkOverlay: boolean;
  onSelectSlot: (slotIndex: number) => void;
  onClose: () => void;
}

export const CardDetailModal: React.FC<CardDetailModalProps> = ({
  spread,
  drawnCards,
  activeSlotIndex,
  showArtworkOverlay,
  onSelectSlot,
  onClose,
}) => {
  const [inspectUpright, setInspectUpright] = useState(false);

  const revealedList = [...drawnCards]
    .filter((d) => d.isRevealed)
    .sort((a, b) => a.slotIndex - b.slotIndex);

  const currentIdx = revealedList.findIndex((d) => d.slotIndex === activeSlotIndex);
  const currentDrawn = currentIdx >= 0 ? revealedList[currentIdx] : null;
  const card = currentDrawn ? TAROT_CARD_MAP[currentDrawn.cardId] : null;
  const slot = currentDrawn ? spread.slots[currentDrawn.slotIndex] : null;

  useEffect(() => {
    setInspectUpright(false);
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
          className="app-viewport z-50 flex items-center justify-center bg-[#06080d]/78 p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-md sm:p-6"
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
            <div className="flex items-center justify-between border-b border-[#c8a96e]/15 px-5 py-3.5 sm:px-6">
              <div className="flex items-center gap-2.5 text-sm">
                <span className="font-medium text-[#e5cc9b]">{slot.label}</span>
                <span className="text-[#c8a96e]/40">·</span>
                <span className="tabular-nums text-xs text-[#9aa0ad]">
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
            <div className="thin-scroll grid flex-1 grid-cols-1 gap-6 overflow-y-auto p-5 sm:grid-cols-[308px_1fr] sm:gap-8 sm:p-7">
              {/* Left: 3D tiltable large card */}
              <div className="flex flex-col items-center">
                <div className="w-[224px] sm:w-[292px]">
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

              {/* Right: Meaning & metadata */}
              <div className="flex flex-col justify-between gap-5">
                <div>
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <h2 className="font-serif-display text-2xl font-semibold tracking-tight text-[#f3eee4] sm:text-3xl">
                      {card.nameZh}
                    </h2>
                    <span className="font-serif-display text-base text-[#9aa0ad]">{card.nameEn}</span>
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

                  <p className="mt-1.5 text-xs text-[#9aa0ad]">
                    {SUIT_META[card.suit].labelZh} · {SUIT_META[card.suit].elementZh} · 编号{' '}
                    <span className="tabular-nums">#{String(card.id).padStart(2, '0')}</span>
                  </p>

                  {/* Slot context */}
                  <div className="mt-4 rounded-xl border border-[#c8a96e]/16 bg-[#0e121b]/70 px-4 py-3">
                    <div className="text-xs font-medium text-[#c8a96e]">牌位含义 · {slot.label}</div>
                    <p className="mt-1 text-sm leading-relaxed text-[#d7cfc1]">{slot.description}</p>
                  </div>

                  {/* Active orientation keywords & interpretation */}
                  <div className="mt-4">
                    <div className="flex flex-wrap gap-2">
                      {(currentDrawn.isReversed ? card.keywordsReversed : card.keywordsUpright).map((kw) => (
                        <span
                          key={kw}
                          className="rounded-md border border-[#c8a96e]/25 bg-[#161c2a] px-2.5 py-1 text-xs text-[#f0ebe1]"
                        >
                          {kw}
                        </span>
                      ))}
                    </div>

                    <p className="mt-3.5 text-sm leading-relaxed text-[#f0ebe1]">
                      {currentDrawn.isReversed ? card.meaningReversed : card.meaningUpright}
                    </p>
                  </div>

                  {/* Opposite orientation reference */}
                  <div className="mt-5 border-t border-[#c8a96e]/12 pt-4">
                    <div className="text-xs text-[#8b92a1]">
                      {currentDrawn.isReversed ? '正位参考' : '逆位参考'}：
                      {(currentDrawn.isReversed ? card.keywordsUpright : card.keywordsReversed).join(' · ')}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#9aa0ad]">
                      {currentDrawn.isReversed ? card.meaningUpright : card.meaningReversed}
                    </p>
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
                    <span className="text-xs text-[#7f8696]">支持键盘 ← → 切换</span>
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
