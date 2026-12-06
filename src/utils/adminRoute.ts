const DEFAULT_STUDIO_PATH = '/studio-yc-8k4m9x2p';

function normalizeRoutePath(rawPath?: string | null): string {
  const trimmed = (rawPath || '').trim();
  if (!trimmed) return DEFAULT_STUDIO_PATH;
  const withLeadingSlash = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  const cleaned = withLeadingSlash.replace(/\/+$/, '');
  if (!cleaned || cleaned === '/' || cleaned === '/admin' || cleaned === '/login') {
    return DEFAULT_STUDIO_PATH;
  }
  return cleaned;
}

export const STUDIO_PATH: string = normalizeRoutePath(
  import.meta.env.VITE_STUDIO_PATH as string | undefined
);

export function isStudioRoute(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  const cleaned = pathname.trim().replace(/\/+$/, '') || '/';
  return cleaned === STUDIO_PATH || cleaned.startsWith(`${STUDIO_PATH}/`);
}
