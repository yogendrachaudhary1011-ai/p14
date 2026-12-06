import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch
} from 'firebase/firestore';
import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, handleFirestoreError, OperationType, storage, testConnection } from '../firebase';
import {
  EducationItem,
  ExperienceItem,
  MediaAsset,
  Project,
  SiteSettings,
  VisitorLog
} from '../types';
import { compressThumbnailDataUrl, fileToDataUrl } from './media';

export interface PortfolioSnapshot {
  settings: SiteSettings;
  projects: Project[];
  experience: ExperienceItem[];
  education: EducationItem[];
  media: MediaAsset[];
}

export interface PortfolioLoadResult {
  snapshot: Partial<PortfolioSnapshot> | null;
  connected: boolean;
  hasRemoteData: boolean;
  isMigrated: boolean;
  error?: string;
}

const VALID_ID_RE = /^[a-zA-Z0-9_-]+$/;

export function sanitizeDocId(raw: string | undefined | null, fallbackPrefix = 'item'): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 128);
  if (cleaned && VALID_ID_RE.test(cleaned)) return cleaned;
  return `${fallbackPrefix}-${Date.now()}`;
}

function truncate(val: unknown, maxLen: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  return val.length > maxLen ? val.slice(0, maxLen) : val;
}

function stripUndefinedDeep<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (value instanceof Timestamp) {
    return value.toDate().toISOString() as unknown as T;
  }
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

function pickAllowedKeys<T extends Record<string, unknown>>(
  obj: T,
  allowedKeys: string[]
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of allowedKeys) {
    if (key in obj && obj[key] !== undefined) {
      out[key] = obj[key];
    }
  }
  return out;
}

const SITE_SETTINGS_KEYS = [
  'siteTitle',
  'brandName',
  'brandRole',
  'email',
  'phone',
  'location',
  'aboutIntro',
  'aboutDetails',
  'siteCopy',
  'homeSections',
  'homeSectionOrder',
  'aboutSections',
  'aboutSectionOrder',
  'profileImage',
  'aboutVideo',
  'certificates',
  'behanceUrl',
  'linkedinUrl',
  'availabilityText',
  'availabilityStatus',
  'footerText',
  'footerSubtitle',
  'resumeUrl',
  'seo'
];

const PROJECT_KEYS = [
  'id',
  'title',
  'slug',
  'shortSummary',
  'introduction',
  'heroSubtitle',
  'summary',
  'heroImage',
  'coverImage',
  'coverClass',
  'category',
  'categoryLabel',
  'mediaNote',
  'year',
  'order',
  'displayOrder',
  'status',
  'featured',
  'route',
  'role',
  'duration',
  'deliverables',
  'deliverableGroups',
  'figmaUrl',
  'figmaButtonText',
  'showFigmaButton',
  'externalProjectUrl',
  'showExternalProjectButton',
  'sections',
  'theme',
  'seo',
  'createdAt',
  'problem',
  'challenge',
  'insights',
  'keyDecisions',
  'solution',
  'whyWorks',
  'whatNeededWork',
  'designSystem',
  'product',
  'learnings',
  'whatDoDifferently',
  'projectConstraints'
];

const EXPERIENCE_KEYS = [
  'id',
  'role',
  'company',
  'dates',
  'duration',
  'current',
  'headline',
  'description',
  'tags',
  'certificates',
  'order',
  'visible'
];

const EDUCATION_KEYS = [
  'id',
  'title',
  'institution',
  'location',
  'dates',
  'status',
  'program',
  'year',
  'description',
  'tags',
  'order',
  'visible'
];

