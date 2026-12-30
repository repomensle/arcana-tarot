import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Copy, Image as ImageIcon, RotateCw, X } from 'lucide-react';
import { getDeckFilenameManifest, SUIT_META, TAROT_DECK } from '../data/tarotDeck';
import {
  getLoadedArtworkCount,
  resolveCardArtworkUrl,
  resolveCardBackArtworkUrl,
  TarotCardBack,
  TarotCardFront,
} from './TarotCardFace';
import type { SuitType } from '../types/tarot';

interface DeckInspectorModalProps {
  open: boolean;
  showArtworkOverlay: boolean;
  onToggleArtworkOverlay: (next: boolean) => void;
  onClose: () => void;
}

type FilterKey = 'all' | SuitType;

const FILTERS: Array<{ key: FilterKey; label: string }> = [
  { key: 'all', label: '全部 78' },
  { key: 'major', label: '大阿尔卡那 22' },
  { key: 'wands', label: '权杖 14' },
  { key: 'cups', label: '圣杯 14' },
  { key: 'swords', label: '宝剑 14' },
  { key: 'pentacles', label: '星币 14' },
];

export const DeckInspectorModal: React.FC<DeckInspectorModalProps> = ({
  open,
  showArtworkOverlay,
  onToggleArtworkOverlay,
  onClose,
}) => {
  const [filter, setFilter] = useState<FilterKey>('all');
  const [previewReversed, setPreviewReversed] = useState(false);
  const [copiedManifest, setCopiedManifest] = useState(false);

  const loadedCount = useMemo(() => getLoadedArtworkCount(TAROT_DECK), []);
  const hasCustomBack = Boolean(resolveCardBackArtworkUrl());

  const filteredCards = useMemo(() => {
    if (filter === 'all') return TAROT_DECK;
    return TAROT_DECK.filter((c) => c.suit === filter);
  }, [filter]);

  const handleCopyManifest = async () => {
    const text = getDeckFilenameManifest();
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
    setCopiedManifest(true);
    window.setTimeout(() => setCopiedManifest(false), 2000);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="inspector-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          className="app-viewport z-50 flex items-center justify-center bg-[#06080d]/82 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md sm:p-6"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 10 }}
            transition={{ type: 'spring', stiffness: 320, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-panel flex h-[90dvh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl shadow-[0_32px_90px_rgba(0,0,0,0.82)]"
          >
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#c8a96e]/16 px-5 py-4 sm:px-6">
              <div>
                <h2 className="font-serif-display text-xl font-semibold text-[#f3eee4] sm:text-2xl">
                  78 张牌库与批量换图核对
                </h2>
                <p className="mt-0.5 text-xs text-[#9aa0ad] tabular-nums">
                  比例 2:3 (WebP 高清轻量化) · 资源目录 <code className="text-[#e5cc9b]">public/cards/</code> · 已加载牌面{' '}
                  <strong className="text-[#f0ebe1]">{loadedCount} / 78</strong> · 牌背：
                  <strong className="text-[#f0ebe1]">{hasCustomBack ? '已替换' : '矢量占位'}</strong>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyManifest}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#c8a96e]/35 bg-[#c8a96e]/14 px-3.5 py-1.5 text-xs font-medium text-[#e5cc9b] transition-colors hover:bg-[#c8a96e]/24"
                >
                  {copiedManifest ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedManifest ? '已复制 78 张命名清单' : '复制命名清单'}</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="关闭牌库核对"
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[#9aa0ad] transition-colors hover:bg-[#c8a96e]/15 hover:text-[#f0ebe1]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Filter & preview controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#c8a96e]/12 bg-[#0e121b]/60 px-5 py-3 sm:px-6">
              <div className="flex flex-wrap items-center gap-1.5">
                {FILTERS.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setFilter(item.key)}
                    className={`cursor-pointer rounded-full px-3 py-1 text-xs transition-colors ${
                      filter === item.key
                        ? 'bg-[#c8a96e] font-medium text-[#0b0e14]'
                        : 'text-[#a5abb8] hover:bg-[#c8a96e]/12 hover:text-[#f0ebe1]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-4 text-xs text-[#c8c0b3]">
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={previewReversed}
                    onChange={(e) => setPreviewReversed(e.target.checked)}
                    className="accent-[#c8a96e]"
                  />
                  <RotateCw className="h-3.5 w-3.5 text-[#c8a96e]" />
                  <span>逆位预览</span>
                </label>

                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={showArtworkOverlay}
                    onChange={(e) => onToggleArtworkOverlay(e.target.checked)}
                    className="accent-[#c8a96e]"
                  />
                  <ImageIcon className="h-3.5 w-3.5 text-[#c8a96e]" />
                  <span>换图后叠加牌名</span>
                </label>
              </div>
            </div>

            {/* Card Grid */}
            <div className="thin-scroll flex-1 overflow-y-auto p-5 sm:p-6">
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                {/* Always show Card Back first on 'all' filter */}
                {filter === 'all' && (
                  <div className="flex flex-col gap-1.5">
                    <TarotCardBack interactiveSheen />
                    <div className="px-0.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[#e5cc9b]">统一牌背</span>
                        <span className={hasCustomBack ? 'text-emerald-400' : 'text-[#7f8696]'}>
                          {hasCustomBack ? '已换图' : '占位'}
                        </span>
                      </div>
                      <div className="truncate text-[11px] text-[#848b99]">card-back.webp</div>
                    </div>
                  </div>
                )}

                {filteredCards.map((card) => {
                  const hasArt = Boolean(resolveCardArtworkUrl(card));
                  return (
                    <div key={card.id} className="flex flex-col gap-1.5">
                      <TarotCardFront
                        card={card}
                        isReversed={previewReversed}
                        showArtworkOverlay={showArtworkOverlay}
                        size="sm"
                        lazy
                      />
                      <div className="px-0.5">
                        <div className="flex items-center justify-between gap-1 text-xs">
                          <span className="truncate font-medium text-[#f0ebe1]">
                            <span className="mr-1" style={{ color: SUIT_META[card.suit].accent }}>
                              {SUIT_META[card.suit].symbol}
                            </span>
                            {card.nameZh}
                          </span>
                          <span className={`shrink-0 ${hasArt ? 'text-emerald-400' : 'text-[#7f8696]'}`}>
                            {hasArt ? '已换图' : '占位'}
                          </span>
                        </div>
                        <div className="truncate text-[11px] text-[#848b99]" title={card.imageFile}>
                          {card.imageFile}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
