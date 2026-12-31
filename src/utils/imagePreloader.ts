import { AVAILABLE_ARTWORKS } from 'virtual:tarot-artworks';
import { TAROT_CARD_MAP } from '../data/tarotDeck';

const readyUrls = new Set<string>();
const inflightMap = new Map<string, Promise<void>>();
let warmingStarted = false;

export function isImageReady(url: string | null | undefined): boolean {
  return Boolean(url && readyUrls.has(url));
}

export function markImageReady(url: string | null | undefined): void {
  if (url) readyUrls.add(url);
}

export function preloadImage(url: string, highPriority = false): Promise<void> {
  if (!url) return Promise.resolve();
  if (readyUrls.has(url)) return Promise.resolve();
  const existing = inflightMap.get(url);
  if (existing) return existing;

  const promise = new Promise<void>((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    if (highPriority && 'fetchPriority' in img) {
      (img as HTMLImageElement & { fetchPriority?: string }).fetchPriority = 'high';
    }

    const done = () => {
      readyUrls.add(url);
      inflightMap.delete(url);
      resolve();
    };

    const fail = () => {
      inflightMap.delete(url);
      resolve();
    };

    img.onload = () => {
      if (typeof img.decode === 'function') {
        img.decode().then(done).catch(done);
      } else {
        done();
      }
    };
    img.onerror = fail;
    img.src = url;
  });

  inflightMap.set(url, promise);
  return promise;
}

export function preloadCardArtworkById(cardId: number, highPriority = true): void {
  const card = TAROT_CARD_MAP[cardId];
  if (!card) return;
  const stem = card.imageFile.replace(/\.(webp|png|jpe?g|avif)$/i, '').toLowerCase();
  const url = AVAILABLE_ARTWORKS[stem] ?? AVAILABLE_ARTWORKS[card.code.toLowerCase()];
  if (url) {
    void preloadImage(url, highPriority);
  }
}

/**
 * Gently warms all available card artworks in low-concurrency batches during idle time,
 * so flipping any drawn card in the session renders instantaneously from decoded memory.
 */
export function warmAllAvailableArtworks(): void {
  if (warmingStarted || typeof window === 'undefined') return;
  warmingStarted = true;

  const cardBackUrl = AVAILABLE_ARTWORKS['card-back'];
  if (cardBackUrl) {
    void preloadImage(cardBackUrl, true);
  }

  const urls = Array.from(new Set(Object.values(AVAILABLE_ARTWORKS))).filter(
    (u) => u !== cardBackUrl,
  );
  if (urls.length === 0) return;

  const runQueue = async () => {
    const concurrency = 2;
    let cursor = 0;

    const worker = async () => {
      while (cursor < urls.length) {
        const current = urls[cursor++];
        if (!readyUrls.has(current)) {
          await preloadImage(current, false);
        }
      }
    };

    await Promise.all(Array.from({ length: Math.min(concurrency, urls.length) }, () => worker()));
  };

  const w = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
  };
  if (typeof w.requestIdleCallback === 'function') {
    w.requestIdleCallback(() => void runQueue(), { timeout: 1500 });
  } else {
    window.setTimeout(() => void runQueue(), 400);
  }
}