function serializeSiteSettings(settings: SiteSettings) {
  const clean = stripUndefinedDeep(settings) as unknown as Record<string, unknown>;
  const picked = pickAllowedKeys(clean, SITE_SETTINGS_KEYS);
  return {
    ...picked,
    siteTitle: truncate(picked.siteTitle || 'Portfolio', 200, 'Portfolio'),
    brandName: truncate(picked.brandName || 'YOGENDRA', 120, 'YOGENDRA'),
    brandRole: truncate(picked.brandRole || 'PRODUCT DESIGNER', 120, 'PRODUCT DESIGNER'),
    email: truncate(picked.email, 200),
    phone: truncate(picked.phone, 60),
    location: truncate(picked.location, 120),
    aboutIntro: truncate(picked.aboutIntro, 4000),
    aboutDetails: truncate(picked.aboutDetails, 4000),
    profileImage: truncate(picked.profileImage, 250000),
    aboutVideo: truncate(picked.aboutVideo, 250000),
    behanceUrl: truncate(picked.behanceUrl, 500),
    linkedinUrl: truncate(picked.linkedinUrl, 500),
    availabilityText: truncate(picked.availabilityText, 400),
    availabilityStatus: truncate(picked.availabilityStatus, 80),
    footerText: truncate(picked.footerText, 200),
    footerSubtitle: truncate(picked.footerSubtitle, 200),
    resumeUrl: truncate(picked.resumeUrl, 600000),
    updatedAt: serverTimestamp()
  };
}

function serializeProject(project: Project, existingCreatedAt?: string) {
  const clean = stripUndefinedDeep(project) as unknown as Record<string, unknown>;
  const picked = pickAllowedKeys(clean, PROJECT_KEYS);
  const id = sanitizeDocId(project.id || project.slug, 'proj');
  const slug = sanitizeDocId(project.slug || id, 'proj');
  const category = project.category === 'archive' ? 'archive' : 'product';
  const status = project.status === 'draft' ? 'draft' : 'published';
  const createdAt = existingCreatedAt || (typeof picked.createdAt === 'string' && picked.createdAt ? truncate(picked.createdAt, 64) : undefined);

  const payload: Record<string, unknown> = {
    ...picked,
    id,
    slug,
    title: truncate(project.title || 'Untitled Project', 200, 'Untitled Project'),
    shortSummary: truncate(project.shortSummary, 2000),
    introduction: truncate(project.introduction, 5000),
    heroSubtitle: truncate(project.heroSubtitle, 2000),
    summary: truncate(project.summary, 5000),
    coverImage: truncate(project.coverImage, 250000),
    category,
    categoryLabel: truncate(project.categoryLabel || 'Case Study', 120, 'Case Study'),
    mediaNote: truncate(project.mediaNote, 500),
    year: truncate(project.year || '2026', 32, '2026'),
    order: typeof project.order === 'number' ? project.order : 1,
    status,
    route: truncate(project.route || `/${slug}`, 200, `/${slug}`),
    role: truncate(project.role, 200),
    duration: truncate(project.duration, 120),
    figmaUrl: truncate(project.figmaUrl, 1000),
    figmaButtonText: truncate(project.figmaButtonText, 120),
    externalProjectUrl: truncate(project.externalProjectUrl, 1000),
    deliverables: Array.isArray(project.deliverables) ? project.deliverables.slice(0, 50) : [],
    sections: Array.isArray(project.sections) ? project.sections.slice(0, 50) : [],
    updatedAt: serverTimestamp()
  };

  if (createdAt) {
    payload.createdAt = createdAt;
  } else {
    delete payload.createdAt;
  }

  return { id, payload };
}

function serializeExperience(item: ExperienceItem) {
  const clean = stripUndefinedDeep(item) as unknown as Record<string, unknown>;
  const picked = pickAllowedKeys(clean, EXPERIENCE_KEYS);
  const id = sanitizeDocId(item.id, 'exp');
  return {
    id,
    payload: {
      ...picked,
      id,
      role: truncate(item.role || 'Role', 200, 'Role'),
      company: truncate(item.company || 'Company', 240, 'Company'),
      dates: truncate(item.dates, 120),
      duration: truncate(item.duration, 120),
      headline: truncate(item.headline, 1000),
      description: truncate(item.description, 4000),
      tags: Array.isArray(item.tags) ? item.tags.slice(0, 40) : [],
      certificates: Array.isArray(item.certificates) ? item.certificates.slice(0, 30) : [],
      order: typeof item.order === 'number' ? item.order : 1,
      visible: Boolean(item.visible),
      updatedAt: serverTimestamp()
    }
  };
}

