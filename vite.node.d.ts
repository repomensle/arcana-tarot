declare module 'node:fs' {
  export function existsSync(path: string): boolean;
  export function readdirSync(path: string): string[];
  const fs: {
    existsSync: typeof existsSync;
    readdirSync: typeof readdirSync;
  };
  export default fs;
}

declare module 'node:path' {
  export function resolve(...paths: string[]): string;
  const path: {
    resolve: typeof resolve;
  };
  export default path;
}
