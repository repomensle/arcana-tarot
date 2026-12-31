import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { TarotCardBack } from './TarotCardFace';
import { clamp, rubberband } from '../utils/physics';
import { soundEngine } from '../utils/soundEngine';

export interface DrawOriginHint {
  x: number;
  y: number;
  rotate: number;
}

interface ArcFanDrawerProps {
  remainingCardIds: number[];
  nextSlotLabel: string;
  drawnCount: number;
  totalRequired: number;
  onDrawCard: (cardId: number, origin?: DrawOriginHint) => void;
  onPullIntensityChange?: (intensity: number) => void;
}

type GestureMode = 'none' | 'pending' | 'pan' | 'pull';

interface ActivePull {
  cardId: number;
  dx: number;
  dy: number;
  rotate: number;
  progress: number; // 0..1 towards commit threshold
}

/**
 * 120fps direct-DOM tactile circular-arc card fan:
 * - Updates card transforms & scrub thumb directly in pointermove & rAF (zero per-frame React re-renders,
 *   zero CSS transition fighting during pan or momentum coast!)
 * - Strict 1:1 same-direction finger tracking (drag right -> fan glides right; drag left -> fan glides left)
 * - Deliberate upward pull extracts a card 1:1 into the spread (or quick tap/click to draw)
 */
