import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  User
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import {
  SiteSettings,
  Project,
  ExperienceItem,
  EducationItem,
  MediaAsset,
  AboutCertificate
} from '../types';
import {
  initialSiteSettings,
  initialProjects,
  initialExperience,
  initialEducation,
  initialMediaAssets
} from '../data/initialData';
import { normalizeProjectSections } from '../utils/caseStudyUtils';
import { safeStorage } from '../utils/storage';
import {
  auth,
  db,
  FIREBASE_DATABASE_ID,
  FIREBASE_PROJECT_ID,
  isAdminEmail,
  isBootstrappedAdminUser
} from '../firebase';
import {
  deleteMediaFromFirebase,
  fetchPortfolioFromFirestore,
  PortfolioSnapshot,
  saveFullPortfolioToFirestore,
  subscribeToPortfolioFirestore
} from '../utils/firebaseService';
import {
  claimStudioAdmin,
  deleteMediaFromStudioServer,
  fetchPortfolioFromStudioServer,
  fetchStudioAuthStatus,
  fetchStudioSession,
  loginStudioAdmin,
  logoutStudioAdmin,
  savePortfolioToStudioServer,
  setStudioAuthToken,
  StudioAuthMode
} from '../utils/studioServerService';
import {
  collectPortfolioMediaUrls,
  collectProjectMediaUrls,
  isManagedUploadUrl,
  stripMediaUrlsFromPortfolio
} from '../utils/mediaLifecycle';

export type SettingMediaField = 'profileImage' | 'aboutVideo' | 'resumeUrl' | 'seoOgImage';

interface PortfolioContextType {
  settings: SiteSettings;
  projects: Project[];
  experience: ExperienceItem[];
  education: EducationItem[];
  media: MediaAsset[];
  isAdmin: boolean;
  adminUser: string | null;
  authReady: boolean;
  isFirebaseConnected: boolean;
  isMigratedToFirebase: boolean;
  firebaseProjectId: string;
  firebaseDatabaseId: string;
  cloudSaveStatus: 'idle' | 'unsaved' | 'saving' | 'saved' | 'error';
  cloudSaveError: string | null;
  syncAllToFirebase: (options?: { markMigrated?: boolean }) => Promise<{
    success: boolean;
    count: number;
    message: string;
  }>;
  seedMigratedDataToFirebase: () => Promise<{ success: boolean; message: string }>;
  saveProjectsNow: (
    nextProjects: Project[],
    extraRemovedUrls?: string[]
  ) => Promise<{ success: boolean; deletedMediaCount?: number; error?: string }>;
  studioAuthMode: StudioAuthMode;
  pendingVerificationEmail: string | null;
  claimAdminPassword: (
    email: string,
    password: string
  ) => Promise<{ success: boolean; error?: string }>;
  loginWithEmailPassword: (
    email: string,
    password: string
  ) => Promise<{
    success: boolean;
    claimRequired?: boolean;
    needsVerification?: boolean;
    error?: string;
  }>;
  registerAdminWithEmailPassword: (
    email: string,
    password: string
  ) => Promise<{
    success: boolean;
    needsVerification?: boolean;
    providerDisabled?: boolean;
    error?: string;
  }>;
  resendVerificationEmail: () => Promise<{ success: boolean; error?: string }>;
  refreshAdminVerification: () => Promise<{ verified: boolean; error?: string }>;
  sendAdminPasswordReset: (
    email: string
  ) => Promise<{ success: boolean; providerDisabled?: boolean; error?: string }>;
  logout: () => Promise<void>;
  updateSettings: (newSettings: Partial<SiteSettings>) => void;
  replaceSettingMedia: (
    field: SettingMediaField,
    newUrl: string,
    newAsset?: { name: string; mimeType: string; size: number }
  ) => Promise<{ success: boolean; deletedPrevious: boolean; error?: string }>;
  addProject: (project: Partial<Project>) => Project;
  updateProject: (id: string, updates: Partial<Project>) => void;
  deleteProject: (id: string) => Promise<{
    success: boolean;
    deletedMediaCount: number;
    error?: string;
  }>;
  duplicateProject: (id: string) => Project | null;
  reorderProjects: (orderedIds: string[]) => void;
  toggleProjectStatus: (id: string) => void;
  deleteAllProjects: () => Promise<{
    success: boolean;
    deletedMediaCount: number;
    error?: string;
  }>;
  addExperience: (item: Omit<ExperienceItem, 'id'>) => void;
  updateExperience: (id: string, updates: Partial<ExperienceItem>) => void;
  updateExperienceCertificates: (
    expId: string,
    nextCertificates: AboutCertificate[],
    newlyAddedAssets?: MediaAsset[]
  ) => Promise<{ success: boolean; deletedMediaCount: number; error?: string }>;
  deleteExperience: (id: string) => Promise<{
    success: boolean;
    deletedMediaCount: number;
    error?: string;
  }>;
  addEducation: (item: Omit<EducationItem, 'id'>) => void;
  updateEducation: (id: string, updates: Partial<EducationItem>) => void;
  deleteEducation: (id: string) => void;
  addMedia: (name: string, url: string, mimeType: string, size: number) => MediaAsset;
  saveResumeUpload: (
    url: string,
    name: string,
    size: number
  ) => Promise<{ success: boolean; deletedPrevious?: boolean; error?: string }>;
  deleteMedia: (id: string) => Promise<{ success: boolean; deletedUrl?: string; error?: string }>;
  discardMediaUrls: (urls: string[]) => Promise<{ deletedCount: number; error?: string }>;
  resetToDefaults: () => void;
}

const STORAGE_KEYS = {
  SETTINGS: 'yc_portfolio_settings_v7',
  PROJECTS: 'yc_portfolio_projects_v8',
  EXPERIENCE: 'yc_portfolio_experience_v3',
  EDUCATION: 'yc_portfolio_education_v2',
  MEDIA: 'yc_portfolio_media_v3',
  AUTH: 'yc_portfolio_admin_auth'
};

