import {
  EducationItem,
  ExperienceItem,
  MediaAsset,
  Project,
  SiteSettings,
  VisitorLog
} from '../types';

export type StudioAuthMode = 'loading' | 'google';

export interface StudioPortfolioPayload {
  settings: SiteSettings;
  projects: Project[];
  experience: ExperienceItem[];
  education: EducationItem[];
  media?: MediaAsset[];
  updatedAt?: string;
  persisted?: boolean;
}

// Held strictly in JS memory (never localStorage or sessionStorage)
let inMemoryStudioToken: string | null = null;

export function setStudioAuthToken(token: string | null): void {
  inMemoryStudioToken = token && token.trim() ? token.trim() : null;
}

export function getStudioAuthToken(): string | null {
  return inMemoryStudioToken;
}

export async function fetchStudioAuthStatus(): Promise<{
  mode: Exclude<StudioAuthMode, 'loading'>;
  configured: boolean;
} | null> {
  try {
    const res = await fetch('/api/admin/auth/status', { credentials: 'same-origin' });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      mode?: Exclude<StudioAuthMode, 'loading'>;
      configured?: boolean;
    };
    if (data.mode === 'google') {
      return { mode: data.mode, configured: Boolean(data.configured) };
    }
    return null;
  } catch {
    return null;
  }
}

export async function fetchStudioSession(): Promise<{
  authenticated: boolean;
  email?: string;
  token?: string;
}> {
  try {
    const res = await fetch('/api/admin/auth/session', {
      credentials: 'same-origin',
      headers: { 'X-Requested-With': 'XMLHttpRequest' }
    });
    if (!res.ok) return { authenticated: false };
    const data = (await res.json()) as {
      authenticated?: boolean;
      email?: string;
      token?: string;
    };
    if (data.authenticated && data.token) {
      setStudioAuthToken(data.token);
      return { authenticated: true, email: data.email, token: data.token };
    }
    return { authenticated: false };
  } catch {
    return { authenticated: false };
  }
}

export async function logoutStudioAdmin(): Promise<void> {
  setStudioAuthToken(null);
  try {
    await fetch('/api/admin/auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'X-Requested-With': 'XMLHttpRequest' }
    });
  } catch {
    // Ignore transient network errors on logout
  }
}

export interface StudioGoogleAuthResult {
  success: boolean;
  token?: string;
  email?: string;
  unauthorized?: boolean;
  serverUnavailable?: boolean;
  error?: string;
}

export function interpretStudioGoogleAuthResponse(
  status: number,
  contentType: string | null,
  data: { token?: string; email?: string; error?: string } | null
): StudioGoogleAuthResult {
  const normalizedType = (contentType || '').toLowerCase();
  if (status === 404 || status === 405 || !normalizedType.includes('application/json')) {
    return {
      success: false,
      serverUnavailable: true,
      error: 'Unable to reach the portfolio server.'
    };
  }

  const parsed = data || {};
  if (status < 200 || status >= 300 || !parsed.token) {
    const errMsg = parsed.error || '';
    const isEmailUnauthorized =
      status === 403 && !/cross-origin|request header/i.test(errMsg);
    return {
      success: false,
      unauthorized: isEmailUnauthorized,
      error: errMsg || 'Google sign-in could not be verified.'
    };
  }

  return { success: true, token: parsed.token, email: parsed.email };
}

export async function loginStudioAdminWithGoogle(
  idToken: string
): Promise<StudioGoogleAuthResult> {
  try {
    const res = await fetch('/api/admin/auth/google', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest'
      },
      body: JSON.stringify({ idToken })
    });
    const contentType = res.headers.get('content-type');
    let data: {
      success?: boolean;
      token?: string;
      email?: string;
      error?: string;
    } | null = null;
    if ((contentType || '').toLowerCase().includes('application/json')) {
      try {
        data = (await res.json()) as typeof data;
      } catch {
        data = null;
      }
    }
    const result = interpretStudioGoogleAuthResponse(res.status, contentType, data);
    if (result.success && result.token) {
      setStudioAuthToken(result.token);
    }
    return result;
  } catch {
    return {
      success: false,
      serverUnavailable: true,
      error: 'Unable to reach the portfolio server.'
    };
  }
}

