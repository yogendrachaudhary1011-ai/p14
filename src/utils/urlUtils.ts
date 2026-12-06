export function getSafeHostname(rawUrl: string | null | undefined, fallback = 'yogendrach.vercel.app'): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return fallback;
  try {
    const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    return new URL(withProto).hostname || fallback;
  } catch {
    return fallback;
  }
}

export function normalizeHostHeader(rawHost: string | undefined | null): string {
  const trimmed = (rawHost || '').trim().toLowerCase();
  if (!trimmed) return '';
  return trimmed.replace(/:(80|443)$/, '');
}