const sanitizeLegacyMediaUrls = <T,>(input: T): T => {
  if (!input) return input;
  try {
    const str = JSON.stringify(input)
      .replace(/Design System Component Spec\s*#?\d*/gi, '')
      .replace(/Component Spec/gi, '')
      .replace(/og-rizka-portfolio\.jpg/g, 'og-portfolio.jpg')
      .replace(
        /https:\/\/ubxglngpsqyrplzxyciw\.supabase\.co\/storage\/v1\/object\/public\/portfolio-media\/uploads\//g,
        '/assets/migrated/'
      )
      .replace(/\/assets\/media\/home-media-04-f775f2921176\.webp/g, '/assets/media/somtu-cover.webp')
      .replace(/\/assets\/media\/home-media-02-c6ea6ce61d01\.webp/g, '/assets/media/somtu-design-system.webp')
      .replace(/\/assets\/media\/home-media-03-d6c887bed8af\.webp/g, '/assets/media/somtu-mobile-screens.webp')
      .replace(/\/assets\/media\/home-media-05-aa658763e66a\.webp/g, '/assets/media/somtu-architecture.webp')
      .replace(/\/assets\/media\/home-media-11-2c67061de865\.webp/g, '/assets/media/vedic-sewa-platform.webp')
      .replace(/\/assets\/media\/home-media-12-049c2eb75443\.webp/g, '/assets/media/vedic-sewa-tokens.webp')
      .replace(/\/assets\/media\/home-media-01-a8072a2c986d\.png/g, '/assets/media/vedic-sewa-cover.png');
    return JSON.parse(str);
  } catch {
    return input;
  }
};

const PortfolioContext = createContext<PortfolioContextType | undefined>(undefined);

const mergeSiteSettings = (saved: Partial<SiteSettings> | undefined): SiteSettings => ({
  ...initialSiteSettings,
  ...(saved || {}),
  siteCopy: { ...initialSiteSettings.siteCopy, ...(saved?.siteCopy || {}) },
  homeSections: { ...initialSiteSettings.homeSections, ...(saved?.homeSections || {}) },
  homeSectionOrder: Array.isArray(saved?.homeSectionOrder)
    ? saved.homeSectionOrder
    : initialSiteSettings.homeSectionOrder,
  aboutSections: { ...initialSiteSettings.aboutSections, ...(saved?.aboutSections || {}) },
  aboutSectionOrder: Array.isArray(saved?.aboutSectionOrder)
    ? saved.aboutSectionOrder
    : initialSiteSettings.aboutSectionOrder,
  seo: { ...initialSiteSettings.seo, ...(saved?.seo || {}) }
});

async function checkIsAdminUser(user: User | null): Promise<boolean> {
  if (!user) return false;
  if (isBootstrappedAdminUser(user)) return true;
  try {
    const adminDoc = await getDoc(doc(db, 'admins', user.uid));
    return adminDoc.exists();
  } catch {
    return false;
  }
}

export const PortfolioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<SiteSettings>(() => {
    try {
      const stored = safeStorage.getItem(STORAGE_KEYS.SETTINGS);
      if (stored) {
        return mergeSiteSettings(sanitizeLegacyMediaUrls(JSON.parse(stored)));
      }
      return initialSiteSettings;
    } catch {
      return initialSiteSettings;
    }
  });

  const [projects, setProjects] = useState<Project[]>(() => {
    try {
      const stored = safeStorage.getItem(STORAGE_KEYS.PROJECTS);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return sanitizeLegacyMediaUrls(parsed);
        }
      }
      return initialProjects;
    } catch {
      return initialProjects;
    }
  });

  const [experience, setExperience] = useState<ExperienceItem[]>(() => {
    try {
      const stored = safeStorage.getItem(STORAGE_KEYS.EXPERIENCE);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return sanitizeLegacyMediaUrls(parsed);
        }
      }
      return initialExperience;
    } catch {
      return initialExperience;
    }
  });

  const [education, setEducation] = useState<EducationItem[]>(() => {
    try {
      const stored = safeStorage.getItem(STORAGE_KEYS.EDUCATION);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return sanitizeLegacyMediaUrls(parsed);
        }
      }
      return initialEducation;
    } catch {
      return initialEducation;
    }
  });

  const [media, setMedia] = useState<MediaAsset[]>(() => {
    try {
      const stored = safeStorage.getItem(STORAGE_KEYS.MEDIA);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return sanitizeLegacyMediaUrls(parsed);
        }
      }
      return initialMediaAssets;
    } catch {
      return initialMediaAssets;
    }
  });

  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [adminUser, setAdminUser] = useState<string | null>(null);
  const [studioAuthMode, setStudioAuthMode] = useState<StudioAuthMode>('loading');
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string | null>(null);
  const [authSyncNonce, setAuthSyncNonce] = useState<number>(0);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [isFirebaseConnected, setIsFirebaseConnected] = useState<boolean>(false);
  const [isMigratedToFirebase, setIsMigratedToFirebase] = useState<boolean>(false);
  const [cloudSaveStatus, setCloudSaveStatus] = useState<
    'idle' | 'unsaved' | 'saving' | 'saved' | 'error'
  >('idle');
  const [cloudSaveError, setCloudSaveError] = useState<string | null>(null);

  const studioTokenRef = useRef<string | null>(null);
  const firebaseAdminRef = useRef<boolean>(false);
  const serverPersistedRef = useRef<boolean>(false);
  const hasUnsavedChanges = useRef(false);
  const localChangeVersion = useRef(0);
  const autoMigrationAttempted = useRef(false);
  const stateRef = useRef<PortfolioSnapshot>({
    settings,
    projects,
    experience,
    education,
    media
  });
  stateRef.current = { settings, projects, experience, education, media };

  const markUnsavedChanges = () => {
    localChangeVersion.current += 1;
    if (hasUnsavedChanges.current) return;
    hasUnsavedChanges.current = true;
    setCloudSaveStatus((current) => (current === 'saving' ? current : 'unsaved'));
    setCloudSaveError(null);
  };

  const persistSnapshotNow = async (
    nextSnapshot: PortfolioSnapshot,
    options?: { markMigrated?: boolean }
  ): Promise<{ success: boolean; error?: string }> => {
    markUnsavedChanges();
    stateRef.current = nextSnapshot;
    setSettings(nextSnapshot.settings);
    setProjects(nextSnapshot.projects);
    setExperience(nextSnapshot.experience);
    setEducation(nextSnapshot.education);
    setMedia(nextSnapshot.media);

    try {
      safeStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(nextSnapshot.settings));
      safeStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(nextSnapshot.projects));
      safeStorage.setItem(STORAGE_KEYS.EXPERIENCE, JSON.stringify(nextSnapshot.experience));
      safeStorage.setItem(STORAGE_KEYS.EDUCATION, JSON.stringify(nextSnapshot.education));
      safeStorage.setItem(STORAGE_KEYS.MEDIA, JSON.stringify(nextSnapshot.media));
    } catch (e) {
      console.warn('Local storage write warning:', e);
    }

    if (!isAdmin) {
      setCloudSaveStatus('saved');
      return { success: true };
    }

    const versionAtSave = localChangeVersion.current;
    setCloudSaveStatus('saving');
    setCloudSaveError(null);

    try {
      let savedSomewhere = false;
      let lastError: string | undefined;

      if (studioTokenRef.current) {
        const serverRes = await savePortfolioToStudioServer(nextSnapshot, studioTokenRef.current);
        if (serverRes.success) {
          savedSomewhere = true;
          serverPersistedRef.current = true;
        } else {
          lastError = serverRes.error;
        }
      }

      if (firebaseAdminRef.current) {
        const result = await saveFullPortfolioToFirestore(nextSnapshot, options);
        if (result.success) {
          savedSomewhere = true;
          setIsFirebaseConnected(true);
          if (options?.markMigrated) setIsMigratedToFirebase(true);
        } else if (!savedSomewhere) {
          lastError = result.error;
        }
      }

      if (!savedSomewhere) {
        setCloudSaveStatus('error');
        setCloudSaveError(lastError || 'Could not save portfolio changes.');
        return { success: false, error: lastError || 'Could not save portfolio changes.' };
      }

      if (versionAtSave === localChangeVersion.current) {
        hasUnsavedChanges.current = false;
        setCloudSaveStatus('saved');
      } else {
        setCloudSaveStatus('unsaved');
      }
      return { success: true };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Could not save portfolio changes.';
      setCloudSaveStatus('error');
      setCloudSaveError(message);
      return { success: false, error: message };
    }
  };

  const cleanupUnreferencedMedia = async (
    candidateUrls: string[],
    nextState: PortfolioSnapshot
  ): Promise<{ nextMedia: MediaAsset[]; deletedCount: number; storageError?: string }> => {
    const referenced = collectPortfolioMediaUrls({
      settings: nextState.settings,
      projects: nextState.projects,
      experience: nextState.experience
    });

    const removable = Array.from(
      new Set(candidateUrls.map((u) => (typeof u === 'string' ? u.trim() : '')).filter(Boolean))
    ).filter((url) => isManagedUploadUrl(url) && !referenced.has(url));

    if (removable.length === 0) {
      return { nextMedia: nextState.media, deletedCount: 0 };
    }

    let storageError: string | undefined;
    if (studioTokenRef.current) {
      const serverDel = await deleteMediaFromStudioServer(removable, studioTokenRef.current);
      if (serverDel.error) storageError = serverDel.error;
    }
    if (firebaseAdminRef.current) {
      const fbDel = await deleteMediaFromFirebase(removable);
      if (fbDel.error && !storageError) storageError = fbDel.error;
    }

    const removableSet = new Set(removable);
    const nextMedia = nextState.media.filter((asset) => !removableSet.has(asset.url.trim()));

    return {
      nextMedia,
      deletedCount: removable.length,
      storageError
    };
  };

  // Persist to localStorage for instant rendering
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        safeStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
      } catch (e) {
        console.warn('Storage sync error:', e);
      }
    }, 150);
    return () => window.clearTimeout(timer);
  }, [settings]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        safeStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(projects));
      } catch (e) {
        console.warn('Storage sync error:', e);
      }
    }, 150);
    return () => window.clearTimeout(timer);
  }, [projects]);

  useEffect(() => {
    const timer = window.setTimeout(
      () => safeStorage.setItem(STORAGE_KEYS.EXPERIENCE, JSON.stringify(experience)),
      150
    );
    return () => window.clearTimeout(timer);
  }, [experience]);

  useEffect(() => {
    const timer = window.setTimeout(
      () => safeStorage.setItem(STORAGE_KEYS.EDUCATION, JSON.stringify(education)),
      150
    );
    return () => window.clearTimeout(timer);
  }, [education]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        safeStorage.setItem(STORAGE_KEYS.MEDIA, JSON.stringify(media));
      } catch (e) {
        console.warn('Storage sync error:', e);
      }
    }, 150);
    return () => window.clearTimeout(timer);
  }, [media]);

  // Studio Server auth status, session restoration & initial state hydration
  useEffect(() => {
    let active = true;
    const initStudioServer = async () => {
      const [status, session] = await Promise.all([
        fetchStudioAuthStatus(),
        fetchStudioSession()
      ]);
      if (!active) return;

      setStudioAuthMode(status ? status.mode : 'claimed');

      let activeToken = studioTokenRef.current;
      if (session.authenticated && session.token) {
        studioTokenRef.current = session.token;
        activeToken = session.token;
        setPendingVerificationEmail(null);
        setIsAdmin(true);
        setAdminUser(session.email || 'Admin');
        safeStorage.setItem(STORAGE_KEYS.AUTH, 'true');
        setAuthReady(true);
      }

      const serverSnap = await fetchPortfolioFromStudioServer(activeToken);
      if (!active || !serverSnap || hasUnsavedChanges.current) return;
      if (serverSnap.persisted) {
        serverPersistedRef.current = true;
        if (serverSnap.settings && Object.keys(serverSnap.settings).length > 0) {
          setSettings(mergeSiteSettings(sanitizeLegacyMediaUrls(serverSnap.settings)));
        }
        if (serverSnap.projects && serverSnap.projects.length > 0) {
          setProjects(sanitizeLegacyMediaUrls(serverSnap.projects));
        }
        if (serverSnap.experience && serverSnap.experience.length > 0) {
          setExperience(sanitizeLegacyMediaUrls(serverSnap.experience));
        }
        if (serverSnap.education && serverSnap.education.length > 0) {
          setEducation(sanitizeLegacyMediaUrls(serverSnap.education));
        }
        if (serverSnap.media) {
          setMedia(sanitizeLegacyMediaUrls(serverSnap.media));
        }
        setCloudSaveStatus('saved');
        setCloudSaveError(null);
      }
    };

    void initStudioServer();
    return () => {
      active = false;
    };
  }, []);

  // Firebase Auth listener + Firestore load + admin-only realtime subscription
  useEffect(() => {
    let active = true;
    let unsubscribeSnapshot: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (!active) return;

      if (unsubscribeSnapshot) {
        unsubscribeSnapshot();
        unsubscribeSnapshot = null;
      }

      const firebaseAdmin = await checkIsAdminUser(user);
      if (!active) return;

      firebaseAdminRef.current = firebaseAdmin;
      const effectiveAdmin = firebaseAdmin || Boolean(studioTokenRef.current);
      setIsAdmin(effectiveAdmin);
      if (firebaseAdmin) {
        setAdminUser(user?.email || 'Admin');
        setPendingVerificationEmail(null);
        safeStorage.setItem(STORAGE_KEYS.AUTH, 'true');
      } else if (!studioTokenRef.current) {
        setAdminUser(null);
        if (user && !user.emailVerified && isAdminEmail(user.email)) {
          setPendingVerificationEmail(user.email || null);
        } else {
          setPendingVerificationEmail(null);
        }
        safeStorage.removeItem(STORAGE_KEYS.AUTH);
      }
      setAuthReady(true);

      const loadRes = await fetchPortfolioFromFirestore(firebaseAdmin);
      if (!active) return;

      setIsFirebaseConnected(loadRes.connected);
      setIsMigratedToFirebase(loadRes.isMigrated);

      if (loadRes.error) {
        console.warn('Firestore load notice:', loadRes.error);
        setCloudSaveStatus(serverPersistedRef.current ? 'saved' : 'error');
        setCloudSaveError(serverPersistedRef.current ? null : loadRes.error);
      } else if (loadRes.hasRemoteData && loadRes.snapshot && !serverPersistedRef.current) {
        const snap = loadRes.snapshot;
        if (snap.settings) setSettings(mergeSiteSettings(sanitizeLegacyMediaUrls(snap.settings)));
        if (snap.projects && snap.projects.length > 0) {
          setProjects(sanitizeLegacyMediaUrls(snap.projects));
        }
        if (snap.experience && snap.experience.length > 0) {
          setExperience(sanitizeLegacyMediaUrls(snap.experience));
        }
        if (snap.education && snap.education.length > 0) {
          setEducation(sanitizeLegacyMediaUrls(snap.education));
        }
        if (snap.media) {
          setMedia(sanitizeLegacyMediaUrls(snap.media));
        }
        hasUnsavedChanges.current = false;
        setCloudSaveStatus('saved');
        setCloudSaveError(null);
      } else {
        setCloudSaveStatus(serverPersistedRef.current ? 'saved' : 'idle');
        setCloudSaveError(null);
      }

      // Auto-migrate Supabase data to Firebase Firestore on first authenticated Firebase admin session
      const admin = firebaseAdmin;
      if (
        admin &&
        loadRes.connected &&
        (!loadRes.hasRemoteData || !loadRes.isMigrated) &&
        !autoMigrationAttempted.current
      ) {
        autoMigrationAttempted.current = true;
        setCloudSaveStatus('saving');
        const migrationSnapshot: PortfolioSnapshot = {
          settings: loadRes.snapshot?.settings
            ? mergeSiteSettings(loadRes.snapshot.settings)
            : stateRef.current.settings,
          projects:
            loadRes.snapshot?.projects && loadRes.snapshot.projects.length > 0
              ? loadRes.snapshot.projects
              : stateRef.current.projects,
          experience:
            loadRes.snapshot?.experience && loadRes.snapshot.experience.length > 0
              ? loadRes.snapshot.experience
              : stateRef.current.experience,
          education:
            loadRes.snapshot?.education && loadRes.snapshot.education.length > 0
              ? loadRes.snapshot.education
              : stateRef.current.education,
          media:
            loadRes.snapshot?.media && loadRes.snapshot.media.length > 0
              ? loadRes.snapshot.media
              : stateRef.current.media
        };
        const seedRes = await saveFullPortfolioToFirestore(migrationSnapshot, {
          markMigrated: true
        });
        if (!active) return;
        if (seedRes.success) {
          setIsMigratedToFirebase(true);
          setCloudSaveStatus('saved');
          setCloudSaveError(null);
        } else {
          setCloudSaveStatus('error');
          setCloudSaveError(seedRes.error || 'Auto-migration failed.');
        }
      }

      // Only attach live onSnapshot listeners when auth is ready and user is authenticated admin
      if (admin && loadRes.connected) {
        unsubscribeSnapshot = subscribeToPortfolioFirestore((partial) => {
          if (!active || hasUnsavedChanges.current) return;
          if (partial.settings) setSettings(mergeSiteSettings(partial.settings));
          if (partial.projects) setProjects(partial.projects);
          if (partial.experience) setExperience(partial.experience);
          if (partial.education) setEducation(partial.education);
          if (partial.media) setMedia(partial.media);
        });
      }
    });

    return () => {
      active = false;
      unsubscribeAuth();
      if (unsubscribeSnapshot) unsubscribeSnapshot();
    };
  }, [authSyncNonce]);

  const syncAllToFirebase = useCallback(
    async (options?: { markMigrated?: boolean }): Promise<{
      success: boolean;
      count: number;
      message: string;
    }> => {
      if (!isAdmin) {
        return {
          success: false,
          count: 0,
          message: 'Sign in as Portfolio Admin before saving portfolio changes.'
        };
      }

      const versionAtSave = localChangeVersion.current;
      try {
        setCloudSaveStatus('saving');
        setCloudSaveError(null);
        const snapshot: PortfolioSnapshot = {
          settings,
          projects,
          experience,
          education,
          media
        };

        let savedSomewhere = false;
        let savedToFirestore = false;
        let lastError: string | undefined;

        if (studioTokenRef.current) {
          const serverRes = await savePortfolioToStudioServer(snapshot, studioTokenRef.current);
          if (serverRes.success) {
            savedSomewhere = true;
            serverPersistedRef.current = true;
          } else {
            lastError = serverRes.error;
          }
        }

        if (firebaseAdminRef.current) {
          const res = await saveFullPortfolioToFirestore(snapshot, options);
          if (res.success) {
            savedSomewhere = true;
            savedToFirestore = true;
            setIsFirebaseConnected(true);
            if (options?.markMigrated) setIsMigratedToFirebase(true);
          } else if (!savedSomewhere) {
            lastError = res.error || 'Firestore save failed.';
          }
        }

        if (!savedSomewhere) {
          throw new Error(lastError || 'Portfolio save failed.');
        }

        if (versionAtSave === localChangeVersion.current) {
          hasUnsavedChanges.current = false;
          setCloudSaveStatus('saved');
        } else {
          setCloudSaveStatus('unsaved');
        }
        return {
          success: true,
          count: projects.length,
          message: savedToFirestore
            ? `Portfolio saved (${projects.length} projects synced to Studio server & Firebase Firestore).`
            : `Portfolio saved (${projects.length} projects synced to Studio server).`
        };
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        if (versionAtSave === localChangeVersion.current) {
          setCloudSaveStatus('error');
          setCloudSaveError(message);
        } else {
          setCloudSaveStatus('unsaved');
        }
        return {
          success: false,
          count: 0,
          message: `Sync failed: ${message}`
        };
      }
    },
    [isAdmin, settings, projects, experience, education, media]
  );

  const seedMigratedDataToFirebase = useCallback(async (): Promise<{
    success: boolean;
    message: string;
  }> => {
    if (!isAdmin) {
      return {
        success: false,
        message: 'Sign in as Portfolio Admin to push migrated data.'
      };
    }
    const migrated: PortfolioSnapshot = {
      settings: initialSiteSettings,
      projects: initialProjects,
      experience: initialExperience,
      education: initialEducation,
      media: initialMediaAssets
    };
    const res = await persistSnapshotNow(migrated, { markMigrated: true });
    if (res.success) {
      return {
        success: true,
        message: `Synced ${initialProjects.length} projects, ${initialExperience.length} experience, ${initialEducation.length} education, and ${initialMediaAssets.length} media assets.`
      };
    }
    return {
      success: false,
      message: res.error || 'Migration sync failed.'
    };
  }, [isAdmin]);

  const saveProjectsNow = async (
    nextProjects: Project[],
    extraRemovedUrls: string[] = []
  ): Promise<{ success: boolean; deletedMediaCount?: number; error?: string }> => {
    const current = stateRef.current;
    const previousUrls = new Set<string>(extraRemovedUrls);
    current.projects.forEach((p) => {
      collectProjectMediaUrls(p).forEach((url) => previousUrls.add(url));
    });

    const draftSnapshot: PortfolioSnapshot = {
      ...current,
      projects: nextProjects
    };
    const cleanup = await cleanupUnreferencedMedia(Array.from(previousUrls), draftSnapshot);
    const finalSnapshot: PortfolioSnapshot = {
      ...draftSnapshot,
      media: cleanup.nextMedia
    };

    const persistRes = await persistSnapshotNow(finalSnapshot);
    return {
      success: persistRes.success,
      deletedMediaCount: cleanup.deletedCount,
      error: cleanup.storageError || persistRes.error
    };
  };

  const isProviderDisabledError = (error: unknown): boolean => {
    const errObj = error as { code?: string; message?: string };
    const code = errObj?.code || '';
    const msg = errObj?.message || '';
    return (
      code === 'auth/operation-not-allowed' ||
      code === 'auth/admin-restricted-operation' ||
      msg.includes('PASSWORD_LOGIN_DISABLED') ||
      msg.includes('OPERATION_NOT_ALLOWED')
    );
  };

  const applyServerSnapshotAfterAuth = async (token: string) => {
    const serverSnap = await fetchPortfolioFromStudioServer(token);
    if (!serverSnap || !serverSnap.persisted) return;
    serverPersistedRef.current = true;
    if (serverSnap.settings && Object.keys(serverSnap.settings).length > 0) {
      setSettings(mergeSiteSettings(sanitizeLegacyMediaUrls(serverSnap.settings)));
    }
    if (serverSnap.projects && serverSnap.projects.length > 0) {
      setProjects(sanitizeLegacyMediaUrls(serverSnap.projects));
    }
    if (serverSnap.experience && serverSnap.experience.length > 0) {
      setExperience(sanitizeLegacyMediaUrls(serverSnap.experience));
    }
    if (serverSnap.education && serverSnap.education.length > 0) {
      setEducation(sanitizeLegacyMediaUrls(serverSnap.education));
    }
    if (serverSnap.media) {
      setMedia(sanitizeLegacyMediaUrls(serverSnap.media));
    }
    hasUnsavedChanges.current = false;
    setCloudSaveStatus('saved');
    setCloudSaveError(null);
  };

  const claimAdminPassword = async (
    email: string,
    password: string
  ): Promise<{ success: boolean; error?: string }> => {
    const normalizedEmail = email.trim().toLowerCase();
    const res = await claimStudioAdmin(normalizedEmail, password);
    if (!res.success || !res.token) {
      if (res.alreadyConfigured) {
        const status = await fetchStudioAuthStatus();
        setStudioAuthMode(status ? status.mode : 'claimed');
        return loginWithEmailPassword(normalizedEmail, password);
      }
      return { success: false, error: res.error || 'Could not set admin password.' };
    }

    studioTokenRef.current = res.token;
    setStudioAuthMode('claimed');
    setPendingVerificationEmail(null);
    setIsAdmin(true);
    setAdminUser(res.email || normalizedEmail);
    safeStorage.setItem(STORAGE_KEYS.AUTH, 'true');
    await applyServerSnapshotAfterAuth(res.token);
    return { success: true };
  };

  const loginWithEmailPassword = async (
    email: string,
    password: string
  ): Promise<{
    success: boolean;
    claimRequired?: boolean;
    needsVerification?: boolean;
    error?: string;
  }> => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !password) {
      return { success: false, error: 'Enter both your email address and password.' };
    }

    // Primary authentication against Studio Server (works without Firebase Email/Password provider)
    const serverAuth = await loginStudioAdmin(normalizedEmail, password);
    if (serverAuth.success && serverAuth.token) {
      studioTokenRef.current = serverAuth.token;
      setPendingVerificationEmail(null);
      setIsAdmin(true);
      setAdminUser(serverAuth.email || normalizedEmail);
      safeStorage.setItem(STORAGE_KEYS.AUTH, 'true');
      await applyServerSnapshotAfterAuth(serverAuth.token);
      return { success: true };
    }

    if (serverAuth.claimRequired) {
      setStudioAuthMode('claim_required');
      return {
        success: false,
        claimRequired: true,
        error: serverAuth.error
      };
    }

    // Fallback to Firebase Auth if server route is unavailable (e.g. pure static hosting)
    if (serverAuth.error === 'Unable to reach the portfolio server.') {
      try {
        const cred = await signInWithEmailAndPassword(auth, normalizedEmail, password);
        const allowed = await checkIsAdminUser(cred.user);
        if (allowed) {
          firebaseAdminRef.current = true;
          setPendingVerificationEmail(null);
          return { success: true };
        }
        if (!cred.user.emailVerified && isAdminEmail(cred.user.email)) {
          setPendingVerificationEmail(cred.user.email || normalizedEmail);
          return {
            success: false,
            needsVerification: true,
            error: 'Verify your email address via the link sent to your inbox to unlock the admin studio.'
          };
        }
        await signOut(auth);
        return {
          success: false,
          error: `Account (${cred.user?.email || normalizedEmail}) is not authorized as a portfolio administrator.`
        };
      } catch {
        return { success: false, error: 'Unable to sign in. Check your email and password.' };
      }
    }

    void fetchStudioAuthStatus().then((status) => {
      if (status) setStudioAuthMode(status.mode);
    });

    return {
      success: false,
      error: serverAuth.error || 'Invalid admin email or password.'
    };
  };

  const registerAdminWithEmailPassword = async (
    email: string,
    password: string
  ): Promise<{
    success: boolean;
    needsVerification?: boolean;
    providerDisabled?: boolean;
    error?: string;
  }> => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      return { success: false, error: 'Enter your authorized admin email address.' };
    }
    if (!isAdminEmail(normalizedEmail)) {
      return {
        success: false,
        error: 'Only authorized portfolio administrator email addresses can create an admin login.'
      };
    }
    if (password.length < 8) {
      return { success: false, error: 'Choose a password with at least 8 characters.' };
    }

    try {
      const cred = await createUserWithEmailAndPassword(auth, normalizedEmail, password);
      try {
        await sendEmailVerification(cred.user);
      } catch {
        // User can resend verification from the pending screen
      }
      setPendingVerificationEmail(cred.user.email || normalizedEmail);
      return { success: false, needsVerification: true };
    } catch (error) {
      if (isProviderDisabledError(error)) {
        return {
          success: false,
          providerDisabled: true,
          error:
            'Email/Password sign-in is disabled on this Firebase project. Enable the Email/Password provider in Firebase Console first.'
        };
      }
      const code = (error as { code?: string })?.code;
      if (code === 'auth/email-already-in-use') {
        return {
          success: false,
          error:
            'An account with this email already exists. Switch to Sign In, or click "Forgot or set password?" to set a password via email.'
        };
      }
      if (code === 'auth/weak-password') {
        return { success: false, error: 'Password is too weak. Use at least 8 characters.' };
      }
      const message = error instanceof Error ? error.message : 'Could not create admin login.';
      return { success: false, error: message };
    }
  };

  const resendVerificationEmail = async (): Promise<{ success: boolean; error?: string }> => {
    const current = auth.currentUser;
    if (!current) {
      return { success: false, error: 'Sign in first to send a verification email.' };
    }
    try {
      await sendEmailVerification(current);
      return { success: true };
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (code === 'auth/too-many-requests') {
        return {
          success: false,
          error: 'Verification email was sent recently. Check your inbox or wait a minute.'
        };
      }
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to send verification email.'
      };
    }
  };

  const refreshAdminVerification = async (): Promise<{ verified: boolean; error?: string }> => {
    const current = auth.currentUser;
    if (!current) {
      return { verified: false, error: 'No active admin session. Please sign in again.' };
    }
    try {
      await current.reload();
      await current.getIdToken(true);
      const allowed = await checkIsAdminUser(current);
      if (allowed) {
        setIsAdmin(true);
        setAdminUser(current.email || 'Admin');
        setPendingVerificationEmail(null);
        safeStorage.setItem(STORAGE_KEYS.AUTH, 'true');
        setAuthSyncNonce((n) => n + 1);
        return { verified: true };
      }
      return {
        verified: false,
        error: 'Email is not verified yet. Open the verification link in your inbox, then try again.'
      };
    } catch (error) {
      return {
        verified: false,
        error: error instanceof Error ? error.message : 'Failed to refresh verification status.'
      };
    }
  };

  const sendAdminPasswordReset = async (
    email: string
  ): Promise<{ success: boolean; providerDisabled?: boolean; error?: string }> => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      return { success: false, error: 'Enter your admin email address first.' };
    }
    if (!isAdminEmail(normalizedEmail)) {
      return {
        success: false,
        error: 'Only authorized portfolio administrator email addresses can reset access here.'
      };
    }
    try {
      await sendPasswordResetEmail(auth, normalizedEmail);
      return { success: true };
    } catch (error) {
      if (isProviderDisabledError(error)) {
        return {
          success: false,
          providerDisabled: true,
          error:
            'Email/Password sign-in is disabled on this Firebase project. Enable the Email/Password provider in Firebase Console first.'
        };
      }
      const code = (error as { code?: string })?.code;
      if (code === 'auth/user-not-found') {
        return {
          success: false,
          error: 'No account exists for this email yet. Switch to "Create Login" to set your password.'
        };
      }
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to send password reset email.'
      };
    }
  };

  const logout = async () => {
    await logoutStudioAdmin();
    try {
      await signOut(auth);
    } catch {
      // Ignore signOut errors
    }
    studioTokenRef.current = null;
    firebaseAdminRef.current = false;
    setStudioAuthToken(null);
    setCloudSaveStatus('idle');
    setCloudSaveError(null);
    setPendingVerificationEmail(null);
    setIsAdmin(false);
    setAdminUser(null);
    safeStorage.removeItem(STORAGE_KEYS.AUTH);
  };

  const updateSettings = (newSettings: Partial<SiteSettings>) => {
    markUnsavedChanges();
    setSettings((prev) => ({
      ...prev,
      ...newSettings,
      seo: {
        ...prev.seo,
        ...(newSettings.seo || {})
      }
    }));
  };

  const addProject = (projectData: Partial<Project>): Project => {
    markUnsavedChanges();
    const slug = (projectData.slug || projectData.title || `proj-${Date.now()}`)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)+/g, '');

    const id = slug || `proj-${Date.now()}`;
    const newOrder = projectData.order || projects.length + 1;

    const newProj: Project = {
      id,
      title: projectData.title || 'Untitled Project',
      slug,
      shortSummary:
        projectData.shortSummary ||
        projectData.heroSubtitle ||
        'A case study on designing modern product experiences.',
      heroSubtitle:
        projectData.heroSubtitle ||
        projectData.shortSummary ||
        'A case study on designing modern product experiences.',
      introduction:
        projectData.introduction ||
        projectData.summary ||
        'Overview of this product design project.',
      summary:
        projectData.summary ||
        projectData.introduction ||
        'Overview of this product design project.',
      category: projectData.category || 'product',
      categoryLabel: projectData.categoryLabel || 'Case Study',
      mediaNote: projectData.mediaNote || 'UI/UX & Product Design',
      coverImage: projectData.coverImage || '/assets/media/somtu-cover.webp',
      heroImage: projectData.heroImage || {
        url: projectData.coverImage || '/assets/media/somtu-cover.webp',
        alt: projectData.title || 'Case study hero'
      },
      year: projectData.year || '2026',
      order: newOrder,
      displayOrder: newOrder,
      status: projectData.status || 'published',
      featured: projectData.featured !== undefined ? projectData.featured : true,
      route: `/${slug}`,
      role: projectData.role || 'UI/UX & Product Designer',
      duration: projectData.duration || '1 Month',
      deliverables: projectData.deliverables || [
        'Interactive Figma prototype and flows',
        'Reusable design system and component variants',
        'Desktop (1440 px) and mobile (428 px) responsive layouts',
        'Design reference documentation'
      ],
      deliverableGroups: projectData.deliverableGroups,
      figmaUrl: projectData.figmaUrl || 'https://www.figma.com',
      figmaButtonText: projectData.figmaButtonText || 'View Figma File',
      showFigmaButton:
        projectData.showFigmaButton !== undefined ? projectData.showFigmaButton : true,
      externalProjectUrl: projectData.externalProjectUrl || '',
      showExternalProjectButton:
        projectData.showExternalProjectButton !== undefined
          ? projectData.showExternalProjectButton
          : true,
      sections:
        projectData.sections ||
        normalizeProjectSections({
          ...projectData,
          id,
          title: projectData.title || 'Untitled Project',
          slug,
          summary: projectData.summary || '',
          category: 'product',
          categoryLabel: 'Case Study',
          coverImage: '',
          year: '2026',
          order: newOrder,
          status: 'published',
          featured: true,
          route: `/${slug}`
        } as Project),
      seo: projectData.seo || {
        title: `${projectData.title || 'Project'} — Yogendra Chaudhary`,
        description: projectData.shortSummary || 'UI/UX Case Study',
        image: projectData.coverImage || '/og-portfolio.jpg'
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    setProjects((prev) => [...prev, newProj]);
    return newProj;
  };

  const updateProject = (id: string, updates: Partial<Project>) => {
    markUnsavedChanges();
    setProjects((prev) =>
      prev.map((p) => {
        if (p.id === id) {
          const updated: Project = {
            ...p,
            ...updates,
            updatedAt: new Date().toISOString()
          };
          if (updates.slug && updates.slug !== p.slug) {
            updated.route = `/${updates.slug}`;
          }
          return updated;
        }
        return p;
      })
    );
  };

  const deleteProject = async (
    id: string
  ): Promise<{ success: boolean; deletedMediaCount: number; error?: string }> => {
    const current = stateRef.current;
    const target = current.projects.find((p) => p.id === id);
    const candidateUrls = target ? Array.from(collectProjectMediaUrls(target)) : [];
    const nextProjects = current.projects.filter((p) => p.id !== id);
    const draftSnapshot: PortfolioSnapshot = { ...current, projects: nextProjects };
    const cleanup = await cleanupUnreferencedMedia(candidateUrls, draftSnapshot);
    const persistRes = await persistSnapshotNow({ ...draftSnapshot, media: cleanup.nextMedia });
    return {
      success: persistRes.success,
      deletedMediaCount: cleanup.deletedCount,
      error: cleanup.storageError || persistRes.error
    };
  };

  const duplicateProject = (id: string): Project | null => {
    const source = projects.find((p) => p.id === id);
    if (!source) return null;

    const dupTitle = `${source.title} (Copy)`;
    const dupSlug = `${source.slug}-copy-${Date.now().toString().slice(-4)}`;
    const duplicateData: Partial<Project> = {
      ...source,
      id: dupSlug,
      title: dupTitle,
      slug: dupSlug,
      order: projects.length + 1,
      displayOrder: projects.length + 1,
      status: 'draft',
      route: `/${dupSlug}`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    return addProject(duplicateData);
  };

  const reorderProjects = (orderedIds: string[]) => {
    markUnsavedChanges();
    setProjects((prev) => {
      const map = new Map(prev.map((p) => [p.id, p]));
      const reordered: Project[] = [];
      orderedIds.forEach((pid, idx) => {
        const item = map.get(pid);
        if (item) {
          reordered.push({ ...item, order: idx + 1, displayOrder: idx + 1 });
          map.delete(pid);
        }
      });
      map.forEach((item) => {
        reordered.push(item);
      });
      return reordered;
    });
  };

  const toggleProjectStatus = (id: string) => {
    const item = projects.find((p) => p.id === id);
    if (!item) return;
    const newStatus: 'published' | 'draft' = item.status === 'published' ? 'draft' : 'published';
    updateProject(id, { status: newStatus });
  };

  const deleteAllProjects = async (): Promise<{
    success: boolean;
    deletedMediaCount: number;
    error?: string;
  }> => {
    const current = stateRef.current;
    const candidateUrls: string[] = [];
    current.projects.forEach((p) => {
      collectProjectMediaUrls(p).forEach((url) => candidateUrls.push(url));
    });
    const draftSnapshot: PortfolioSnapshot = { ...current, projects: [] };
    const cleanup = await cleanupUnreferencedMedia(candidateUrls, draftSnapshot);
    const persistRes = await persistSnapshotNow({ ...draftSnapshot, media: cleanup.nextMedia });
    return {
      success: persistRes.success,
      deletedMediaCount: cleanup.deletedCount,
      error: cleanup.storageError || persistRes.error
    };
  };

  const addExperience = (item: Omit<ExperienceItem, 'id'>) => {
    markUnsavedChanges();
    const newItem: ExperienceItem = {
      ...item,
      id: `exp-${Date.now()}`
    };
    const nextExperience = [...stateRef.current.experience, newItem];
    stateRef.current = { ...stateRef.current, experience: nextExperience };
    setExperience(nextExperience);
  };

  const updateExperience = (id: string, updates: Partial<ExperienceItem>) => {
    markUnsavedChanges();
    const nextExperience = stateRef.current.experience.map((e) =>
      e.id === id ? { ...e, ...updates } : e
    );
    stateRef.current = { ...stateRef.current, experience: nextExperience };
    setExperience(nextExperience);
  };

  const updateExperienceCertificates = async (
    expId: string,
    nextCertificates: AboutCertificate[],
    newlyAddedAssets: MediaAsset[] = []
  ): Promise<{ success: boolean; deletedMediaCount: number; error?: string }> => {
    const current = stateRef.current;
    const targetExp = current.experience.find((entry) => entry.id === expId);
    const legacyCertificates = current.settings.certificates ?? [];
    const legacyOwner =
      current.experience.find((entry) => entry.visible) ?? current.experience[0];

    const previousUrls = new Set<string>();
    (targetExp?.certificates || []).forEach((cert) => cert.url && previousUrls.add(cert.url));
    if (legacyCertificates.length && legacyOwner?.id === expId) {
      legacyCertificates.forEach((cert) => cert.url && previousUrls.add(cert.url));
    }

    let nextSettings = current.settings;
    let nextExperience = current.experience;
    if (legacyCertificates.length && legacyOwner) {
      if (legacyOwner.id !== expId) {
        nextExperience = nextExperience.map((entry) =>
          entry.id === legacyOwner.id
            ? { ...entry, certificates: entry.certificates ?? legacyCertificates }
            : entry
        );
      }
      nextSettings = { ...current.settings, certificates: undefined };
    }
    nextExperience = nextExperience.map((entry) =>
      entry.id === expId ? { ...entry, certificates: nextCertificates } : entry
    );

    const nextMedia = [
      ...newlyAddedAssets,
      ...current.media.filter(
        (m) => !newlyAddedAssets.some((n) => n.id === m.id || n.url === m.url)
      )
    ];
    const draftSnapshot: PortfolioSnapshot = {
      ...current,
      settings: nextSettings,
      experience: nextExperience,
      media: nextMedia
    };

    const nextCertUrlSet = new Set(nextCertificates.map((c) => c.url.trim()));
    const removedUrls = Array.from(previousUrls).filter((u) => !nextCertUrlSet.has(u.trim()));

    const cleanup = await cleanupUnreferencedMedia(removedUrls, draftSnapshot);
    const persistRes = await persistSnapshotNow({ ...draftSnapshot, media: cleanup.nextMedia });
    return {
      success: persistRes.success,
      deletedMediaCount: cleanup.deletedCount,
      error: cleanup.storageError || persistRes.error
    };
  };

  const deleteExperience = async (
    id: string
  ): Promise<{ success: boolean; deletedMediaCount: number; error?: string }> => {
    const current = stateRef.current;
    const target = current.experience.find((e) => e.id === id);
    const certUrls = (target?.certificates || []).map((c) => c.url).filter(Boolean);
    const nextExperience = current.experience.filter((e) => e.id !== id);
    const draftSnapshot: PortfolioSnapshot = { ...current, experience: nextExperience };
    const cleanup = await cleanupUnreferencedMedia(certUrls, draftSnapshot);
    const persistRes = await persistSnapshotNow({ ...draftSnapshot, media: cleanup.nextMedia });
    return {
      success: persistRes.success,
      deletedMediaCount: cleanup.deletedCount,
      error: cleanup.storageError || persistRes.error
    };
  };

  const addEducation = (item: Omit<EducationItem, 'id'>) => {
    markUnsavedChanges();
    const newItem: EducationItem = {
      ...item,
      id: `edu-${Date.now()}`
    };
    const nextEducation = [...stateRef.current.education, newItem];
    stateRef.current = { ...stateRef.current, education: nextEducation };
    setEducation(nextEducation);
  };

  const updateEducation = (id: string, updates: Partial<EducationItem>) => {
    markUnsavedChanges();
    const nextEducation = stateRef.current.education.map((e) =>
      e.id === id ? { ...e, ...updates } : e
    );
    stateRef.current = { ...stateRef.current, education: nextEducation };
    setEducation(nextEducation);
  };

  const deleteEducation = (id: string) => {
    markUnsavedChanges();
    const nextEducation = stateRef.current.education.filter((e) => e.id !== id);
    stateRef.current = { ...stateRef.current, education: nextEducation };
    setEducation(nextEducation);
  };

  const addMedia = (name: string, url: string, mimeType: string, size: number): MediaAsset => {
    markUnsavedChanges();
    const newAsset: MediaAsset = {
      id: `media-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name,
      url,
      mimeType,
      size,
      uploadedAt: new Date().toISOString()
    };
    const nextMedia = [newAsset, ...stateRef.current.media.filter((asset) => asset.url !== url)];
    stateRef.current = { ...stateRef.current, media: nextMedia };
    setMedia(nextMedia);
    return newAsset;
  };

  const replaceSettingMedia = async (
    field: SettingMediaField,
    newUrl: string,
    newAsset?: { name: string; mimeType: string; size: number }
  ): Promise<{ success: boolean; deletedPrevious: boolean; error?: string }> => {
    const current = stateRef.current;
    let previousUrl = '';
    let nextSettings: SiteSettings = current.settings;

    if (field === 'profileImage') {
      previousUrl = current.settings.profileImage || '';
      nextSettings = { ...current.settings, profileImage: newUrl };
    } else if (field === 'aboutVideo') {
      previousUrl = current.settings.aboutVideo || '';
      nextSettings = { ...current.settings, aboutVideo: newUrl };
    } else if (field === 'resumeUrl') {
      previousUrl = current.settings.resumeUrl || '';
      nextSettings = { ...current.settings, resumeUrl: newUrl };
    } else if (field === 'seoOgImage') {
      previousUrl = current.settings.seo?.ogImage || '';
      nextSettings = {
        ...current.settings,
        seo: { ...current.settings.seo, ogImage: newUrl }
      };
    }

    let nextMedia = current.media;
    if (newAsset && newUrl) {
      const created: MediaAsset = {
        id: `media-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name: newAsset.name,
        url: newUrl,
        mimeType: newAsset.mimeType,
        size: newAsset.size,
        uploadedAt: new Date().toISOString()
      };
      nextMedia = [created, ...current.media.filter((asset) => asset.url !== newUrl)];
    }

    const draftSnapshot: PortfolioSnapshot = {
      ...current,
      settings: nextSettings,
      media: nextMedia
    };

    const candidateUrls =
      previousUrl && previousUrl.trim() !== newUrl.trim() ? [previousUrl] : [];
    const cleanup = await cleanupUnreferencedMedia(candidateUrls, draftSnapshot);
    const persistRes = await persistSnapshotNow({ ...draftSnapshot, media: cleanup.nextMedia });

    return {
      success: persistRes.success,
      deletedPrevious: cleanup.deletedCount > 0,
      error: cleanup.storageError || persistRes.error
    };
  };

  const saveResumeUpload = async (
    url: string,
    name: string,
    size: number
  ): Promise<{ success: boolean; deletedPrevious?: boolean; error?: string }> => {
    if (!isAdmin) {
      return { success: false, error: 'Sign in as Portfolio Admin before replacing the resume.' };
    }
    return replaceSettingMedia('resumeUrl', url, {
      name,
      mimeType: 'application/pdf',
      size
    });
  };

  const deleteMedia = async (
    id: string
  ): Promise<{ success: boolean; deletedUrl?: string; error?: string }> => {
    const current = stateRef.current;
    const target = current.media.find((asset) => asset.id === id);
    if (!target) {
      return { success: false, error: 'Media asset not found.' };
    }

    const targetUrl = target.url.trim();
    const nextMedia = current.media.filter((asset) => asset.id !== id);
    const otherAssetSharesUrl = nextMedia.some((asset) => asset.url.trim() === targetUrl);

    let storageError: string | undefined;
    let unlinked = {
      settings: current.settings,
      projects: current.projects,
      experience: current.experience
    };

    if (!otherAssetSharesUrl && targetUrl) {
      if (studioTokenRef.current) {
        const serverDel = await deleteMediaFromStudioServer([targetUrl], studioTokenRef.current);
        if (serverDel.error) storageError = serverDel.error;
      }
      if (firebaseAdminRef.current) {
        const storageRes = await deleteMediaFromFirebase([targetUrl]);
        if (storageRes.error && !storageError) storageError = storageRes.error;
      }
      unlinked = stripMediaUrlsFromPortfolio(
        new Set([targetUrl]),
        unlinked,
        { resumeUrl: initialSiteSettings.resumeUrl, profileImage: '' }
      );
    }

    const persistRes = await persistSnapshotNow({
      ...current,
      ...unlinked,
      media: nextMedia
    });

    return {
      success: persistRes.success,
      deletedUrl: targetUrl,
      error: storageError || persistRes.error
    };
  };

  const discardMediaUrls = async (
    urls: string[]
  ): Promise<{ deletedCount: number; error?: string }> => {
    const normalized = Array.from(
      new Set(urls.map((u) => (typeof u === 'string' ? u.trim() : '')).filter(Boolean))
    );
    if (normalized.length === 0) return { deletedCount: 0 };

    const current = stateRef.current;
    const cleanup = await cleanupUnreferencedMedia(normalized, current);
    if (cleanup.deletedCount === 0) {
      return { deletedCount: 0 };
    }

    const persistRes = await persistSnapshotNow({
      ...current,
      media: cleanup.nextMedia
    });
    return {
      deletedCount: cleanup.deletedCount,
      error: cleanup.storageError || persistRes.error
    };
  };

  const resetToDefaults = () => {
    markUnsavedChanges();
    setSettings(initialSiteSettings);
    setProjects(initialProjects);
    setExperience(initialExperience);
    setEducation(initialEducation);
    setMedia(initialMediaAssets);
    safeStorage.removeItem(STORAGE_KEYS.SETTINGS);
    safeStorage.removeItem(STORAGE_KEYS.PROJECTS);
    safeStorage.removeItem(STORAGE_KEYS.EXPERIENCE);
    safeStorage.removeItem(STORAGE_KEYS.EDUCATION);
    safeStorage.removeItem(STORAGE_KEYS.MEDIA);
  };

  return (
    <PortfolioContext.Provider
      value={{
        settings,
        projects,
        experience,
        education,
        media,
        isAdmin,
        adminUser,
        authReady,
        isFirebaseConnected,
        isMigratedToFirebase,
        firebaseProjectId: FIREBASE_PROJECT_ID,
        firebaseDatabaseId: FIREBASE_DATABASE_ID,
        cloudSaveStatus,
        cloudSaveError,
        syncAllToFirebase,
        seedMigratedDataToFirebase,
        saveProjectsNow,
        studioAuthMode,
        pendingVerificationEmail,
        claimAdminPassword,
        loginWithEmailPassword,
        registerAdminWithEmailPassword,
        resendVerificationEmail,
        refreshAdminVerification,
        sendAdminPasswordReset,
        logout,
        updateSettings,
        replaceSettingMedia,
        addProject,
        updateProject,
        deleteProject,
        duplicateProject,
        reorderProjects,
        toggleProjectStatus,
        deleteAllProjects,
        addExperience,
        updateExperience,
        updateExperienceCertificates,
        deleteExperience,
        addEducation,
        updateEducation,
        deleteEducation,
        addMedia,
        saveResumeUpload,
        deleteMedia,
        discardMediaUrls,
        resetToDefaults
      }}
    >
      {children}
    </PortfolioContext.Provider>
  );
};

export const usePortfolio = () => {
  const context = useContext(PortfolioContext);
  if (!context) {
    throw new Error('usePortfolio must be used within a PortfolioProvider');
  }
  return context;
};