export async function fetchPortfolioFromStudioServer(
  token?: string | null
): Promise<StudioPortfolioPayload | null> {
  try {
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch('/api/portfolio', { headers, credentials: 'same-origin' });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<StudioPortfolioPayload>;
    if (!data || !data.settings || !Array.isArray(data.projects)) return null;
    return {
      settings: data.settings,
      projects: data.projects,
      experience: Array.isArray(data.experience) ? data.experience : [],
      education: Array.isArray(data.education) ? data.education : [],
      media: Array.isArray(data.media) ? data.media : undefined,
      updatedAt: data.updatedAt,
      persisted: Boolean(data.persisted)
    };
  } catch {
    return null;
  }
}

export async function savePortfolioToStudioServer(
  snapshot: StudioPortfolioPayload,
  token: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const res = await fetch('/api/portfolio', {
      method: 'PUT',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        settings: snapshot.settings,
        projects: snapshot.projects,
        experience: snapshot.experience,
        education: snapshot.education,
        media: snapshot.media || []
      })
    });
    const data = (await res.json()) as { success?: boolean; error?: string };
    if (!res.ok || !data.success) {
      return { success: false, error: data.error || 'Failed to save portfolio to server.' };
    }
    return { success: true };
  } catch {
    return { success: false, error: 'Network error while saving to studio server.' };
  }
}

export async function uploadMediaToStudioServer(
  file: File,
  token: string
): Promise<{ url: string | null; error?: string }> {
  try {
    const formData = new FormData();
    formData.append('file', file);
    const res = await fetch('/api/admin/upload', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'X-Requested-With': 'XMLHttpRequest',
        Authorization: `Bearer ${token}`
      },
      body: formData
    });
    const data = (await res.json()) as { url?: string; error?: string };
    if (!res.ok || !data.url) {
      return { url: null, error: data.error || 'Media upload failed.' };
    }
    return { url: data.url };
  } catch {
    return { url: null, error: 'Network error while uploading media.' };
  }
}

export async function deleteMediaFromStudioServer(
  urls: string[],
  token: string
): Promise<{ deleted: string[]; error?: string }> {
  const localUploadUrls = urls.filter((u) => typeof u === 'string' && u.trim().startsWith('/uploads/'));
  if (localUploadUrls.length === 0) return { deleted: [] };
  try {
    const res = await fetch('/api/admin/upload', {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ urls: localUploadUrls })
    });
    const data = (await res.json()) as { deleted?: string[]; error?: string };
    if (!res.ok) {
      return { deleted: [], error: data.error || 'Failed to delete uploaded media.' };
    }
    return { deleted: Array.isArray(data.deleted) ? data.deleted : [] };
  } catch {
    return { deleted: [], error: 'Network error while deleting media.' };
  }
}

export async function upsertVisitorToStudioServer(session: VisitorLog): Promise<void> {
  try {
    await fetch('/api/visitors', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(session)
    });
  } catch {
    // Ignore transient network errors for visitor telemetry
  }
}

export async function fetchVisitorLogsFromStudioServer(
  token: string
): Promise<{ logs: VisitorLog[]; error?: string }> {
  try {
    const res = await fetch('/api/visitors', {
      credentials: 'same-origin',
      headers: { Authorization: `Bearer ${token}` }
    });
    const data = (await res.json()) as { logs?: VisitorLog[]; error?: string };
    if (!res.ok) {
      return { logs: [], error: data.error || 'Unable to load visitor logs from server.' };
    }
    return { logs: Array.isArray(data.logs) ? data.logs : [] };
  } catch {
    return { logs: [], error: 'Network error loading visitor logs.' };
  }
}

export async function clearVisitorLogsInStudioServer(
  token: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const res = await fetch('/api/visitors', {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: {
        'X-Requested-With': 'XMLHttpRequest',
        Authorization: `Bearer ${token}`
      }
    });
    const data = (await res.json()) as { success?: boolean; error?: string };
    if (!res.ok || !data.success) {
      return { success: false, error: data.error || 'Failed to clear visitor logs.' };
    }
    return { success: true };
  } catch {
    return { success: false, error: 'Network error clearing visitor logs.' };
  }
}