function serializeEducation(item: EducationItem) {
  const clean = stripUndefinedDeep(item) as unknown as Record<string, unknown>;
  const picked = pickAllowedKeys(clean, EDUCATION_KEYS);
  const id = sanitizeDocId(item.id, 'edu');
  return {
    id,
    payload: {
      ...picked,
      id,
      title: truncate(item.title || 'Degree', 200, 'Degree'),
      institution: truncate(item.institution || 'Institution', 240, 'Institution'),
      location: truncate(item.location, 200),
      dates: truncate(item.dates, 120),
      status: truncate(item.status, 80),
      program: truncate(item.program, 80),
      year: truncate(item.year, 40),
      description: truncate(item.description, 2000),
      tags: Array.isArray(item.tags) ? item.tags.slice(0, 40) : [],
      order: typeof item.order === 'number' ? item.order : 1,
      visible: Boolean(item.visible),
      updatedAt: serverTimestamp()
    }
  };
}

function serializeMediaAsset(asset: MediaAsset) {
  const id = sanitizeDocId(asset.id, 'media');
  return {
    id,
    payload: {
      id,
      name: truncate(asset.name || 'Asset', 240, 'Asset'),
      url: truncate(asset.url || '', 750000),
      mimeType: truncate(asset.mimeType || 'image/webp', 120, 'image/webp'),
      size: typeof asset.size === 'number' && asset.size >= 0 ? asset.size : 0,
      uploadedAt: truncate(asset.uploadedAt || new Date().toISOString(), 64, new Date().toISOString())
    }
  };
}

function normalizeDocData<T>(raw: Record<string, unknown>): T {
  return stripUndefinedDeep(raw) as unknown as T;
}

export async function fetchPortfolioFromFirestore(isAdmin: boolean): Promise<PortfolioLoadResult> {
  try {
    const online = await testConnection();
    if (!online) {
      return {
        snapshot: null,
        connected: false,
        hasRemoteData: false,
        isMigrated: false,
        error: 'Firestore client appears offline.'
      };
    }

    const settingsPromise = getDoc(doc(db, 'siteSettings', 'primary')).catch((err) =>
      handleFirestoreError(err, OperationType.GET, 'siteSettings/primary')
    );

    const projectsQuery = isAdmin
      ? collection(db, 'projects')
      : query(collection(db, 'projects'), where('status', '==', 'published'));
    const projectsPromise = getDocs(projectsQuery).catch((err) =>
      handleFirestoreError(err, OperationType.LIST, 'projects')
    );

    const expQuery = isAdmin
      ? collection(db, 'experience')
      : query(collection(db, 'experience'), where('visible', '==', true));
    const expPromise = getDocs(expQuery).catch((err) =>
      handleFirestoreError(err, OperationType.LIST, 'experience')
    );

    const eduQuery = isAdmin
      ? collection(db, 'education')
      : query(collection(db, 'education'), where('visible', '==', true));
    const eduPromise = getDocs(eduQuery).catch((err) =>
      handleFirestoreError(err, OperationType.LIST, 'education')
    );

    const metaPromise = getDoc(doc(db, 'portfolioMeta', 'migration')).catch(() => null);

    const mediaPromise = isAdmin
      ? getDocs(collection(db, 'media')).catch((err) =>
          handleFirestoreError(err, OperationType.LIST, 'media')
        )
      : Promise.resolve(null);

    const [settingsSnap, projectsSnap, expSnap, eduSnap, metaSnap, mediaSnap] = await Promise.all([
      settingsPromise,
      projectsPromise,
      expPromise,
      eduPromise,
      metaPromise,
      mediaPromise
    ]);

    const hasRemoteData =
      settingsSnap.exists() || !projectsSnap.empty || !expSnap.empty || !eduSnap.empty;
    const isMigrated = Boolean(metaSnap && metaSnap.exists());

    if (!hasRemoteData) {
      return {
        snapshot: null,
        connected: true,
        hasRemoteData: false,
        isMigrated
      };
    }

    const snapshot: Partial<PortfolioSnapshot> = {};

    if (settingsSnap.exists()) {
      snapshot.settings = normalizeDocData<SiteSettings>(settingsSnap.data());
    }

    if (!projectsSnap.empty) {
      snapshot.projects = projectsSnap.docs
        .map((d) => normalizeDocData<Project>(d.data()))
        .sort((a, b) => (a.order ?? a.displayOrder ?? 999) - (b.order ?? b.displayOrder ?? 999));
    }

    if (!expSnap.empty) {
      snapshot.experience = expSnap.docs
        .map((d) => normalizeDocData<ExperienceItem>(d.data()))
        .sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
    }

    if (!eduSnap.empty) {
      snapshot.education = eduSnap.docs
        .map((d) => normalizeDocData<EducationItem>(d.data()))
        .sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
    }

    if (mediaSnap && !mediaSnap.empty) {
      snapshot.media = mediaSnap.docs
        .map((d) => normalizeDocData<MediaAsset>(d.data()))
        .sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime());
    }

    return {
      snapshot,
      connected: true,
      hasRemoteData: true,
      isMigrated
    };
  } catch (error) {
    return {
      snapshot: null,
      connected: false,
      hasRemoteData: false,
      isMigrated: false,
      error: error instanceof Error ? error.message : 'Unable to load from Firebase Firestore.'
    };
  }
}

