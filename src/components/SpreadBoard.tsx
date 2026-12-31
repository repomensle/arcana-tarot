import React from 'react';
import { motion } from 'framer-motion';
import { TAROT_CARD_MAP } from '../data/tarotDeck';
import { TarotCard3D } from './TarotCardFace';
import type { DrawnCard, SpreadConfig } from '../types/tarot';

interface SpreadBoardProps {
  spread: SpreadConfig;
  drawnCards: DrawnCard[];
  nextSlotIndex: number;
  compact: boolean;
  pullIntensity: number;
  showArtworkOverlay: boolean;
  onCardClick: (drawn: DrawnCard) => void;
}

export const SpreadBoard: React.FC<SpreadBoardProps> = ({
  spread,
  drawnCards,
  nextSlotIndex,
  compact,
  pullIntensity,
  showArtworkOverlay,
  onCardClick,
}) => {
  const drawnBySlot = new Map<number, DrawnCard>(drawnCards.map((d) => [d.slotIndex, d]));

  // Choose card sizing & stage constraints cleanly for each spread & mode
  const isCeltic = spread.id === 'celtic';
  const isFive = spread.id === 'five';
  const isThree = spread.id === 'three';

  const cardSizeTier: 'xs' | 'sm' | 'md' | 'lg' = isCeltic
    ? 'xs'
    : isFive
      ? compact
        ? 'xs'
        : 'sm'
      : isThree
        ? compact
          ? 'sm'
          : 'md'
        : compact
          ? 'md'
          : 'lg';

  // Container-query card width guarantees zero vertical/horizontal overlap across desktop & mobile (2:3 ratio)
  const cardWidthStyle = isCeltic
    ? 'clamp(42px, min(12.5cqw, 11.2cqh), 110px)'
    : isFive
      ? 'clamp(58px, min(21.5cqw, 14.2cqh), 152px)'
      : isThree
        ? 'clamp(90px, min(26.5cqw, 45cqh), 248px)'
        : compact
          ? 'clamp(112px, min(46cqw, 46cqh), 220px)'
          : 'clamp(148px, min(56cqw, 48cqh), 296px)';

  return (
    <div className="relative flex h-full w-full items-center justify-center px-3 py-2 sm:px-6">
      <div
        className="spread-stage relative h-full w-full max-w-[1180px]"
        style={{
          maxHeight: compact ? '100%' : isCeltic ? 'min(760px, 100%)' : 'min(720px, 100%)',
        }}
      >
        {spread.slots.map((slot) => {
          const drawn = drawnBySlot.get(slot.index);
          const isNextTarget = !drawn && slot.index === nextSlotIndex;
          const card = drawn ? TAROT_CARD_MAP[drawn.cardId] : null;
          const baseRotate = slot.rotate ?? 0;

          return (
            <div
              key={slot.index}
              style={{
                left: `${slot.x}%`,
                top: `${slot.y}%`,
                width: cardWidthStyle,
                zIndex: drawn ? (slot.zIndex ?? 10) + (drawn.isRevealed ? 2 : 0) : slot.zIndex ?? 1,
                transform: `translate(-50%, -50%) rotate(${baseRotate}deg)`,
              }}
              className="absolute"
            >
              {drawn && card ? (
                <motion.div
                  initial={{ opacity: 0, y: 120, scale: 0.78 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{
                    type: 'spring',
                    stiffness: 230,
                    damping: 25,
                    mass: 0.85,
                  }}
                  whileHover={{ y: -5, scale: 1.03 }}
                  whileTap={{ scale: 0.98 }}
                  className="group relative w-full"
                >
                  <TarotCard3D
                    card={card}
                    isRevealed={drawn.isRevealed}
                    isReversed={drawn.isReversed}
                    showArtworkOverlay={showArtworkOverlay}
                    size={cardSizeTier}
                    interactiveTilt={drawn.isRevealed && !isCeltic}
                    onClick={() => onCardClick(drawn)}
                  />

                  {/* Slot caption anchored absolutely below card so empty/unrevealed/revealed cards stay perfectly aligned with zero jump on flip */}
                  {baseRotate === 0 && (
                    <div
                      className={`pointer-events-none absolute top-full left-1/2 flex w-[max(100%,112px)] -translate-x-1/2 flex-col items-center text-center ${
                        isFive || isCeltic ? 'mt-1' : 'mt-1.5 sm:mt-2'
                      }`}
                    >
                      <span
                        className={`whitespace-nowrap leading-none text-[#b9b2a4] ${
                          isCeltic ? 'text-[9px]' : isFive ? 'text-[10px] sm:text-[11px]' : 'text-[11px] sm:text-xs'
                        }`}
                      >
                        {isCeltic ? slot.shortLabel : slot.label}
                      </span>
                      {drawn.isRevealed && !isCeltic && (
                        <span
                          className={`mt-0.5 whitespace-nowrap font-serif-display font-medium leading-tight text-[#f0ebe1] ${
                            isFive ? 'text-[11px] sm:text-xs' : 'text-xs sm:text-sm'
                          }`}
                        >
                          {card.nameZh}
                          {drawn.isReversed ? ' · 逆' : ''}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Subtle hover tooltip for Celtic crossing card */}
                  {baseRotate !== 0 && (
                    <div
                      style={{ transform: `rotate(${-baseRotate}deg)` }}
                      className="pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-[#0b0e14]/88 px-2 py-0.5 text-[10px] text-[#e5cc9b] opacity-0 ring-1 ring-[#c8a96e]/35 transition-opacity duration-150 group-hover:opacity-100"
                    >
                      {slot.shortLabel}
                      {drawn.isRevealed ? ` · ${card.nameZh}` : ' · 点击翻牌'}
                    </div>
                  )}
                </motion.div>
              ) : (
                /* Empty Ceremonial Slot Outline */
                <div className="relative flex w-full flex-col items-center">
                  <motion.div
                    animate={
                      isNextTarget
                        ? {
                            scale: 1 + pullIntensity * 0.06,
                            borderColor:
                              pullIntensity > 0.2
                                ? 'rgba(229, 204, 155, 0.92)'
                                : 'rgba(200, 169, 110, 0.62)',
                            boxShadow:
                              pullIntensity > 0.2
                                ? '0 0 28px rgba(200, 169, 110, 0.34)'
                                : '0 0 18px rgba(200, 169, 110, 0.14)',
                          }
                        : {
                            scale: 1,
                            borderColor: 'rgba(200, 169, 110, 0.22)',
                            boxShadow: 'none',
                          }
                    }
                    transition={{ type: 'spring', stiffness: 280, damping: 24 }}
                    className={`tarot-card-radius flex aspect-[2/3] w-full flex-col items-center justify-center border border-dashed bg-[#101521]/45 p-1.5 text-center transition-colors ${
                      isNextTarget ? 'bg-[#171e2f]/70' : ''
                    }`}
                  >
                    <span
                      className={`font-serif-display tabular-nums ${
                        isCeltic ? 'text-xs' : 'text-sm sm:text-base'
                      } ${isNextTarget ? 'text-[#e5cc9b]' : 'text-[#c8a96e]/45'}`}
                    >
                      {slot.index + 1}
                    </span>
                    {!isCeltic && (
                      <span
                        className={`mt-1 leading-tight ${
                          isFive ? 'text-[10px]' : 'text-[11px] sm:text-xs'
                        } ${isNextTarget ? 'text-[#f0ebe1]' : 'text-[#7f8696]'}`}
                      >
                        {slot.shortLabel}
                      </span>
                    )}
                  </motion.div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
