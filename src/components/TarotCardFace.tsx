import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { AVAILABLE_ARTWORKS } from 'virtual:tarot-artworks';
import { SUIT_META } from '../data/tarotDeck';
import { isImageReady, markImageReady, preloadImage } from '../utils/imagePreloader';
import type { TarotCard } from '../types/tarot';

export function resolveCardArtworkUrl(card: TarotCard): string | null {
  const stem = card.imageFile.replace(/\.(webp|png|jpe?g|avif)$/i, '').toLowerCase();
  return AVAILABLE_ARTWORKS[stem] ?? AVAILABLE_ARTWORKS[card.code.toLowerCase()] ?? null;
}

export function resolveCardBackArtworkUrl(): string | null {
  return AVAILABLE_ARTWORKS['card-back'] ?? null;
}

export function getLoadedArtworkCount(deck: TarotCard[]): number {
  return deck.reduce((acc, card) => acc + (resolveCardArtworkUrl(card) ? 1 : 0), 0);
}

type CardShadowMode = 'none' | 'subtle' | 'default' | 'elevated';

const CARD_SHADOW_CLASS: Record<CardShadowMode, string> = {
  none: 'shadow-none',
  subtle: 'shadow-[0_4px_12px_-4px_rgba(4,7,14,0.28)]',
  default: 'shadow-[0_10px_24px_-10px_rgba(4,7,14,0.44),0_2px_6px_-1px_rgba(4,7,14,0.22)]',
  elevated: 'shadow-[0_18px_36px_-14px_rgba(4,7,14,0.5),0_0_24px_rgba(200,169,110,0.16)]',
};

interface CardBackProps {
  className?: string;
  interactiveSheen?: boolean;
  compact?: boolean;
  shadowMode?: CardShadowMode;
}