export async function saveFullPortfolioToFirestore(
  snapshot: PortfolioSnapshot,
  options?: { markMigrated?: boolean }
): Promise<{ success: boolean; error?: string }> {
  try {
    const [existingProjectsSnap, existingExpSnap, existingEduSnap, existingMediaSnap] =
      await Promise.all([
        getDocs(collection(db, 'projects')).catch((err) =>
          handleFirestoreError(err, OperationType.LIST, 'projects')
        ),
        getDocs(collection(db, 'experience')).catch((err) =>
          handleFirestoreError(err, OperationType.LIST, 'experience')
        ),
        getDocs(collection(db, 'education')).catch((err) =>
          handleFirestoreError(err, OperationType.LIST, 'education')
        ),
        getDocs(collection(db, 'media')).catch((err) =>
          handleFirestoreError(err, OperationType.LIST, 'media')
        )
      ]);

    const existingCreatedAtById = new Map<string, string>();
    existingProjectsSnap.docs.forEach((d) => {
      const createdAt = d.data()?.createdAt;
      if (typeof createdAt === 'string') existingCreatedAtById.set(d.id, createdAt);
    });

    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

    // 1. Site settings
    const settingsPayload = serializeSiteSettings(snapshot.settings);
    ops.push((b) => b.set(doc(db, 'siteSettings', 'primary'), settingsPayload));

    // 2. Projects
    const nextProjectIds = new Set<string>();
    for (const proj of snapshot.projects) {
      const normalized = serializeProject(proj, existingCreatedAtById.get(proj.id));
      nextProjectIds.add(normalized.id);
      ops.push((b) => b.set(doc(db, 'projects', normalized.id), normalized.payload));
    }
    existingProjectsSnap.docs.forEach((d) => {
      if (!nextProjectIds.has(d.id)) {
        ops.push((b) => b.delete(doc(db, 'projects', d.id)));
      }
    });

    // 3. Experience
    const nextExpIds = new Set<string>();
    for (const item of snapshot.experience) {
      const normalized = serializeExperience(item);
      nextExpIds.add(normalized.id);
      ops.push((b) => b.set(doc(db, 'experience', normalized.id), normalized.payload));
    }
    existingExpSnap.docs.forEach((d) => {
      if (!nextExpIds.has(d.id)) {
        ops.push((b) => b.delete(doc(db, 'experience', d.id)));
      }
    });

    // 4. Education
    const nextEduIds = new Set<string>();
    for (const item of snapshot.education) {
      const normalized = serializeEducation(item);
      nextEduIds.add(normalized.id);
      ops.push((b) => b.set(doc(db, 'education', normalized.id), normalized.payload));
    }
    existingEduSnap.docs.forEach((d) => {
      if (!nextEduIds.has(d.id)) {
        ops.push((b) => b.delete(doc(db, 'education', d.id)));
      }
    });

    // 5. Media library
    const nextMediaIds = new Set<string>();
    for (const asset of snapshot.media) {
      if (!asset.url || asset.url.length > 740000) continue;
      const normalized = serializeMediaAsset(asset);
      nextMediaIds.add(normalized.id);
      ops.push((b) => b.set(doc(db, 'media', normalized.id), normalized.payload));
    }
    existingMediaSnap.docs.forEach((d) => {
      if (!nextMediaIds.has(d.id)) {
        ops.push((b) => b.delete(doc(db, 'media', d.id)));
      }
    });

    // 6. Migration marker
    if (options?.markMigrated) {
      ops.push((b) =>
        b.set(doc(db, 'portfolioMeta', 'migration'), {
          source: 'supabase-portfolio-state',
          migratedAt: new Date().toISOString(),
          projectCount: snapshot.projects.length,
          experienceCount: snapshot.experience.length,
          educationCount: snapshot.education.length,
          mediaCount: nextMediaIds.size,
          updatedAt: serverTimestamp()
        })
      );
    }

    // Commit in batches of <= 400 operations
    for (let i = 0; i < ops.length; i += 400) {
      const batch = writeBatch(db);
      const chunk = ops.slice(i, i + 400);
      chunk.forEach((apply) => apply(batch));
      await batch.commit().catch((err) =>
        handleFirestoreError(err, OperationType.WRITE, 'portfolio_batch')
      );
    }

    return { success: true };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to save portfolio to Firebase Firestore.'
    };
  }
}

