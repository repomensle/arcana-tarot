import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Copy, Eye, X } from 'lucide-react';
import { SUIT_META, TAROT_CARD_MAP } from '../data/tarotDeck';
import { buildAIPrompt } from '../data/spreads';
import type { DrawnCard, SpreadConfig } from '../types/tarot';

interface ReadingSummaryDrawerProps {
  open: boolean;
  question: string;
  spread: SpreadConfig;
  drawnCards: DrawnCard[];
  onClose: () => void;
  onInspectCard: (slotIndex: number) => void;
}

export const ReadingSummaryDrawer: React.FC<ReadingSummaryDrawerProps> = ({
  open,
  question,
  spread,
  drawnCards,
  onClose,
  onInspectCard,
}) => {
  const [copied, setCopied] = useState(false);
  const [showPromptPreview, setShowPromptPreview] = useState(false);

  const sorted = [...drawnCards].sort((a, b) => a.slotIndex - b.slotIndex);
  const promptText = buildAIPrompt(question, spread, sorted, TAROT_CARD_MAP);

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(promptText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback textarea copy
      const ta = document.createElement('textarea');
      ta.value = promptText;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="summary-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex justify-end bg-[#05070c]/65 backdrop-blur-sm"
        >
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-panel flex h-full w-full max-w-md flex-col border-l border-[#c8a96e]/20 shadow-[-20px_0_60px_rgba(0,0,0,0.65)]"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#c8a96e]/16 px-5 py-4">
              <div>
                <h2 className="font-serif-display text-xl font-semibold text-[#f3eee4]">本局牌阵总览</h2>
                <p className="mt-0.5 text-xs text-[#9aa0ad]">
                  {spread.name} · 共 {sorted.length} 张牌
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="关闭牌阵总览"
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[#9aa0ad] transition-colors hover:bg-[#c8a96e]/15 hover:text-[#f0ebe1]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Scrollable content */}
            <div className="thin-scroll flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {question.trim() && (
                <div className="rounded-xl border border-[#c8a96e]/18 bg-[#121723]/80 px-4 py-3">
                  <div className="text-xs text-[#c8a96e]">所问议题</div>
                  <p className="mt-1 text-sm text-[#f0ebe1]">{question.trim()}</p>
                </div>
              )}

              <div className="space-y-2.5">
                {sorted.map((drawn) => {
                  const slot = spread.slots[drawn.slotIndex];
                  const card = TAROT_CARD_MAP[drawn.cardId];
                  if (!slot || !card) return null;
                  const suitMeta = SUIT_META[card.suit];
                  const keywords = drawn.isReversed ? card.keywordsReversed : card.keywordsUpright;
                  const meaning = drawn.isReversed ? card.meaningReversed : card.meaningUpright;

                  return (
                    <button
                      key={drawn.slotIndex}
                      type="button"
                      onClick={() => {
                        if (drawn.isRevealed) {
                          onClose();
                          onInspectCard(drawn.slotIndex);
                        }
                      }}
                      className="w-full cursor-pointer rounded-xl border border-[#c8a96e]/16 bg-[#111622]/75 p-3.5 text-left transition-colors hover:border-[#c8a96e]/42 hover:bg-[#171d2c]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-[#c8a96e]">{slot.label}</span>
                        {drawn.isRevealed ? (
                          <span
                            className={`rounded px-1.5 py-0.5 text-[11px] ${
                              drawn.isReversed
                                ? 'bg-[#c8a96e]/15 text-[#e5cc9b]'
                                : 'bg-emerald-500/12 text-emerald-300'
                            }`}
                          >
                            {drawn.isReversed ? '逆位' : '正位'}
                          </span>
                        ) : (
                          <span className="text-[11px] text-[#7f8696]">尚未翻开</span>
                        )}
                      </div>

                      {drawn.isRevealed ? (
                        <>
                          <div className="mt-1.5 flex items-baseline gap-2">
                            <span style={{ color: suitMeta.accent }} className="text-sm">
                              {suitMeta.symbol}
                            </span>
                            <span className="font-serif-display text-base font-semibold text-[#f3eee4]">
                              {card.nameZh}
                            </span>
                            <span className="font-serif-display text-xs text-[#9aa0ad]">{card.nameEn}</span>
                          </div>
                          <div className="mt-1.5 text-xs text-[#c8c0b3]">{keywords.join(' · ')}</div>
                          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#9aa0ad]">
                            {meaning}
                          </p>
                        </>
                      ) : (
                        <p className="mt-1.5 text-xs text-[#7f8696]">返回桌面点击此牌即可翻开查看</p>
                      )}
                    </button>
                  );
                })}
              </div>

              {showPromptPreview && (
                <div className="rounded-xl border border-[#c8a96e]/20 bg-[#0a0d14] p-3.5">
                  <div className="mb-2 text-xs text-[#c8a96e]">AI 解牌提示词预览</div>
                  <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-[#b7becb]">
                    {promptText}
                  </pre>
                </div>
              )}
            </div>

            {/* Footer actions */}
            <div className="flex flex-col gap-2 border-t border-[#c8a96e]/16 p-4">
              <button
                type="button"
                onClick={handleCopyPrompt}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#c8a96e] px-5 py-2.5 text-sm font-semibold text-[#0b0e14] transition-transform hover:bg-[#d8bc85] active:scale-[0.98]"
              >
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                <span>{copied ? '已复制，可直接粘贴给 AI 解读' : '一键复制 AI 解牌提示词'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowPromptPreview((v) => !v)}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-full py-1.5 text-xs text-[#9aa0ad] transition-colors hover:text-[#f0ebe1]"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>{showPromptPreview ? '收起提示词预览' : '预览生成的提示词内容'}</span>
              </button>
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
