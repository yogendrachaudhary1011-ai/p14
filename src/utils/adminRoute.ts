const DEFAULT_STUDIO_PATH = '/admin';
const ALIAS_STUDIO_PATHS = ['/admin', '/admin-panel', '/studio', '/studio-yc-8k4m9x2p'];

function normalizeRoutePath(rawPath?: string | null): string {
  const trimmed = (rawPath || '').trim();
  if (!trimmed) return DEFAULT_STUDIO_PATH;
  const withLeadingSlash = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  const cleaned = withLeadingSlash
    .replace(/\/index\.html$/i, '')
    .replace(/\.html$/i, '')
    .replace(/\/+$/, '')
    .toLowerCase();
  if (!cleaned || cleaned === '/' || cleaned === '/login') {
    return DEFAULT_STUDIO_PATH;
  }
  return cleaned;
}

export const STUDIO_PATH: string = normalizeRoutePath(
  (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_STUDIO_PATH
);

const STUDIO_BASE_PATHS = Array.from(new Set([STUDIO_PATH, ...ALIAS_STUDIO_PATHS]));

export function isStudioRoute(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  const cleaned =
    pathname
      .trim()
      .replace(/\/index\.html$/i, '')
      .replace(/\.html$/i, '')
      .replace(/\/+$/, '')
      .toLowerCase() || '/';
  return STUDIO_BASE_PATHS.some(
    (base) => cleaned === base || cleaned.startsWith(`${base}/`)
  );
}