export const TarotCardBack: React.FC<CardBackProps> = ({
  className = '',
  interactiveSheen = false,
  compact = false,
  shadowMode = 'default',
}) => {
  const backUrl = resolveCardBackArtworkUrl();
  const [sheen, setSheen] = useState({ x: 50, y: 35, active: false });

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactiveSheen) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setSheen({ x, y, active: true });
  };

  return (
    <div
      onPointerMove={handlePointerMove}
      onPointerLeave={() => interactiveSheen && setSheen((s) => ({ ...s, active: false }))}
      onContextMenu={(e) => e.preventDefault()}
      className={`no-callout tarot-card-radius relative aspect-[2/3] w-full overflow-hidden border bg-[#141a28] ${
        backUrl ? 'border-[#d6be90]/32' : 'border-[#c8a96e]/40 ring-1 ring-inset ring-white/[0.06]'
      } ${CARD_SHADOW_CLASS[shadowMode]} select-none ${className}`}
    >
      {backUrl ? (
        <img
          src={backUrl}
          alt="塔罗牌背"
          draggable={false}
          className="pointer-events-none h-full w-full object-cover select-none"
        />
      ) : (
        <div className="relative flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_50%_38%,#1d2538_0%,#111622_65%,#0b0e16_100%)] p-[7%]">
          {/* Outer brass hairline frame */}
          <div className="relative flex h-full w-full items-center justify-center rounded-[6px] border border-[#c8a96e]/35">
            {/* Inner subtle geometric SVG */}
            <svg
              viewBox="0 0 140 240"
              className="h-[88%] w-[88%] text-[#c8a96e]"
              fill="none"
              aria-hidden="true"
            >
              <rect
                x="6"
                y="6"
                width="128"
                height="228"
                rx="4"
                stroke="currentColor"
                strokeOpacity="0.28"
                strokeWidth="0.9"
              />
              {/* Corner accents */}
              <path d="M14 22 L14 14 L22 14" stroke="currentColor" strokeOpacity="0.55" strokeWidth="1" />
              <path d="M126 22 L126 14 L118 14" stroke="currentColor" strokeOpacity="0.55" strokeWidth="1" />
              <path d="M14 218 L14 226 L22 226" stroke="currentColor" strokeOpacity="0.55" strokeWidth="1" />
              <path d="M126 218 L126 226 L118 226" stroke="currentColor" strokeOpacity="0.55" strokeWidth="1" />

              {/* Vertical axis */}
              <line x1="70" y1="26" x2="70" y2="214" stroke="currentColor" strokeOpacity="0.22" strokeWidth="0.8" />
              <line x1="28" y1="120" x2="112" y2="120" stroke="currentColor" strokeOpacity="0.22" strokeWidth="0.8" />

              {/* Concentric celestial rings */}
              <circle cx="70" cy="120" r="38" stroke="currentColor" strokeOpacity="0.34" strokeWidth="0.9" />
              <circle cx="70" cy="120" r="24" stroke="currentColor" strokeOpacity="0.24" strokeWidth="0.8" strokeDasharray="2 3" />

              {/* Diamond compass */}
              <polygon
                points="70,56 102,120 70,184 38,120"
                stroke="currentColor"
                strokeOpacity="0.45"
                strokeWidth="0.95"
              />
              {!compact && (
                <>
                  {/* Top & bottom crescent moons */}
                  <path
                    d="M64 40 A8 8 0 1 0 76 40 A6.2 6.2 0 1 1 64 40 Z"
                    fill="currentColor"
                    fillOpacity="0.55"
                  />
                  <path
                    d="M64 200 A8 8 0 1 1 76 200 A6.2 6.2 0 1 0 64 200 Z"
                    fill="currentColor"
                    fillOpacity="0.55"
                  />
                </>
              )}
              {/* Center star */}
              <path
                d="M70 107 L73 117 L83 120 L73 123 L70 133 L67 123 L57 120 L67 117 Z"
                fill="currentColor"
                fillOpacity="0.78"
              />
            </svg>
          </div>
        </div>
      )}

      {/* Subtle brass sheen */}
      <div
        className="pointer-events-none absolute inset-0 transition-opacity duration-200"
        style={{
          opacity: sheen.active ? 1 : 0.28,
          background: `radial-gradient(circle at ${sheen.x}% ${sheen.y}%, rgba(229, 204, 155, 0.22) 0%, rgba(229, 204, 155, 0.04) 40%, transparent 72%)`,
        }}
      />
    </div>
  );
};

interface CardFrontProps {
  card: TarotCard;
  isReversed?: boolean;
  showArtworkOverlay?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  shadowMode?: CardShadowMode;
  lazy?: boolean;
  className?: string;
}