export function subscribeToPortfolioFirestore(
  onUpdate: (partial: Partial<PortfolioSnapshot>) => void,
  onListenerError?: (message: string) => void
): () => void {
  const reportListenerError = (error: unknown, path: string) => {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`Firestore listener notice (${path}):`, message);
    onListenerError?.(message);
  };

  const unsubSettings = onSnapshot(
    doc(db, 'siteSettings', 'primary'),
    (snap) => {
      if (snap.exists()) {
        onUpdate({ settings: normalizeDocData<SiteSettings>(snap.data()) });
      }
    },
    (error) => reportListenerError(error, 'siteSettings/primary')
  );

  const unsubProjects = onSnapshot(
    collection(db, 'projects'),
    (snap) => {
      const list = snap.docs
        .map((d) => normalizeDocData<Project>(d.data()))
        .sort((a, b) => (a.order ?? a.displayOrder ?? 999) - (b.order ?? b.displayOrder ?? 999));
      if (list.length > 0) onUpdate({ projects: list });
    },
    (error) => reportListenerError(error, 'projects')
  );

  const unsubExperience = onSnapshot(
    collection(db, 'experience'),
    (snap) => {
      const list = snap.docs
        .map((d) => normalizeDocData<ExperienceItem>(d.data()))
        .sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
      if (list.length > 0) onUpdate({ experience: list });
    },
    (error) => reportListenerError(error, 'experience')
  );

  const unsubEducation = onSnapshot(
    collection(db, 'education'),
    (snap) => {
      const list = snap.docs
        .map((d) => normalizeDocData<EducationItem>(d.data()))
        .sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
      if (list.length > 0) onUpdate({ education: list });
    },
    (error) => reportListenerError(error, 'education')
  );

  const unsubMedia = onSnapshot(
    collection(db, 'media'),
    (snap) => {
      const list = snap.docs
        .map((d) => normalizeDocData<MediaAsset>(d.data()))
        .sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime());
      onUpdate({ media: list });
    },
    (error) => reportListenerError(error, 'media')
  );

  return () => {
    unsubSettings();
    unsubProjects();
    unsubExperience();
    unsubEducation();
    unsubMedia();
  };
}

