import React, { useState, useEffect, useLayoutEffect, lazy, Suspense } from 'react';
import { usePortfolio } from './context/PortfolioContext';
import { Header } from './components/layout/Header';
import { Footer } from './components/layout/Footer';
import { HomePage } from './pages/HomePage';
import { installVisitorActivityListeners, recordVisitorPageVisit } from './utils/visitorTracking';
import { isStudioRoute } from './utils/adminRoute';

// Code-split secondary routes so the initial landing page bundle is minimal and renders instantly
const ProjectsPage = lazy(() => import('./pages/ProjectsPage').then((m) => ({ default: m.ProjectsPage })));
const AboutPage = lazy(() => import('./pages/AboutPage').then((m) => ({ default: m.AboutPage })));
const DynamicCase = lazy(() => import('./pages/case-studies/DynamicCase').then((m) => ({ default: m.DynamicCase })));
const AdminPage = lazy(() => import('./pages/admin/AdminPage').then((m) => ({ default: m.AdminPage })));

const PageFallback: React.FC<{ label?: string; fullScreen?: boolean }> = ({
  label = 'Loading page…',
  fullScreen = false
}) => (
  <div
    className={`${
      fullScreen ? 'min-h-screen bg-[#0b0c10]' : 'min-h-[40vh]'
    } flex flex-col items-center justify-center gap-3 py-16 text-zinc-400`}
    aria-busy="true"
    aria-label="Loading page"
  >
    <div className="w-6 h-6 border-2 border-white/15 border-t-[#f37021] rounded-full animate-spin" />
    <span className="text-xs font-mono tracking-wider uppercase text-zinc-400">{label}</span>
  </div>
);

