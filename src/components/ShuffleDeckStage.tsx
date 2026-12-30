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

const VISIBLE_STACK = 12;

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
    const dx = Math.max(-165, Math.min(165, clientX - cx));
    const dy = Math.max(-110, Math.min(110, clientY - cy));
    const seed = swirlSeedRef.current;

    const next = Array.from({ length: VISIBLE_STACK }, (_, i) => {
      const t = (i + 1) / VISIBLE_STACK;
      const angle = i * 1.45 + seed * 0.9 + (dx + dy) * 0.015;
      const radius = 24 + t * 68;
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
    <div className="flex h-full w-full flex-col items-center justify-between px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6 sm:pt-4 sm:pb-7">
      {/* Subtle intention input + spread context */}
      <div className="flex w-full max-w-lg flex-col items-center gap-2 text-center">
        <div className="flex items-center gap-2 text-xs text-[#a3aab8]">
          <span className="text-[#e5cc9b]/90">{spread.name}</span>
          <span className="text-[#c8a96e]/45">·</span>
          <span className="tabular-nums">需抽取 {spread.cardCount} 张</span>
          <span className="text-[#c8a96e]/45">·</span>
          <span className="tabular-nums">牌堆 {deckCount} 张</span>
        </div>

        <div className="relative w-full">
          <input
            type="text"
            value={question}
            onChange={(e) => onQuestionChange(e.target.value)}
            placeholder="在此输入你想占卜的问题，或留空静心默念…"
            maxLength={120}
            className="w-full rounded-full border border-[#c8a96e]/22 bg-[#141a29]/72 px-5 py-2.5 text-center text-sm text-[#f0ebe1] placeholder-[#8991a2] outline-none backdrop-blur-md transition-colors duration-200 focus:border-[#c8a96e]/55 focus:bg-[#182032]/90"
          />
        </div>
      </div>

      {/* Tactile 3D Stacked Deck Area */}
      <div className="relative flex min-h-0 w-full flex-1 flex-col items-center justify-center py-2">
        <div
          ref={deckAreaRef}
          onPointerDown={handleDeckPointerDown}
          onPointerMove={handleDeckPointerMove}
          onPointerUp={handleDeckPointerUp}
          onPointerCancel={handleDeckPointerUp}
          className="relative flex h-full max-h-[480px] min-h-[290px] w-full max-w-[680px] touch-none cursor-grab items-center justify-center active:cursor-grabbing"
          title="按住牌堆在桌面划动即可手动搅牌"
        >
          {/* Subtle inlaid brass compass ring on reading table */}
          <svg
            viewBox="0 0 420 420"
            aria-hidden="true"
            className="pointer-events-none absolute h-[min(86%,390px)] w-[min(86%,390px)] text-[#c8a96e] opacity-[0.12] transition-transform duration-500"
            style={{
              transform: animMode === 'swirl' ? 'scale(1.06) rotate(12deg)' : 'scale(1)',
            }}
            fill="none"
          >
            <circle cx="210" cy="210" r="196" stroke="currentColor" strokeWidth="0.9" />
            <circle cx="210" cy="210" r="168" stroke="currentColor" strokeWidth="0.6" strokeDasharray="3 6" />
            <line x1="210" y1="6" x2="210" y2="24" stroke="currentColor" strokeWidth="1" />
            <line x1="210" y1="396" x2="210" y2="414" stroke="currentColor" strokeWidth="1" />
            <line x1="6" y1="210" x2="24" y2="210" stroke="currentColor" strokeWidth="1" />
            <line x1="396" y1="210" x2="414" y2="210" stroke="currentColor" strokeWidth="1" />
          </svg>

          {/* Soft ambient brass glow behind deck */}
          <div
            className="pointer-events-none absolute h-[74%] w-[52%] max-w-[340px] rounded-full blur-3xl transition-opacity duration-300"
            style={{
              opacity: animMode === 'swirl' ? 0.65 : 0.45,
              background:
                animMode === 'swirl'
                  ? 'radial-gradient(circle, rgba(200,169,110,0.26) 0%, transparent 72%)'
                  : 'radial-gradient(circle, rgba(200,169,110,0.14) 0%, transparent 72%)',
            }}
          />

          {/* Stacked physical cards (hero-scaled and optically centered inside the compass ring) */}
          <div className="relative w-[clamp(178px,min(46vw,30vh),252px)] translate-y-[6px]">
            {/* Single soft calibrated contact shadow beneath entire deck (never multiplied per layer) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-[6%] -bottom-3 h-7 rounded-full transition-opacity duration-300"
              style={{
                opacity: animMode === 'idle' ? 0.55 : 0.22,
                background: 'radial-gradient(ellipse at center, rgba(6, 9, 16, 0.55) 0%, rgba(6, 9, 16, 0.18) 54%, transparent 78%)',
                filter: 'blur(10px)',
              }}
            />

            {Array.from({ length: VISIBLE_STACK }).map((_, idx) => {
              const isTopHalf = idx >= VISIBLE_STACK / 2;
              const isEven = idx % 2 === 0;
              const baseY = -idx * 1.1;
              const baseX = (idx - VISIBLE_STACK / 2) * 0.14;
              const microRot = ((idx * 17) % 5 - 2) * 0.28;

              let targetX = baseX;
              let targetY = baseY;
              let targetRotate = microRot;
              let targetScale = 1;
              let zIndex = idx;

              if (animMode === 'riffle-split') {
                targetX = isEven ? -108 - (idx % 4) * 2.5 : 108 + (idx % 4) * 2.5;
                targetY = baseY - (isEven ? 7 : -5);
                targetRotate = isEven ? -8.5 : 8.5;
              } else if (animMode === 'riffle-merge') {
                targetX = isEven ? -12 : 12;
                targetY = baseY - (idx % 3) * 3;
                targetRotate = isEven ? -2 : 2;
              } else if (animMode === 'cut-split') {
                targetX = isTopHalf ? 94 : -68;
                targetY = isTopHalf ? baseY - 14 : baseY + 6;
                targetRotate = isTopHalf ? 5.5 : -3;
              } else if (animMode === 'cut-swap') {
                targetX = isTopHalf ? -4 : 4;
                targetY = isTopHalf ? baseY + 9 : baseY - 11;
                targetRotate = 0;
                zIndex = isTopHalf ? idx - VISIBLE_STACK / 2 : idx + VISIBLE_STACK / 2;
              } else if (animMode === 'swirl') {
                const s = swirlOffsets[idx];
                targetX = s.x;
                targetY = s.y;
                targetRotate = s.rotate;
                targetScale = 0.98 + (idx / VISIBLE_STACK) * 0.04;
              }

              const isSeparated = animMode !== 'idle';
              const isTopCard = idx === VISIBLE_STACK - 1;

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
                  <TarotCardBack
                    interactiveSheen={isTopCard && animMode === 'idle'}
                    shadowMode={isSeparated ? 'subtle' : 'none'}
                    className={!isTopCard && !isSeparated ? 'border-[#c8a96e]/22 brightness-[0.88]' : ''}
                  />
                </motion.div>
              );
            })}
          </div>
        </div>

        <p className="mt-2 text-center text-xs text-[#a1a8b7]">
          {animMode === 'swirl'
            ? '松手即可收拢牌堆并完成洗牌'
            : shuffleCount > 0
              ? `已洗牌 ${shuffleCount} 次 · 可按住牌堆自由搅牌，或直接展开牌扇`
              : '按住牌堆在桌面划动即可手动搅牌，也可使用下方快捷洗切'}
        </p>
      </div>

      {/* Action bar: cohesive height & centered alignment across mobile and desktop */}
      <div className="flex w-full max-w-md flex-col items-center justify-center gap-2.5 sm:max-w-none sm:flex-row sm:gap-3.5">
        <div className="glass-bar inline-flex h-11 items-center rounded-full p-1">
          <button
            type="button"
            onClick={triggerRiffleShuffle}
            className="inline-flex h-full cursor-pointer items-center gap-1.5 rounded-full px-4 text-sm text-[#e5ded0] transition-colors duration-150 hover:bg-[#c8a96e]/14 active:scale-[0.97]"
          >
            <Shuffle className="h-4 w-4 text-[#c8a96e]" />
            <span>交错洗牌</span>
          </button>
          <span className="h-4 w-px bg-[#c8a96e]/20" aria-hidden="true" />
          <button
            type="button"
            onClick={triggerCutDeck}
            className="inline-flex h-full cursor-pointer items-center gap-1.5 rounded-full px-4 text-sm text-[#e5ded0] transition-colors duration-150 hover:bg-[#c8a96e]/14 active:scale-[0.97]"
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
          className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-full bg-[#c8a96e] px-7 text-sm font-semibold text-[#0b0e14] shadow-[0_8px_24px_rgba(200,169,110,0.28)] transition-transform duration-150 hover:bg-[#d8bc85] active:scale-[0.97]"
        >
          <Sparkles className="h-4 w-4" />
          <span>展开牌扇抽牌</span>
        </button>
      </div>
    </div>
  );
};