export async function uploadMediaToFirebase(
  file: File
): Promise<{ url: string | null; error?: string }> {
  const extension = file.name.split('.').pop()?.toLowerCase() || '';
  const contentType = file.type || (extension === 'pdf' ? 'application/pdf' : '');
  const allowedTypes = new Set([
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'image/avif',
    'video/mp4',
    'video/webm',
    'application/pdf'
  ]);
  if (!allowedTypes.has(contentType)) {
    return { url: null, error: 'Choose a JPG, PNG, WebP, GIF, AVIF, MP4, WebM, or PDF file.' };
  }
  if (file.size > 50 * 1024 * 1024) {
    return { url: null, error: 'Files must be 50 MB or smaller.' };
  }

  if (storage) {
    try {
      const fileExt =
        file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';
      const fileName = `${crypto.randomUUID()}.${fileExt}`;
      const storageRef = ref(storage, `portfolio-media/uploads/${fileName}`);
      await uploadBytes(storageRef, file, {
        contentType,
        cacheControl: 'public, max-age=31536000'
      });
      const url = await getDownloadURL(storageRef);
      return { url };
    } catch (storageErr) {
      console.warn('Firebase Storage upload fallback check:', storageErr);
    }
  }

  // Fallback for images when Firebase Storage bucket rules are unavailable
  if (contentType.startsWith('image/')) {
    const rawDataUrl = await fileToDataUrl(file);
    if (rawDataUrl && rawDataUrl.length <= 220000) {
      return { url: rawDataUrl };
    }
    if (rawDataUrl) {
      const compressed = await compressThumbnailDataUrl(rawDataUrl, 1200, 0.78);
      if (compressed && compressed.length <= 700000) {
        return { url: compressed };
      }
    }
    return {
      url: null,
      error: 'Image is too large for inline Firestore fallback. Enable Firebase Storage rules or use a smaller image.'
    };
  }

  if (contentType === 'application/pdf' && file.size <= 400000) {
    const rawDataUrl = await fileToDataUrl(file);
    if (rawDataUrl && rawDataUrl.length <= 580000) {
      return { url: rawDataUrl };
    }
  }

  return {
    url: null,
    error: 'Firebase Storage is not enabled for large files yet. Enable Storage rules in Firebase Console or provide an external URL.'
  };
}

export function extractFirebaseStoragePathFromUrl(url?: string | null): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed.includes('firebasestorage.googleapis.com')) return null;
  try {
    const parsed = new URL(trimmed);
    const match = parsed.pathname.match(/\/o\/(.+)$/);
    if (!match || !match[1]) return null;
    return decodeURIComponent(match[1]);
  } catch {
    return null;
  }
}

export async function deleteMediaFromFirebase(
  urls: string | string[]
): Promise<{ deletedPaths: string[]; failedPaths: string[]; error?: string }> {
  const list = Array.isArray(urls) ? urls : [urls];
  const paths = Array.from(
    new Set(
      list
        .map((url) => extractFirebaseStoragePathFromUrl(url))
        .filter((path): path is string => Boolean(path))
    )
  );

  if (paths.length === 0 || !storage) {
    return { deletedPaths: [], failedPaths: [] };
  }

  const deletedPaths: string[] = [];
  const failedPaths: string[] = [];

  await Promise.all(
    paths.map(async (path) => {
      try {
        await deleteObject(ref(storage, path));
        deletedPaths.push(path);
      } catch {
        failedPaths.push(path);
      }
    })
  );

  return { deletedPaths, failedPaths };
}