export const TarotCardFront: React.FC<CardFrontProps> = ({
  card,
  isReversed = false,
  showArtworkOverlay = true,
  size = 'md',
  shadowMode = 'default',
  lazy = false,
  className = '',
}) => {
  const artworkUrl = resolveCardArtworkUrl(card);
  const suitMeta = SUIT_META[card.suit];
  const keywords = isReversed ? card.keywordsReversed : card.keywordsUpright;
  const [imgLoaded, setImgLoaded] = useState<boolean>(() => isImageReady(artworkUrl));

  useEffect(() => {
    setImgLoaded(isImageReady(artworkUrl));
  }, [artworkUrl]);

  const isTiny = size === 'xs';
  const isSmall = size === 'sm';
  const isLarge = size === 'lg';

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className={`no-callout tarot-card-radius relative aspect-[2/3] w-full overflow-hidden border bg-[#151a26] ${
        artworkUrl ? 'border-[#d6be90]/34' : 'border-[#c8a96e]/48 ring-1 ring-inset ring-white/[0.06]'
      } ${CARD_SHADOW_CLASS[shadowMode]} select-none ${className}`}
    >
      {/* Artwork / Placeholder layer (rotates 180deg when reversed so physical orientation is faithful) */}
      <div
        className="relative h-full w-full transition-transform duration-300"
        style={{ transform: isReversed ? 'rotate(180deg)' : 'none' }}
      >
        {artworkUrl ? (
          <>
            {!imgLoaded && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-[radial-gradient(circle_at_50%_38%,#1d2538_0%,#121724_70%,#0d111a_100%)] p-3 text-center">
                <div className="h-8 w-8 animate-pulse rounded-full border border-[#c8a96e]/45 bg-[#c8a96e]/10" />
                {!isTiny && (
                  <span className="mt-2 font-serif-display text-xs text-[#c8a96e]/70">
                    {card.nameZh}
                  </span>
                )}
              </div>
            )}
            <img
              src={artworkUrl}
              alt={`${card.nameZh} (${card.nameEn})`}
              draggable={false}
              loading={lazy ? 'lazy' : 'eager'}
              decoding="async"
              onLoad={() => {
                markImageReady(artworkUrl);
                setImgLoaded(true);
              }}
              className={`pointer-events-none h-full w-full object-cover select-none transition-opacity duration-200 ${
                imgLoaded ? 'opacity-100' : 'opacity-0'
              }`}
            />
          </>
        ) : (
          <div
            className="relative flex h-full w-full flex-col justify-between p-[7%]"
            style={{
              background: `radial-gradient(circle at 50% 30%, ${suitMeta.softBg} 0%, rgba(20, 25, 37, 0.96) 62%, #0f131d 100%)`,
            }}
          >
            {/* Inner ceremonial frame */}
            <div
              className={`relative flex h-full w-full flex-col justify-between overflow-hidden rounded-[6px] border border-[#c8a96e]/30 ${
                isTiny || isSmall ? 'px-[7%] py-[6%]' : 'px-[8%] py-[9%]'
              }`}
            >
              {/* Top rank & suit */}
              <div className="flex items-center justify-between text-[#e5cc9b]">
                <span
                  className={`font-serif-display font-semibold tracking-wider tabular-nums ${
                    isTiny ? 'text-[9px]' : isSmall ? 'text-[10px]' : isLarge ? 'text-xl' : 'text-sm'
                  }`}
                >
                  {card.romanOrRank}
                </span>
                <span
                  className={`${isTiny ? 'text-[9px]' : isSmall ? 'text-[10px]' : isLarge ? 'text-lg' : 'text-sm'}`}
                  style={{ color: suitMeta.accent }}
                  title={suitMeta.labelZh}
                >
                  {suitMeta.symbol}
                </span>
              </div>

              {/* Center emblem & card title */}
              <div className="my-auto flex w-full flex-col items-center overflow-hidden text-center">
                <div
                  className={`flex items-center justify-center rounded-full border ${
                    isTiny
                      ? 'mb-1 h-5 w-5 text-[10px]'
                      : isSmall
                        ? 'mb-1.5 h-7 w-7 text-xs'
                        : isLarge
                          ? 'mb-2 h-20 w-20 text-3xl'
                          : 'mb-2 h-12 w-12 text-lg'
                  }`}
                  style={{
                    borderColor: `${suitMeta.accent}55`,
                    backgroundColor: `${suitMeta.accent}14`,
                    color: suitMeta.accent,
                  }}
                >
                  {suitMeta.symbol}
                </div>

                <div
                  className={`max-w-full truncate font-serif-display font-semibold leading-tight text-[#f3eee4] ${
                    isTiny
                      ? 'text-[10px]'
                      : isSmall
                        ? 'text-xs'
                        : isLarge
                          ? 'text-3xl tracking-tight'
                          : 'text-base sm:text-lg'
                  }`}
                >
                  {card.nameZh}
                </div>

                {!isTiny && (
                  <div
                    className={`mt-0.5 max-w-full truncate font-serif-display leading-tight tracking-wide text-[#a7adb9] ${
                      isSmall ? 'text-[8.5px]' : isLarge ? 'text-base' : 'text-xs'
                    }`}
                  >
                    {card.nameEn}
                  </div>
                )}

                {!isTiny && !isSmall && (
                  <div
                    className={`mt-3 flex flex-wrap justify-center gap-1 ${
                      isLarge ? 'mt-5 gap-2' : ''
                    }`}
                  >
                    {keywords.slice(0, isLarge ? 3 : 2).map((kw) => (
                      <span
                        key={kw}
                        className={`rounded border border-[#c8a96e]/20 bg-[#0b0e14]/55 px-1.5 py-0.5 text-[#d7cfc1] ${
                          isLarge ? 'px-2.5 py-1 text-xs' : 'text-[10px]'
                        }`}
                      >
                        {kw}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Bottom index */}
              {!isSmall && (
                <div className="flex items-center justify-between text-[#8b92a1]">
                  <span className={`tabular-nums ${isTiny ? 'text-[8px]' : isLarge ? 'text-xs' : 'text-[10px]'}`}>
                    #{String(card.id).padStart(2, '0')}
                  </span>
                  <span className={`${isTiny ? 'text-[8px]' : isLarge ? 'text-xs' : 'text-[10px]'}`}>
                    {suitMeta.labelZh}
                  </span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Optional readable overlay when custom artwork is loaded and overlay toggle is on */}
      {artworkUrl && showArtworkOverlay && !isTiny && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#090c11]/90 via-[#090c11]/50 to-transparent px-2.5 pt-6 pb-2 text-center">
          <div className={`font-serif-display font-semibold text-[#f3eee4] ${isLarge ? 'text-lg' : 'text-xs'}`}>
            {card.nameZh}
          </div>
        </div>
      )}

      {/* Subtle orientation indicator kept upright for effortless legibility */}
      {isReversed && !isTiny && (
        <div className="pointer-events-none absolute top-1.5 right-1.5 rounded bg-[#0b0e14]/80 px-1.5 py-0.5 text-[10px] font-medium tracking-wide text-[#e5cc9b] ring-1 ring-[#c8a96e]/40 backdrop-blur-sm">
          逆位
        </div>
      )}
    </div>
  );
};

interface TarotCard3DProps {
  card: TarotCard;
  isRevealed: boolean;
  isReversed?: boolean;
  showArtworkOverlay?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  shadowMode?: CardShadowMode;
  interactiveTilt?: boolean;
  onClick?: () => void;
  className?: string;
}

export const TarotCard3D: React.FC<TarotCard3DProps> = ({
  card,
  isRevealed,
  isReversed = false,
  showArtworkOverlay = true,
  size = 'md',
  shadowMode = 'default',
  interactiveTilt = false,
  onClick,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

  // Eagerly decode this card's artwork as soon as it lands on the table (even face-down)
  useEffect(() => {
    const url = resolveCardArtworkUrl(card);
    if (url) {
      void preloadImage(url, true);
    }
  }, [card]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactiveTilt || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ rx: -ny * 14, ry: nx * 16 });
  };

  const handlePointerLeave = () => {
    if (interactiveTilt) setTilt({ rx: 0, ry: 0 });
  };

  return (
    <div
      ref={containerRef}
      onClick={onClick}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`perspective-1200 relative aspect-[2/3] w-full ${onClick ? 'cursor-pointer' : ''} ${className}`}
    >
      <motion.div
        className="preserve-3d relative h-full w-full"
        initial={false}
        animate={{
          rotateY: (isRevealed ? 180 : 0) + tilt.ry,
          rotateX: tilt.rx,
        }}
        transition={{
          rotateY: { type: 'spring', stiffness: 180, damping: 24, mass: 0.9 },
          rotateX: { type: 'spring', stiffness: 260, damping: 26 },
        }}
      >
        {/* Back face */}
        <div className="backface-hidden absolute inset-0">
          <TarotCardBack
            interactiveSheen={!isRevealed}
            compact={size === 'xs' || size === 'sm'}
            shadowMode={shadowMode}
          />
        </div>

        {/* Front face */}
        <div
          className="backface-hidden absolute inset-0"
          style={{ transform: 'rotateY(180deg)' }}
        >
          <TarotCardFront
            card={card}
            isReversed={isReversed}
            showArtworkOverlay={showArtworkOverlay}
            size={size}
            shadowMode={shadowMode}
          />
        </div>
      </motion.div>
    </div>
  );
};
