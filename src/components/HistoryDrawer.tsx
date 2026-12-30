import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, Clock, Trash2, X } from 'lucide-react';
import { SPREAD_MAP } from '../data/spreads';
import { TAROT_CARD_MAP } from '../data/tarotDeck';
import type { ReadingRecord } from '../types/tarot';

interface HistoryDrawerProps {
  open: boolean;
  records: ReadingRecord[];
  onClose: () => void;
  onRestoreRecord: (record: ReadingRecord) => void;
  onDeleteRecord: (id: string) => void;
  onClearAll: () => void;
}

function formatTime(ts: number): string {
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${mm}-${dd} ${hh}:${min}`;
}

export const HistoryDrawer: React.FC<HistoryDrawerProps> = ({
  open,
  records,
  onClose,
  onRestoreRecord,
  onDeleteRecord,
  onClearAll,
}) => {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="history-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          className="app-viewport z-50 flex justify-end bg-[#05070c]/65 backdrop-blur-sm"
        >
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-panel flex h-full w-full max-w-md flex-col border-l border-[#c8a96e]/20 shadow-[-20px_0_60px_rgba(0,0,0,0.65)]"
          >
            {/* Header with explicit iOS status-bar safe area and clear Back + Close controls */}
            <div className="flex items-center justify-between gap-2 border-b border-[#c8a96e]/16 px-4 pt-[max(1.25rem,calc(env(safe-area-inset-top)+0.6rem))] pb-3.5 sm:px-5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="返回主界面"
                  className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-full border border-[#c8a96e]/24 bg-[#141a28]/80 pr-3 pl-2 text-xs text-[#e5ded0] transition-colors hover:border-[#c8a96e]/55 hover:text-[#f0ebe1]"
                >
                  <ChevronLeft className="h-4 w-4 text-[#c8a96e]" />
                  <span>返回</span>
                </button>
                <div>
                  <h2 className="font-serif-display text-lg font-semibold leading-tight text-[#f3eee4]">
                    本地占卜记录
                  </h2>
                  <p className="mt-0.5 text-[11px] text-[#9aa0ad] tabular-nums">
                    共保存 {records.length} 条记录
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                {records.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearAll}
                    className="cursor-pointer rounded-full px-2.5 py-1.5 text-xs text-[#9aa0ad] transition-colors hover:bg-rose-500/12 hover:text-rose-300"
                  >
                    清空
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="关闭历史记录"
                  className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[#b9b2a4] transition-colors hover:bg-[#c8a96e]/15 hover:text-[#f0ebe1]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="thin-scroll flex-1 space-y-3 overflow-y-auto px-5 py-4">
              {records.length === 0 ? (
                <div className="flex h-64 flex-col items-center justify-center text-center">
                  <Clock className="mb-3 h-7 w-7 text-[#c8a96e]/40" />
                  <p className="text-sm text-[#9aa0ad]">尚无历史记录</p>
                  <p className="mt-1 text-xs text-[#6f7685]">完成一次抽牌与翻牌后会自动留存于此</p>
                </div>
              ) : (
                records.map((rec) => {
                  const spread = SPREAD_MAP[rec.spreadId];
                  const cardsPreview = [...rec.drawnCards]
                    .sort((a, b) => a.slotIndex - b.slotIndex)
                    .map((d) => {
                      const c = TAROT_CARD_MAP[d.cardId];
                      return c ? `${c.nameZh}${d.isReversed ? '(逆)' : ''}` : '';
                    })
                    .filter(Boolean);

                  return (
                    <div
                      key={rec.id}
                      className="group relative rounded-xl border border-[#c8a96e]/16 bg-[#111622]/75 p-3.5 transition-colors hover:border-[#c8a96e]/40 hover:bg-[#161c2b]"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onRestoreRecord(rec);
                          onClose();
                        }}
                        className="w-full cursor-pointer pr-7 text-left"
                      >
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-medium text-[#e5cc9b]">
                            {spread?.name ?? rec.spreadId}
                          </span>
                          <span className="text-[#c8a96e]/35">·</span>
                          <span className="tabular-nums text-[#848b99]">
                            {formatTime(rec.timestamp)}
                          </span>
                        </div>
                        <p className="mt-1 line-clamp-1 text-sm text-[#f0ebe1]">
                          {rec.question.trim() || '静心默念占卜'}
                        </p>
                        <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#9aa0ad]">
                          {cardsPreview.join(' · ')}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteRecord(rec.id)}
                        aria-label="删除此条记录"
                        className="absolute top-3 right-3 inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[#7f8696] opacity-70 transition-colors hover:bg-rose-500/14 hover:text-rose-300 group-hover:opacity-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            {/* Centered bottom return bar for effortless one-hand iPhone navigation */}
            <div className="flex items-center justify-center border-t border-[#c8a96e]/14 px-5 pt-3 pb-[max(1.25rem,calc(env(safe-area-inset-bottom)+0.5rem))]">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-10 w-full max-w-xs cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[#c8a96e]/30 bg-[#141a28] px-5 text-xs font-medium text-[#e5ded0] transition-colors hover:border-[#c8a96e]/55 hover:text-[#f0ebe1]"
              >
                <ChevronLeft className="h-3.5 w-3.5 text-[#c8a96e]" />
                <span>返回占卜台</span>
              </button>
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