export async function upsertVisitorSessionInFirestore(
  session: VisitorLog,
  hasCreatedDoc: boolean
): Promise<boolean> {
  const sessionId = sanitizeDocId(session.sessionId, 'sess');
  const docRef = doc(db, 'visitorLogs', sessionId);

  const boundedPages = (session.pagesVisited || []).slice(-50).map((p) => ({
    path: truncate(p.path || '/', 300, '/'),
    label: truncate(p.label || 'Page', 120, 'Page'),
    visitedAt: truncate(p.visitedAt || session.visitedAt, 64)
  }));

  const boundedActivities = (session.activities || []).slice(-100).map((a) => ({
    type: a.type || 'click',
    action: truncate(a.action || 'Action', 120, 'Action'),
    ...(a.detail ? { detail: truncate(a.detail, 140) } : {}),
    pagePath: truncate(a.pagePath || '/', 300, '/'),
    at: truncate(a.at || session.lastActiveAt, 64)
  }));

  const createPayload = {
    id: sessionId,
    sessionId,
    ipAddress: truncate(session.ipAddress || 'Unavailable', 100, 'Unavailable'),
    browserName: truncate(session.browserName || 'Unknown', 120, 'Unknown'),
    osName: truncate(session.osName || 'Unknown', 120, 'Unknown'),
    deviceType: truncate(session.deviceType || 'Desktop', 60, 'Desktop'),
    pagePath: truncate(session.pagePath || '/', 300, '/'),
    pagesVisited: boundedPages,
    activities: boundedActivities,
    timezone: truncate(session.timezone || 'UTC', 120, 'UTC'),
    referrer: truncate(session.referrer || '', 500),
    visitedAt: truncate(session.visitedAt || new Date().toISOString(), 64),
    lastActiveAt: truncate(session.lastActiveAt || new Date().toISOString(), 64),
    serverVisitedAt: serverTimestamp(),
    serverLastActiveAt: serverTimestamp()
  };

  if (!hasCreatedDoc) {
    try {
      await setDoc(docRef, createPayload);
      return true;
    } catch (err) {
      console.warn('Visitor log create notice:', err);
      return false;
    }
  }

  try {
    await updateDoc(docRef, {
      ipAddress: createPayload.ipAddress,
      pagePath: createPayload.pagePath,
      pagesVisited: createPayload.pagesVisited,
      activities: createPayload.activities,
      lastActiveAt: createPayload.lastActiveAt,
      serverLastActiveAt: serverTimestamp()
    });
    return true;
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === 'not-found') {
      try {
        await setDoc(docRef, createPayload);
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }
}

export async function fetchVisitorLogsFromFirestore(limitCount = 150): Promise<{
  logs: VisitorLog[];
  error?: string;
}> {
  try {
    const snap = await getDocs(collection(db, 'visitorLogs')).catch((err) =>
      handleFirestoreError(err, OperationType.LIST, 'visitorLogs')
    );

    const logs: VisitorLog[] = snap.docs
      .map((d) => {
        const raw = stripUndefinedDeep(d.data());
        return {
          id: String(raw.id || d.id),
          sessionId: String(raw.sessionId || d.id),
          ipAddress: String(raw.ipAddress || 'Unavailable'),
          browserName: String(raw.browserName || 'Unknown'),
          osName: String(raw.osName || 'Unknown'),
          deviceType: String(raw.deviceType || 'Desktop'),
          pagePath: String(raw.pagePath || '/'),
          pagesVisited: Array.isArray(raw.pagesVisited) ? raw.pagesVisited : [],
          activities: Array.isArray(raw.activities) ? raw.activities : [],
          timezone: String(raw.timezone || 'UTC'),
          referrer: String(raw.referrer || ''),
          visitedAt: String(raw.visitedAt || new Date().toISOString()),
          lastActiveAt: String(raw.lastActiveAt || raw.visitedAt || new Date().toISOString())
        } as VisitorLog;
      })
      .sort((a, b) => new Date(b.lastActiveAt).getTime() - new Date(a.lastActiveAt).getTime())
      .slice(0, limitCount);

    return { logs };
  } catch (error) {
    return {
      logs: [],
      error: error instanceof Error ? error.message : 'Failed to load visitor logs from Firestore.'
    };
  }
}

export async function clearVisitorLogsInFirestore(): Promise<{ success: boolean; error?: string }> {
  try {
    const snap = await getDocs(collection(db, 'visitorLogs')).catch((err) =>
      handleFirestoreError(err, OperationType.LIST, 'visitorLogs')
    );
    const docs = snap.docs;
    for (let i = 0; i < docs.length; i += 400) {
      const batch = writeBatch(db);
      docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
      await batch.commit().catch((err) =>
        handleFirestoreError(err, OperationType.DELETE, 'visitorLogs')
      );
    }
    return { success: true };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to clear visitor logs.'
    };
  }
}
