/**
 * Fluid physics helpers inspired by Apple's Designing Fluid Interfaces:
 * exponential-decay momentum projection, progressive rubber-banding, and deck manipulation.
 */

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Apple's exponential-decay momentum projection.
 * decelerationRate ~ 0.996 for tactile card fan glide.
 */
export function projectMomentum(velocityPerSec: number, decelerationRate = 0.996): number {
  return ((velocityPerSec / 1000) * decelerationRate) / (1 - decelerationRate);
}

/**
 * Progressive resistance past scroll/drag boundaries.
 */
export function rubberband(overshoot: number, dimension: number, constant = 0.55): number {
  if (dimension <= 0) return 0;
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}

/**
 * Fisher-Yates unbiased shuffle returning a new array.
 */
export function shuffleArray<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Cuts a deck cleanly at a natural interior position (30%–70%) and swaps halves.
 */
export function cutDeckArray<T>(items: readonly T[], cutRatio?: number): T[] {
  if (items.length < 2) return [...items];
  const ratio = cutRatio ?? 0.32 + Math.random() * 0.36;
  const cutIndex = clamp(Math.floor(items.length * ratio), 1, items.length - 1);
  return [...items.slice(cutIndex), ...items.slice(0, cutIndex)];
}