export const ArcFanDrawer: React.FC<ArcFanDrawerProps> = ({
  remainingCardIds,
  nextSlotLabel,
  drawnCount,
  totalRequired,
  onDrawCard,
  onPullIntensityChange,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const scrubThumbRef = useRef<HTMLDivElement>(null);
  const cardNodeMapRef = useRef<Map<number, HTMLDivElement>>(new Map());

  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1024,
  );

  // Continuous physics state in refs for zero-jank 60/120fps updates
  const scrollPosRef = useRef<number>((remainingCardIds.length - 1) / 2);
  const velocityRef = useRef<number>(0); // cards per second
  const isPanningRef = useRef<boolean>(false);
  const isCoastingRef = useRef<boolean>(false);
  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number>(0);
  const lastTickIndexRef = useRef<number>(Math.round(scrollPosRef.current));

  // React state only updates when the integer window center shifts, hover changes, or a pull starts/stops
  const [windowCenter, setWindowCenter] = useState<number>(() => Math.round(scrollPosRef.current));
  const [hoveredCardId, setHoveredCardId] = useState<number | null>(null);
  const [activePullId, setActivePullId] = useState<number | null>(null);

  const hoveredIdRef = useRef<number | null>(null);
  const activePullRef = useRef<ActivePull | null>(null);
  const remainingRef = useRef<number[]>(remainingCardIds);
  remainingRef.current = remainingCardIds;

  // Pointer gesture tracking
  const gestureRef = useRef<{
    mode: GestureMode;
    pointerId: number | null;
    startX: number;
    startY: number;
    startScroll: number;
    targetCardId: number | null;
    samples: Array<{ x: number; y: number; t: number }>;
  }>({
    mode: 'none',
    pointerId: null,
    startX: 0,
    startY: 0,
    startScroll: 0,
    targetCardId: null,
    samples: [],
  });

  const maxIndex = Math.max(0, remainingCardIds.length - 1);

  const isMobile = viewportWidth < 640;
  const cardWidth = isMobile ? 92 : viewportWidth < 1024 ? 114 : 130;
  const pxPerCard = isMobile ? 28 : viewportWidth < 1024 ? 36 : 40;
  const angleStepDeg = isMobile ? 2.8 : 2.5;
  const arcDropFactor = isMobile ? 1.45 : 1.35;
  const visibleRadius = isMobile ? 9 : 14;

  // Apply transforms directly to mounted card DOM nodes with zero React re-render overhead
  const applyTransformsToDOM = useCallback(() => {
    const pos = scrollPosRef.current;
    const ids = remainingRef.current;
    const maxIdx = Math.max(0, ids.length - 1);
    const pull = activePullRef.current;
    const hoverId = hoveredIdRef.current;
    const moving = isPanningRef.current || isCoastingRef.current;

    // Update scrub thumb position directly
    if (scrubThumbRef.current) {
      const ratio = maxIdx > 0 ? clamp(pos / maxIdx, 0, 1) : 0.5;
      scrubThumbRef.current.style.left = `${ratio * 75}%`;
    }

    const cIdx = Math.round(clamp(pos, 0, maxIdx));
    const sIdx = Math.max(0, cIdx - visibleRadius);
    const eIdx = Math.min(maxIdx, cIdx + visibleRadius);

    for (let idx = sIdx; idx <= eIdx; idx++) {
      const cardId = ids[idx];
      const el = cardNodeMapRef.current.get(cardId);
      if (!el) continue;

      const offset = idx - pos;
      const absOffset = Math.abs(offset);

      const baseX = offset * pxPerCard;
      const baseY = absOffset * absOffset * arcDropFactor;
      const baseRot = offset * angleStepDeg;

      const isPullingThis = pull?.cardId === cardId;
      const isHovered = !moving && !pull && hoverId === cardId;

      const hoverLift = isHovered ? -22 : 0;
      const hoverRad = (baseRot * Math.PI) / 180;
      const liftX = isHovered ? Math.sin(hoverRad) * 12 : 0;

      const x = baseX + liftX + (isPullingThis ? pull.dx : 0);
      const y = baseY + hoverLift + (isPullingThis ? pull.dy : 0);
      const rotate = isPullingThis ? pull.rotate : baseRot;
      const scale = isPullingThis
        ? 1.1 + pull.progress * 0.06
        : isHovered
          ? 1.06
          : 1 - Math.min(0.11, absOffset * 0.008);

      const edgeFade = clamp(1 - Math.max(0, absOffset - (visibleRadius - 2.6)) / 2.6, 0, 1);

      // Never run CSS transform transitions while dragging, coasting, or pulling (eliminates all stutter!)
      el.style.transition =
        moving || isPullingThis
          ? 'none'
          : 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1), opacity 140ms ease';
      el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) rotate(${rotate.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
      el.style.opacity = edgeFade.toFixed(3);
      el.style.zIndex = String(isPullingThis ? 200 : isHovered ? 120 : 60 - Math.round(absOffset));
    }

    setWindowCenter((prev) => (prev === cIdx ? prev : cIdx));
  }, [angleStepDeg, arcDropFactor, pxPerCard, visibleRadius]);

  // Keep scroll inside valid range when cards are drawn
  useEffect(() => {
    if (scrollPosRef.current > maxIndex) {
      scrollPosRef.current = maxIndex;
    }
    applyTransformsToDOM();
  }, [maxIndex, remainingCardIds, applyTransformsToDOM]);

  // Re-apply DOM transforms right after new cards enter the mounted slice or hover/pull changes
  useLayoutEffect(() => {
    applyTransformsToDOM();
  }, [windowCenter, hoveredCardId, activePullId, viewportWidth, applyTransformsToDOM]);

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // 120fps physics animation loop (momentum decay + soft spring back from rubber-banded boundaries)
  const ensureLoop = useCallback(() => {
    if (rafRef.current !== null) return;
    isCoastingRef.current = true;
    lastFrameRef.current = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.032, Math.max(0.001, (now - lastFrameRef.current) / 1000));
      lastFrameRef.current = now;

      let pos = scrollPosRef.current;
      let vel = velocityRef.current;
      const maxIdx = Math.max(0, remainingRef.current.length - 1);

      if (!isPanningRef.current) {
        pos += vel * dt;
        // Native iOS scroll deceleration curve
        const decay = Math.pow(0.9932, dt * 1000);
        vel *= decay;

        if (pos < 0) {
          const overshoot = pos;
          vel += (-overshoot * 110 - vel * 15) * dt;
          if (Math.abs(overshoot) < 0.004 && Math.abs(vel) < 0.04) {
            pos = 0;
            vel = 0;
          }
        } else if (pos > maxIdx) {
          const overshoot = pos - maxIdx;
          vel += (-overshoot * 110 - vel * 15) * dt;
          if (Math.abs(overshoot) < 0.004 && Math.abs(vel) < 0.04) {
            pos = maxIdx;
            vel = 0;
          }
        } else if (Math.abs(vel) < 0.05) {
          vel = 0;
        }

        scrollPosRef.current = pos;
        velocityRef.current = vel;

        const nearest = clamp(Math.round(pos), 0, maxIdx);
        if (nearest !== lastTickIndexRef.current && Math.abs(vel) > 0.85) {
          lastTickIndexRef.current = nearest;
          soundEngine.playFanTick(Math.min(1.15, Math.max(0.45, Math.abs(vel) / 22)));
        }

        if (vel !== 0 || pos < 0 || pos > maxIdx) {
          applyTransformsToDOM();
          rafRef.current = requestAnimationFrame(step);
        } else {
          isCoastingRef.current = false;
          rafRef.current = null;
          applyTransformsToDOM();
        }
      } else {
        isCoastingRef.current = false;
        rafRef.current = null;
      }
    };

    rafRef.current = requestAnimationFrame(step);
  }, [applyTransformsToDOM]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  // Mouse wheel / trackpad glide across the entire 78-card fan
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const primaryDelta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(primaryDelta) < 0.5) return;

    const deltaCards = primaryDelta / (pxPerCard * 1.15);
    const nextRaw = scrollPosRef.current + deltaCards;

    if (nextRaw < 0) {
      scrollPosRef.current = -rubberband(-nextRaw, 4.5);
    } else if (nextRaw > maxIndex) {
      scrollPosRef.current = maxIndex + rubberband(nextRaw - maxIndex, 4.5);
    } else {
      scrollPosRef.current = nextRaw;
    }

    velocityRef.current = clamp(deltaCards * 14, -40, 40);
    applyTransformsToDOM();

    const nearest = clamp(Math.round(scrollPosRef.current), 0, maxIndex);
    if (nearest !== lastTickIndexRef.current) {
      lastTickIndexRef.current = nearest;
      soundEngine.playFanTick(0.65);
    }

    ensureLoop();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>, cardId: number | null) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (!containerRef.current) return;
    soundEngine.unlock();

    containerRef.current.setPointerCapture(e.pointerId);
    // Interrupt momentum immediately (Apple interruptibility)
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    velocityRef.current = 0;
    isCoastingRef.current = false;
    isPanningRef.current = false;

    const now = performance.now();
    gestureRef.current = {
      mode: 'pending',
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startScroll: clamp(scrollPosRef.current, -3, maxIndex + 3),
      targetCardId: cardId,
      samples: [{ x: e.clientX, y: e.clientY, t: now }],
    };

    if (cardId !== null && e.pointerType === 'mouse') {
      hoveredIdRef.current = cardId;
      setHoveredCardId(cardId);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (g.mode === 'none' || g.pointerId !== e.pointerId) return;

    const now = performance.now();
    g.samples.push({ x: e.clientX, y: e.clientY, t: now });
    while (g.samples.length > 2 && now - g.samples[0].t > 75) {
      g.samples.shift();
    }

    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    const dist = Math.hypot(dx, dy);

    // Clear hysteresis: require deliberate steep upward pull to avoid hijacking horizontal fan swipes
    if (g.mode === 'pending') {
      if (dist < 8) return;
      if (g.targetCardId !== null && dy < -14 && Math.abs(dy) > Math.abs(dx) * 1.55) {
        g.mode = 'pull';
        hoveredIdRef.current = null;
        setHoveredCardId(null);
        setActivePullId(g.targetCardId);
        soundEngine.playPullCard();
      } else {
        g.mode = 'pan';
        isPanningRef.current = true;
        hoveredIdRef.current = null;
        setHoveredCardId(null);
        // Re-anchor startX at gesture lock so there is zero jump on the first pan frame
        g.startX = e.clientX;
        g.startScroll = scrollPosRef.current;
        soundEngine.playFanTick(0.7);
      }
    }

    if (g.mode === 'pan') {
      // Exact 1:1 same-direction tracking: moving finger RIGHT (+dx) moves cards RIGHT (+offset)
      const panDx = e.clientX - g.startX;
      const rawPos = g.startScroll - panDx / pxPerCard;
      let bounded = rawPos;
      if (rawPos < 0) {
        bounded = -rubberband(-rawPos, 5.5);
      } else if (rawPos > maxIndex) {
        bounded = maxIndex + rubberband(rawPos - maxIndex, 5.5);
      }
      scrollPosRef.current = bounded;
      applyTransformsToDOM();

      const nearest = clamp(Math.round(bounded), 0, maxIndex);
      if (nearest !== lastTickIndexRef.current) {
        lastTickIndexRef.current = nearest;
        const latest = g.samples[g.samples.length - 1];
        const prev = g.samples[0];
        const dtSec = Math.max(0.016, (latest.t - prev.t) / 1000);
        const speedNorm = clamp(Math.abs(latest.x - prev.x) / dtSec / 750, 0.55, 1.15);
        soundEngine.playFanTick(speedNorm);
      }
    } else if (g.mode === 'pull' && g.targetCardId !== null) {
      const latest = g.samples[g.samples.length - 1];
      const prev = g.samples[0];
      const dtSec = Math.max(0.016, (latest.t - prev.t) / 1000);
      const vx = (latest.x - prev.x) / dtSec;
      const progress = clamp(-dy / 96, 0, 1);

      activePullRef.current = {
        cardId: g.targetCardId,
        dx: dx * 0.85,
        dy: Math.min(24, dy),
        rotate: clamp(vx * 0.012, -16, 16),
        progress,
      };
      applyTransformsToDOM();
      onPullIntensityChange?.(progress);
    }
  };

  const finishGesture = (e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
    const g = gestureRef.current;
    if (g.mode === 'none' || g.pointerId !== e.pointerId) return;

    const latest = g.samples[g.samples.length - 1] ?? { x: e.clientX, y: e.clientY, t: performance.now() };
    const first = g.samples[0] ?? latest;
    const dtSec = Math.max(0.016, (latest.t - first.t) / 1000);
    const vx = (latest.x - first.x) / dtSec; // px/s
    const vy = (latest.y - first.y) / dtSec; // px/s
    const dy = e.clientY - g.startY;

    activePullRef.current = null;
    setActivePullId(null);
    onPullIntensityChange?.(0);

    if (!cancelled) {
      if (g.mode === 'pending' && g.targetCardId !== null) {
        soundEngine.playDraw();
        onDrawCard(g.targetCardId, { x: e.clientX, y: e.clientY, rotate: 0 });
      } else if (g.mode === 'pull' && g.targetCardId !== null) {
        if (dy < -70 || vy < -420) {
          soundEngine.playDraw();
          onDrawCard(g.targetCardId, {
            x: e.clientX,
            y: e.clientY,
            rotate: clamp(vx * 0.012, -16, 16),
          });
        } else {
          soundEngine.playBrush(0.4);
          applyTransformsToDOM();
        }
      } else if (g.mode === 'pan') {
        isPanningRef.current = false;
        // Same-direction momentum handoff
        velocityRef.current = Math.abs(vx) > 28 ? clamp(-vx / pxPerCard, -52, 52) : 0;
        if (velocityRef.current !== 0 || scrollPosRef.current < 0 || scrollPosRef.current > maxIndex) {
          ensureLoop();
        } else {
          applyTransformsToDOM();
        }
      }
    } else {
      isPanningRef.current = false;
      ensureLoop();
    }

    gestureRef.current = {
      mode: 'none',
      pointerId: null,
      startX: 0,
      startY: 0,
      startScroll: scrollPosRef.current,
      targetCardId: null,
      samples: [],
    };
  };

  // Visible slice around current integer window center
  const startIdx = Math.max(0, windowCenter - visibleRadius);
  const endIdx = Math.min(maxIndex, windowCenter + visibleRadius);
  const visibleIndices: number[] = [];
  for (let i = startIdx; i <= endIdx; i++) {
    visibleIndices.push(i);
  }

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className="no-callout relative flex w-full flex-col items-center select-none"
    >
      {/* Subtle prompt line above the fan */}
      <div className="mb-1 flex items-center gap-2.5 text-xs text-[#b9b2a4]">
        <span className="h-1.5 w-1.5 rounded-full bg-[#c8a96e]" />
        <span>
          正在抽取：<strong className="font-medium text-[#f0ebe1]">{nextSlotLabel}</strong>
        </span>
        <span className="text-[#c8a96e]/40">·</span>
        <span className="tabular-nums text-[#9aa0ad]">
          第 {Math.min(drawnCount + 1, totalRequired)} / {totalRequired} 张
        </span>
      </div>

      {/* Interactive Arc Stage */}
      <div
        ref={containerRef}
        onWheel={handleWheel}
        onPointerDown={(e) => {
          if (e.target === containerRef.current) {
            handlePointerDown(e, null);
          }
        }}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishGesture(e, false)}
        onPointerCancel={(e) => finishGesture(e, true)}
        className="relative h-[184px] w-full touch-none overflow-x-clip overflow-y-visible cursor-grab active:cursor-grabbing sm:h-[228px]"
      >
        {visibleIndices.map((idx) => {
          const cardId = remainingCardIds[idx];
          const isPullingThis = activePullId === cardId;
          const isHovered = hoveredCardId === cardId && !activePullId;

          return (
            <div
              key={cardId}
              ref={(node) => {
                if (node) {
                  cardNodeMapRef.current.set(cardId, node);
                } else {
                  cardNodeMapRef.current.delete(cardId);
                }
              }}
              onPointerEnter={(e) => {
                if (
                  e.pointerType === 'mouse' &&
                  !activePullRef.current &&
                  gestureRef.current.mode === 'none'
                ) {
                  hoveredIdRef.current = cardId;
                  setHoveredCardId(cardId);
                  soundEngine.playBrush(0.45);
                }
              }}
              onPointerLeave={() => {
                if (hoveredIdRef.current === cardId) {
                  hoveredIdRef.current = null;
                  setHoveredCardId(null);
                }
              }}
              onPointerDown={(e) => {
                e.stopPropagation();
                handlePointerDown(e, cardId);
              }}
              style={{
                width: `${cardWidth}px`,
                left: '50%',
                top: isMobile ? '14px' : '18px',
                marginLeft: `-${cardWidth / 2}px`,
              }}
              className="absolute cursor-pointer will-change-transform"
            >
              <div
                className={`tarot-card-radius transition-shadow duration-150 ${
                  isPullingThis
                    ? 'ring-2 ring-[#e5cc9b] shadow-[0_18px_34px_-10px_rgba(4,7,14,0.52),0_0_24px_rgba(200,169,110,0.28)]'
                    : isHovered
                      ? 'ring-1 ring-[#c8a96e]/85 shadow-[0_14px_26px_-8px_rgba(4,7,14,0.44),0_0_18px_rgba(200,169,110,0.18)]'
                      : ''
                }`}
              >
                <TarotCardBack compact shadowMode="subtle" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Slim arc scrub indicator + gesture hint cleanly layered above outer fan wings */}
      <div className="relative z-20 flex w-full flex-col items-center gap-1.5 bg-gradient-to-t from-[#0d111a] via-[#0d111a]/92 to-transparent px-6 pt-3 pb-[max(1rem,calc(env(safe-area-inset-bottom)+0.35rem))] sm:pb-4">
        <div className="relative h-1 w-40 overflow-hidden rounded-full bg-[#c8a96e]/18">
          <div
            ref={scrubThumbRef}
            className="absolute top-0 h-full w-10 rounded-full bg-[#c8a96e]/80"
            style={{ left: '37.5%' }}
          />
        </div>
        <p className="text-center text-[11px] text-[#98a0af]">
          左右滑动或滚轮浏览牌扇 · 向上拖出或点击抽牌 · 余 <span className="tabular-nums">{remainingCardIds.length}</span> 张
        </p>
      </div>
    </div>
  );
};
