/// <reference types="vite/client" />

declare module 'virtual:tarot-artworks' {
  /** Maps lowercase filename stem (e.g. '00-the-fool', 'card-back') -> '/cards/00-the-fool.webp' */
  export const AVAILABLE_ARTWORKS: Record<string, string>;
}
