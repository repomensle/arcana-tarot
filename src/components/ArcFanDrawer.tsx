import React, { useCallback, useEffect, useRef, useState } from 'react';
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
 * Tactile circular-arc card fan built on Pointer Events + rAF spring/momentum loop:
 * - Drag left/right or mouse wheel to scrub across up to 78 cards with inertia & rubber-banding
 * - Hover / scrub lifts cards smoothly along radial normal
 * - Pull UP on any card for 1:1 direct extraction into the spread (or quick click/tap to draw)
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
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1024,
  );

  // Continuous physics state stored in refs for 60/120fps rAF updates
  const scrollPosRef = useRef<number>((remainingCardIds.length - 1) / 2);
  const velocityRef = useRef<number>(0); // cards per second
  const isPanningRef = useRef<boolean>(false);
  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number>(0);
  const lastTickIndexRef = useRef<number>(Math.round(scrollPosRef.current));

  const [renderScroll, setRenderScroll] = useState<number>(scrollPosRef.current);
  const [hoveredCardId, setHoveredCardId] = useState<number | null>(null);
  const [activePull, setActivePull] = useState<ActivePull | null>(null);
  const [isPanning, setIsPanning] = useState<boolean>(false);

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

  // Keep scroll inside valid range when cards are drawn
  useEffect(() => {
    if (scrollPosRef.current > maxIndex) {
      scrollPosRef.current = maxIndex;
      setRenderScroll(maxIndex);
    }
  }, [maxIndex]);

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const isMobile = viewportWidth < 640;
  const cardWidth = isMobile ? 92 : viewportWidth < 1024 ? 114 : 130;
  // Horizontal spacing per card unit in arc
  const pxPerCard = isMobile ? 28 : viewportWidth < 1024 ? 36 : 40;
  const angleStepDeg = isMobile ? 3.1 : 2.7;
  const arcDropFactor = isMobile ? 2.1 : 1.75;
  const visibleRadius = isMobile ? 10 : 15;

  // Physics animation loop (momentum decay + soft spring back from rubber-banded boundaries)
  const ensureLoop = useCallback(() => {
    if (rafRef.current !== null) return;
    lastFrameRef.current = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.032, Math.max(0.001, (now - lastFrameRef.current) / 1000));
      lastFrameRef.current = now;

      let pos = scrollPosRef.current;
      let vel = velocityRef.current;

      if (!isPanningRef.current) {
        // Integrate momentum
        pos += vel * dt;
        // Exponential decay (feels like iOS scroll deceleration)
        const decay = Math.pow(0.9935, dt * 1000);
        vel *= decay;

        // Soft spring return if past boundaries
        if (pos < 0) {
          const overshoot = pos;
          vel += (-overshoot * 95 - vel * 14) * dt;
          if (Math.abs(overshoot) < 0.005 && Math.abs(vel) < 0.05) {
            pos = 0;
            vel = 0;
          }
        } else if (pos > maxIndex) {
          const overshoot = pos - maxIndex;
          vel += (-overshoot * 95 - vel * 14) * dt;
          if (Math.abs(overshoot) < 0.005 && Math.abs(vel) < 0.05) {
            pos = maxIndex;
            vel = 0;
          }
        } else if (Math.abs(vel) < 0.04) {
          vel = 0;
        }

        scrollPosRef.current = pos;
        velocityRef.current = vel;
        setRenderScroll(pos);

        // Crisp cardstock tick when passing card indices during momentum glide
        const nearest = clamp(Math.round(pos), 0, maxIndex);
        if (nearest !== lastTickIndexRef.current && Math.abs(vel) > 0.9) {
          lastTickIndexRef.current = nearest;
          soundEngine.playFanTick(Math.min(1.15, Math.max(0.45, Math.abs(vel) / 22)));
        }

        if (vel !== 0 || pos < 0 || pos > maxIndex) {
          rafRef.current = requestAnimationFrame(step);
        } else {
          rafRef.current = null;
        }
      } else {
        rafRef.current = null;
      }
    };

    rafRef.current = requestAnimationFrame(step);
  }, [maxIndex]);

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

    velocityRef.current = clamp(deltaCards * 14, -42, 42);
    setRenderScroll(scrollPosRef.current);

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
    // Interrupt any running momentum immediately (Apple interruptibility principle)
    velocityRef.current = 0;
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

    if (cardId !== null) {
      setHoveredCardId(cardId);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (g.mode === 'none' || g.pointerId !== e.pointerId) return;

    const now = performance.now();
    g.samples.push({ x: e.clientX, y: e.clientY, t: now });
    // Keep last ~90ms for responsive release velocity
    while (g.samples.length > 2 && now - g.samples[0].t > 95) {
      g.samples.shift();
    }

    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    const dist = Math.hypot(dx, dy);

    // 10px hysteresis before committing gesture direction
    if (g.mode === 'pending') {
      if (dist < 9) return;
      if (g.targetCardId !== null && dy < -8 && Math.abs(dy) > Math.abs(dx) * 1.05) {
        g.mode = 'pull';
        soundEngine.playPullCard();
      } else {
        g.mode = 'pan';
        isPanningRef.current = true;
        setIsPanning(true);
        soundEngine.playFanTick(0.75);
      }
    }

    if (g.mode === 'pan') {
      const rawPos = g.startScroll - dx / pxPerCard;
      let bounded = rawPos;
      if (rawPos < 0) {
        bounded = -rubberband(-rawPos, 5.5);
      } else if (rawPos > maxIndex) {
        bounded = maxIndex + rubberband(rawPos - maxIndex, 5.5);
      }
      scrollPosRef.current = bounded;
      setRenderScroll(bounded);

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

      setActivePull({
        cardId: g.targetCardId,
        dx: dx * 0.85,
        dy: Math.min(28, dy),
        rotate: clamp(vx * 0.014, -18, 18),
        progress,
      });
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

    if (!cancelled) {
      if (g.mode === 'pending' && g.targetCardId !== null) {
        // Quick tap/click -> draw immediately
        soundEngine.playDraw();
        onDrawCard(g.targetCardId, { x: e.clientX, y: e.clientY, rotate: 0 });
      } else if (g.mode === 'pull' && g.targetCardId !== null) {
        // Commit if pulled past threshold OR flicked upward with momentum
        if (dy < -72 || vy < -420) {
          soundEngine.playDraw();
          onDrawCard(g.targetCardId, {
            x: e.clientX,
            y: e.clientY,
            rotate: clamp(vx * 0.012, -16, 16),
          });
        } else {
          soundEngine.playBrush(0.35);
        }
      } else if (g.mode === 'pan') {
        isPanningRef.current = false;
        // Hand off release velocity in card-units/sec
        velocityRef.current = clamp(-vx / pxPerCard, -55, 55);
        ensureLoop();
      }
    } else {
      isPanningRef.current = false;
      ensureLoop();
    }

    setActivePull(null);
    setIsPanning(false);
    onPullIntensityChange?.(0);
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

  // Compute visible slice around current scroll center for effortless 60fps with 78 cards
  const centerIdx = Math.round(clamp(renderScroll, 0, maxIndex));
  const startIdx = Math.max(0, centerIdx - visibleRadius);
  const endIdx = Math.min(maxIndex, centerIdx + visibleRadius);

  const visibleIndices: number[] = [];
  for (let i = startIdx; i <= endIdx; i++) {
    visibleIndices.push(i);
  }

  const scrollRatio = maxIndex > 0 ? clamp(renderScroll / maxIndex, 0, 1) : 0.5;

  return (
    <div className="relative flex w-full flex-col items-center select-none">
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
          // Allow dragging anywhere on empty fan background to pan
          if (e.target === containerRef.current) {
            handlePointerDown(e, null);
          }
        }}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishGesture(e, false)}
        onPointerCancel={(e) => finishGesture(e, true)}
        className="relative h-[192px] w-full touch-none overflow-visible cursor-grab active:cursor-grabbing sm:h-[240px]"
      >
        {visibleIndices.map((idx) => {
          const cardId = remainingCardIds[idx];
          const offset = idx - renderScroll;
          const absOffset = Math.abs(offset);

          // Arc geometry
          const baseX = offset * pxPerCard;
          const baseY = absOffset * absOffset * arcDropFactor;
          const baseRot = offset * angleStepDeg;

          const isPullingThis = activePull?.cardId === cardId;
          const isHovered = hoveredCardId === cardId && !activePull;

          // Hover lifts card smoothly along its radial angle
          const hoverLift = isHovered ? -24 : 0;
          const hoverRad = (baseRot * Math.PI) / 180;
          const liftX = isHovered ? Math.sin(hoverRad) * 14 : 0;

          const x = baseX + liftX + (isPullingThis ? activePull.dx : 0);
          const y = baseY + hoverLift + (isPullingThis ? activePull.dy : 0);
          const rotate = isPullingThis ? activePull.rotate : baseRot;
          const scale = isPullingThis
            ? 1.12 + activePull.progress * 0.06
            : isHovered
              ? 1.07
              : 1 - Math.min(0.12, absOffset * 0.008);

          // Fade smoothly at outer edges of visible window
          const edgeFade = clamp(1 - Math.max(0, absOffset - (visibleRadius - 3)) / 3, 0, 1);

          return (
            <div
              key={cardId}
              onPointerEnter={() => {
                if (!activePull && gestureRef.current.mode === 'none') {
                  setHoveredCardId(cardId);
                  soundEngine.playBrush(0.45);
                }
              }}
              onPointerLeave={() => {
                if (hoveredCardId === cardId) setHoveredCardId(null);
              }}
              onPointerDown={(e) => {
                e.stopPropagation();
                handlePointerDown(e, cardId);
              }}
              style={{
                width: `${cardWidth}px`,
                left: '50%',
                top: isMobile ? '22px' : '26px',
                marginLeft: `-${cardWidth / 2}px`,
                zIndex: isPullingThis ? 200 : isHovered ? 120 : 60 - Math.round(absOffset),
                opacity: edgeFade,
                transform: `translate3d(${x}px, ${y}px, 0) rotate(${rotate}deg) scale(${scale})`,
                transition: isPullingThis
                  ? 'none'
                  : isPanning
                    ? 'opacity 120ms ease'
                    : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 160ms ease',
              }}
              className="absolute cursor-pointer will-change-transform"
            >
              <div
                className={`rounded-[12px] transition-shadow duration-200 ${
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

      {/* Slim arc scrub indicator + gesture hint with iOS home-bar safe area */}
      <div className="flex w-full max-w-md flex-col items-center gap-1.5 px-6 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:pb-4">
        <div className="relative h-1 w-40 overflow-hidden rounded-full bg-[#c8a96e]/15">
          <div
            className="absolute top-0 h-full w-10 rounded-full bg-[#c8a96e]/75"
            style={{
              left: `${scrollRatio * (100 - 25)}%`,
            }}
          />
        </div>
        <p className="text-center text-[11px] text-[#848b99]">
          左右滑动或滚轮浏览牌扇 · 向上拖出或点击抽牌 · 余 <span className="tabular-nums">{remainingCardIds.length}</span> 张
        </p>
      </div>
    </div>
  );
};