export const App: React.FC = () => {
  const { projects, settings } = usePortfolio();
  const [currentPath, setCurrentPath] = useState<string>(() => {
    return window.location.pathname || '/';
  });
  const [scrollTarget, setScrollTarget] = useState(() => window.location.hash.slice(1));
  const [navigationVersion, setNavigationVersion] = useState(0);

  useLayoutEffect(() => {
    if (!scrollTarget) return;
    let cancelled = false;
    let frame = 0;
    let correctionTimer = 0;
    let attempts = 0;

    const scrollToTarget = (behavior: ScrollBehavior) => {
      const target = document.getElementById(scrollTarget);
      if (!target || target.getClientRects().length === 0) {
        if (attempts++ < 30) frame = requestAnimationFrame(() => scrollToTarget(behavior));
        return;
      }
      const headerOffset = document.getElementById('siteHeader')?.getBoundingClientRect().height || 0;
      const top = target.getBoundingClientRect().top + window.scrollY - headerOffset - 16;
      window.scrollTo({ top, behavior });
    };

    // Let the routed page paint before looking for its anchor. A few retries
    // cover slower page mounts and direct visits to /#work or /#about.
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => scrollToTarget('smooth'));
    });

    // The hero portrait and web fonts can change the height above the target
    // after the first scroll. Correct once those assets have had time to settle.
    correctionTimer = window.setTimeout(() => {
      if (cancelled) return;
      const target = document.getElementById(scrollTarget);
      if (!target || target.getClientRects().length === 0) return;
      const headerOffset = document.getElementById('siteHeader')?.getBoundingClientRect().height || 0;
      const targetTop = target.getBoundingClientRect().top;
      if (Math.abs(targetTop - headerOffset - 16) > 48) scrollToTarget('smooth');
    }, 700);

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      window.clearTimeout(correctionTimer);
    };
  }, [currentPath, navigationVersion, scrollTarget]);

  useEffect(() => {
    return installVisitorActivityListeners();
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setCurrentPath(window.location.pathname || '/');
      setScrollTarget(window.location.hash.slice(1));
      setNavigationVersion((version) => version + 1);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = (path: string) => {
    const destination = new URL(path, window.location.origin);
    const destinationPath = destination.pathname || '/';
    window.history.pushState(null, '', `${destinationPath}${destination.search}${destination.hash}`);
    setCurrentPath(destinationPath);
    const targetId = destination.hash.slice(1);
    setScrollTarget(targetId);
    setNavigationVersion((version) => version + 1);
    if (!targetId) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Robust path normalization
  const raw = currentPath.trim();
  let normalized = raw
    .replace(/\/index\.html$/i, '')
    .replace(/\.html$/i, '')
    .replace(/\/+$/, '');
  if (!normalized || normalized === '') normalized = '/';

  // Helper to find project from any path format
  const findProjectByPath = (path: string) => {
    const clean = path.replace(/\/+$/, '');
    
    // 1. Direct slug match (e.g. /somtu -> 'somtu')
    const directSlug = clean.replace(/^\//, '');
    let p = projects.find(proj => proj.slug === directSlug || proj.id === directSlug || proj.route === clean);
    if (p) return p;

    // 2. Sub-path match (e.g. /projects/somtu, /project/somtu, /case-study/somtu)
    const segments = clean.split('/').filter(Boolean);
    if (segments.length >= 1) {
      const lastSegment = segments[segments.length - 1];
      p = projects.find(proj => proj.slug === lastSegment || proj.id === lastSegment || proj.route === `/${lastSegment}`);
      if (p) return p;
    }
    return undefined;
  };

  const matchedProject = findProjectByPath(normalized);
  const isCaseStudy = !!matchedProject;
  const isAdminView = isStudioRoute(normalized);

  useEffect(() => {
    if (isAdminView) return;

    const hashSuffix = scrollTarget ? `#${scrollTarget}` : '';
    const fullRoute = `${normalized}${hashSuffix}`;

    let pageLabel = 'Home';
    if (matchedProject) {
      pageLabel = `${matchedProject.title} Case Study`;
    } else if (normalized === '/projects' || normalized === '/work') {
      pageLabel = 'All Projects';
    } else if (normalized === '/about') {
      pageLabel = 'About';
    } else if (normalized === '/' && scrollTarget === 'work') {
      pageLabel = 'Selected Work';
    } else if (normalized === '/' && scrollTarget === 'about') {
      pageLabel = 'About Section';
    } else if (normalized !== '/') {
      pageLabel = normalized.replace(/^\//, '');
    }

    void recordVisitorPageVisit(fullRoute, pageLabel);
  }, [normalized, scrollTarget, navigationVersion, matchedProject?.title, isAdminView]);

  const isKnownRoute =
    isAdminView ||
    isCaseStudy ||
    normalized === '/' ||
    normalized === '/projects' ||
    normalized === '/work' ||
    normalized === '/about';

  useEffect(() => {
    const defaultTitle = settings.seo?.title || settings.siteTitle || 'Yogendra Chaudhary — UI/UX & Product Designer Portfolio';
    const defaultDesc = settings.seo?.description || 'UI/UX and Product Designer creating clear software interfaces, reusable components, user-centered workflows, and implementation-ready product experiences.';

    let pageTitle = defaultTitle;
    let pageDescription = defaultDesc;

    if (isAdminView) {
      pageTitle = `Portfolio Studio · ${settings.brandName || 'Admin'}`;
    } else if (matchedProject) {
      pageTitle = matchedProject.seo?.title || `${matchedProject.title} — ${settings.brandName || 'Yogendra Chaudhary'}`;
      pageDescription = matchedProject.seo?.description || matchedProject.heroSubtitle || matchedProject.shortSummary || defaultDesc;
    } else if (normalized === '/projects' || normalized === '/work') {
      pageTitle = `Projects — ${settings.brandName || 'Yogendra Chaudhary'}`;
    } else if (normalized === '/about') {
      pageTitle = `About — ${settings.brandName || 'Yogendra Chaudhary'}`;
    } else if (!isKnownRoute) {
      pageTitle = `Page Not Found — ${settings.brandName || 'Yogendra Chaudhary'}`;
    }

    document.title = pageTitle;

    const setMeta = (selector: string, content: string) => {
      const el = document.querySelector<HTMLMetaElement>(selector);
      if (el) el.setAttribute('content', content);
    };

    setMeta('meta[name="description"]', pageDescription);
    setMeta('meta[property="og:title"]', pageTitle);
    setMeta('meta[property="og:description"]', pageDescription);
    setMeta('meta[name="twitter:title"]', pageTitle);
    setMeta('meta[name="twitter:description"]', pageDescription);
    setMeta(
      'meta[name="robots"]',
      isAdminView
        ? 'noindex, nofollow, noarchive'
        : 'index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1'
    );
  }, [isAdminView, isKnownRoute, matchedProject, normalized, settings.brandName, settings.seo?.description, settings.seo?.title, settings.siteTitle]);

  const renderRoute = () => {
    if (isAdminView) {
      return (
        <Suspense fallback={<PageFallback label="Loading studio…" fullScreen />}>
          <AdminPage onNavigate={navigate} />
        </Suspense>
      );
    }
    if (matchedProject) {
      return (
        <Suspense fallback={<PageFallback />}>
          <DynamicCase project={matchedProject} onNavigate={navigate} />
        </Suspense>
      );
    }
    if (normalized === '/projects' || normalized === '/work') {
      return (
        <Suspense fallback={<PageFallback />}>
          <ProjectsPage onNavigate={navigate} />
        </Suspense>
      );
    }
    if (normalized === '/about') {
      return (
        <Suspense fallback={<PageFallback />}>
          <AboutPage onNavigate={navigate} />
        </Suspense>
      );
    }
    if (!isKnownRoute) {
      return (
        <main className="min-h-[calc(100vh-148px)] flex flex-col items-center justify-center px-6 pt-32 pb-20 text-center bg-[#080808] text-[#f5f5f0]">
          <div className="w-full max-w-xl flex flex-col items-center gap-6">
            <div className="eyebrow">
              <span>404 · Page Not Found</span>
            </div>
            <h1 className="text-4xl sm:text-5xl font-bold text-[#f5f5f0] !tracking-[-0.015em] leading-[1.1]">
              This page doesn&apos;t exist.
            </h1>
            <p className="text-[#9d9d98] text-sm sm:text-base max-w-md leading-relaxed">
              The link{' '}
              <code className="font-mono text-xs sm:text-sm text-[#f5f5f0] bg-white/[0.06] border border-white/10 px-2 py-0.5 rounded-sm">
                {normalized}
              </code>{' '}
              could not be found. It may have been moved or unpublished.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => navigate('/')}
                className="px-6 py-3 bg-[#b8ff57] hover:bg-[#c8ff78] !text-[#050505] text-xs font-mono uppercase tracking-[0.08em] !font-semibold cursor-pointer transition-colors"
              >
                Back to Home
              </button>
              <button
                type="button"
                onClick={() => navigate('/projects')}
                className="px-6 py-3 bg-white/[0.03] hover:bg-white/[0.08] border border-white/15 !text-[#f5f5f0] text-xs font-mono uppercase tracking-[0.08em] font-medium cursor-pointer transition-colors"
              >
                View All Projects
              </button>
            </div>
          </div>
        </main>
      );
    }

    return <HomePage onNavigate={navigate} />;
  };

  return (
    <div className="portfolio-app">
      {!isAdminView && <Header currentPath={normalized} onNavigate={navigate} projectTheme={matchedProject?.theme} />}
      <div id="siteContent">
        {renderRoute()}
      </div>
      {!isAdminView && <Footer />}
    </div>
  );
};

