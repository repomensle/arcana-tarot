import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Shuffle, Scissors, Sparkles } from 'lucide-react';
import { TarotCardBack } from './TarotCardFace';
import { soundEngine } from '../utils/soundEngine';
import type { SpreadConfig } from '../types/tarot';

interface ShuffleDeckStageProps {
  spread: SpreadConfig;
  deckCount: number;
  question: string;
  onQuestionChange: (val: string) => void;
  onShuffleDeck: () => void;
  onCutDeck: () => void;
  onProceedToFan: () => void;
}

type DeckAnimMode = 'idle' | 'riffle-split' | 'riffle-merge' | 'cut-split' | 'cut-swap' | 'swirl';

const VISIBLE_STACK = 16;

interface SwirlOffset {
  x: number;
  y: number;
  rotate: number;
}

export const ShuffleDeckStage: React.FC<ShuffleDeckStageProps> = ({
  spread,
  deckCount,
  question,
  onQuestionChange,
  onShuffleDeck,
  onCutDeck,
  onProceedToFan,
}) => {
  const [animMode, setAnimMode] = useState<DeckAnimMode>('idle');
  const [shuffleCount, setShuffleCount] = useState(0);
  const [swirlOffsets, setSwirlOffsets] = useState<SwirlOffset[]>(() =>
    Array.from({ length: VISIBLE_STACK }, () => ({ x: 0, y: 0, rotate: 0 })),
  );

  const deckAreaRef = useRef<HTMLDivElement>(null);
  const isSwirlingRef = useRef(false);
  const swirlSeedRef = useRef(0);
  const timersRef = useRef<number[]>([]);

  const clearTimers = () => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  };

  useEffect(() => {
    return () => clearTimers();
  }, []);

  const triggerRiffleShuffle = () => {
    clearTimers();
    setAnimMode('riffle-split');
    soundEngine.playCut();

    // Staggered cardstock ticks during interleave
    const t1 = window.setTimeout(() => {
      setAnimMode('riffle-merge');
      for (let i = 0; i < 6; i++) {
        const tick = window.setTimeout(() => soundEngine.playBrush(0.75), i * 44);
        timersRef.current.push(tick);
      }
    }, 280);

    const t2 = window.setTimeout(() => {
      onShuffleDeck();
      setShuffleCount((c) => c + 1);
      setAnimMode('idle');
      soundEngine.playCut();
    }, 660);

    timersRef.current.push(t1, t2);
  };

  const triggerCutDeck = () => {
    clearTimers();
    setAnimMode('cut-split');
    soundEngine.playBrush(0.8);

    const t1 = window.setTimeout(() => {
      setAnimMode('cut-swap');
      soundEngine.playCut();
    }, 260);

    const t2 = window.setTimeout(() => {
      onCutDeck();
      setShuffleCount((c) => c + 1);
      setAnimMode('idle');
    }, 560);

    timersRef.current.push(t1, t2);
  };

  // Interactive direct-manipulation swirl shuffle right on the deck
  const handleDeckPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    clearTimers();
    e.currentTarget.setPointerCapture(e.pointerId);
    isSwirlingRef.current = true;
    swirlSeedRef.current += 1;
    setAnimMode('swirl');
    soundEngine.playBrush(0.6);
    updateSwirlFromPointer(e.clientX, e.clientY);
  };

  const updateSwirlFromPointer = (clientX: number, clientY: number) => {
    const rect = deckAreaRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = Math.max(-135, Math.min(135, clientX - cx));
    const dy = Math.max(-90, Math.min(90, clientY - cy));
    const seed = swirlSeedRef.current;

    const next = Array.from({ length: VISIBLE_STACK }, (_, i) => {
      const t = (i + 1) / VISIBLE_STACK;
      const angle = i * 1.45 + seed * 0.9 + (dx + dy) * 0.015;
      const radius = 18 + t * 56;
      return {
        x: dx * (0.28 + t * 0.42) + Math.cos(angle) * radius,
        y: dy * (0.22 + t * 0.35) + Math.sin(angle) * (radius * 0.58),
        rotate: Math.sin(angle) * (14 + t * 22) + dx * 0.08,
      };
    });
    setSwirlOffsets(next);
  };

  const handleDeckPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isSwirlingRef.current) return;
    updateSwirlFromPointer(e.clientX, e.clientY);
    soundEngine.playBrush(0.5);
  };

  const handleDeckPointerUp = () => {
    if (!isSwirlingRef.current) return;
    isSwirlingRef.current = false;
    onShuffleDeck();
    setShuffleCount((c) => c + 1);
    setAnimMode('idle');
    soundEngine.playCut();
  };

  return (
    <div className="flex h-full w-full flex-col items-center justify-between px-4 pt-3 pb-6 sm:px-6 sm:pt-4 sm:pb-8">
      {/* Subtle intention input + spread context */}
      <div className="flex w-full max-w-lg flex-col items-center gap-2.5 text-center">
        <div className="flex items-center gap-2 text-xs text-[#9aa0ad]">
          <span>{spread.name}</span>
          <span className="text-[#c8a96e]/50">·</span>
          <span className="tabular-nums">需抽取 {spread.cardCount} 张</span>
          <span className="text-[#c8a96e]/50">·</span>
          <span className="tabular-nums">牌堆 {deckCount} 张</span>
        </div>

        <div className="relative w-full">
          <input
            type="text"
            value={question}
            onChange={(e) => onQuestionChange(e.target.value)}
            placeholder="在此输入你想占卜的问题，或留空静心默念…"
            maxLength={120}
            className="w-full rounded-full border border-[#c8a96e]/22 bg-[#111622]/75 px-5 py-2.5 text-center text-sm text-[#f0ebe1] placeholder-[#7f8696] outline-none backdrop-blur-md transition-colors duration-200 focus:border-[#c8a96e]/55 focus:bg-[#141a28]/90"
          />
        </div>
      </div>

      {/* Tactile 3D Stacked Deck Area */}
      <div className="relative flex flex-1 flex-col items-center justify-center py-4">
        <div
          ref={deckAreaRef}
          onPointerDown={handleDeckPointerDown}
          onPointerMove={handleDeckPointerMove}
          onPointerUp={handleDeckPointerUp}
          onPointerCancel={handleDeckPointerUp}
          className="relative flex h-[280px] w-[300px] touch-none cursor-grab items-center justify-center active:cursor-grabbing sm:h-[330px] sm:w-[420px]"
          title="按住牌堆在桌面划动即可手动搅牌"
        >
          {/* Ambient brass halo beneath deck */}
          <div
            className="pointer-events-none absolute h-48 w-48 rounded-full opacity-45 blur-3xl transition-opacity duration-300"
            style={{
              background:
                animMode === 'swirl'
                  ? 'radial-gradient(circle, rgba(200,169,110,0.28) 0%, transparent 72%)'
                  : 'radial-gradient(circle, rgba(200,169,110,0.14) 0%, transparent 72%)',
            }}
          />

          {/* Stacked physical cards */}
          <div className="relative w-[132px] sm:w-[154px]">
            {Array.from({ length: VISIBLE_STACK }).map((_, idx) => {
              const isTopHalf = idx >= VISIBLE_STACK / 2;
              const isEven = idx % 2 === 0;
              const baseY = -idx * 1.15;
              const baseX = (idx - VISIBLE_STACK / 2) * 0.18;
              const microRot = ((idx * 17) % 5 - 2) * 0.35;

              let targetX = baseX;
              let targetY = baseY;
              let targetRotate = microRot;
              let targetScale = 1;
              let zIndex = idx;

              if (animMode === 'riffle-split') {
                targetX = isEven ? -82 - (idx % 4) * 2 : 82 + (idx % 4) * 2;
                targetY = baseY - (isEven ? 6 : -4);
                targetRotate = isEven ? -9 : 9;
              } else if (animMode === 'riffle-merge') {
                targetX = isEven ? -10 : 10;
                targetY = baseY - (idx % 3) * 3;
                targetRotate = isEven ? -2.2 : 2.2;
              } else if (animMode === 'cut-split') {
                targetX = isTopHalf ? 76 : -56;
                targetY = isTopHalf ? baseY - 12 : baseY + 6;
                targetRotate = isTopHalf ? 6 : -3;
              } else if (animMode === 'cut-swap') {
                targetX = isTopHalf ? -4 : 4;
                targetY = isTopHalf ? baseY + 8 : baseY - 10;
                targetRotate = 0;
                zIndex = isTopHalf ? idx - VISIBLE_STACK / 2 : idx + VISIBLE_STACK / 2;
              } else if (animMode === 'swirl') {
                const s = swirlOffsets[idx];
                targetX = s.x;
                targetY = s.y;
                targetRotate = s.rotate;
                targetScale = 0.98 + (idx / VISIBLE_STACK) * 0.04;
              }

              return (
                <motion.div
                  key={idx}
                  className={idx === 0 ? 'relative w-full' : 'pointer-events-none absolute inset-0 w-full'}
                  style={{ zIndex }}
                  animate={{
                    x: targetX,
                    y: targetY,
                    rotate: targetRotate,
                    scale: targetScale,
                  }}
                  transition={
                    animMode === 'swirl'
                      ? { type: 'spring', stiffness: 210, damping: 24, mass: 0.7 + idx * 0.02 }
                      : {
                          type: 'spring',
                          stiffness: 260,
                          damping: 26,
                          delay: animMode === 'riffle-merge' ? idx * 0.015 : 0,
                        }
                  }
                >
                  <TarotCardBack interactiveSheen={idx === VISIBLE_STACK - 1 && animMode === 'idle'} />
                </motion.div>
              );
            })}
          </div>
        </div>

        <p className="mt-2 text-center text-xs text-[#8d94a3]">
          {animMode === 'swirl'
            ? '松手即可收拢牌堆并完成洗牌'
            : shuffleCount > 0
              ? `已洗牌 ${shuffleCount} 次 · 可按住牌堆自由搅牌，或直接展开牌扇`
              : '按住牌堆在桌面划动即可手动搅牌，也可使用下方快捷洗切'}
        </p>
      </div>

      {/* Action bar: secondary shuffle/cut controls + single primary CTA */}
      <div className="flex flex-col items-center gap-3 sm:flex-row sm:gap-4">
        <div className="glass-bar inline-flex items-center rounded-full p-1">
          <button
            type="button"
            onClick={triggerRiffleShuffle}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-2 text-sm text-[#e5ded0] transition-colors duration-150 hover:bg-[#c8a96e]/14 active:scale-[0.97]"
          >
            <Shuffle className="h-4 w-4 text-[#c8a96e]" />
            <span>交错洗牌</span>
          </button>
          <span className="h-4 w-px bg-[#c8a96e]/20" aria-hidden="true" />
          <button
            type="button"
            onClick={triggerCutDeck}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-2 text-sm text-[#e5ded0] transition-colors duration-150 hover:bg-[#c8a96e]/14 active:scale-[0.97]"
          >
            <Scissors className="h-4 w-4 text-[#c8a96e]" />
            <span>切牌</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            soundEngine.playDraw();
            onProceedToFan();
          }}
          className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#c8a96e] px-7 py-2.5 text-sm font-semibold text-[#0b0e14] shadow-[0_8px_24px_rgba(200,169,110,0.28)] transition-transform duration-150 hover:bg-[#d8bc85] active:scale-[0.97]"
        >
          <Sparkles className="h-4 w-4" />
          <span>展开牌扇抽牌</span>
        </button>
      </div>
    </div>
  );
};
