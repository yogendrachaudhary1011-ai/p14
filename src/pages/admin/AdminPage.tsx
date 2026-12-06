import React, { lazy, Suspense, useState } from 'react';
import { ChevronRight, ExternalLink, LockKeyhole, ShieldCheck } from 'lucide-react';
import { usePortfolio } from '../../context/PortfolioContext';
import './admin.css';

const AdminWorkspace = lazy(() =>
  import('./AdminWorkspace').then((m) => ({ default: m.AdminWorkspace }))
);

interface AdminPageProps {
  onNavigate: (path: string) => void;
}

const WorkspaceFallback: React.FC = () => (
  <div
    className="min-h-screen bg-[#0b0c10] text-zinc-300 flex flex-col items-center justify-center gap-3 p-6"
    aria-busy="true"
    aria-label="Loading workspace"
  >
    <div className="w-6 h-6 border-2 border-white/15 border-t-[#f37021] rounded-full animate-spin" />
    <span className="text-xs font-mono tracking-wider uppercase text-zinc-400">
      Loading studio workspace…
    </span>
  </div>
);

export const AdminPage: React.FC<AdminPageProps> = ({ onNavigate }) => {
  const { isAdmin, loginWithGoogle } = usePortfolio();
  const [loginError, setLoginError] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const isEmbeddedFrame =
    typeof window !== 'undefined' &&
    (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();

  const handleGoogleSignIn = async () => {
    if (isLoggingIn) return;
    setLoginError('');
    setIsLoggingIn(true);
    try {
      const result = await loginWithGoogle();
      if (result.success) {
        setLoginError('');
      } else {
        setLoginError(result.error || 'Unable to sign in with Google.');
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  if (isAdmin) {
    return (
      <Suspense fallback={<WorkspaceFallback />}>
        <AdminWorkspace onNavigate={onNavigate} />
      </Suspense>
    );
  }

  return (
    <div id="loginView">
      <div className="admin-login-art" aria-hidden="true">
        <div className="admin-orbit" />
        <div className="admin-orbit-two" />
        <div className="admin-login-note">
          <span className="admin-note-dot" />
          <span>PORTFOLIO STUDIO CMS</span>
          <span style={{ marginLeft: 'auto', color: '#64748b' }}>v2.4</span>
        </div>

        <div className="admin-art-copy">
          <span>DESIGNER WORKSPACE</span>
          <strong>
            Curate, edit &amp;
            <br />
            publish your craft.
          </strong>
          <p>
            An intentional workspace built for managing case studies, career timelines, and design deliverables with
            live cloud database synchronization.
          </p>
        </div>
      </div>

      <div className="admin-login-panel">
        <div className="admin-login-brand">
          <span className="admin-brand-mark">yc.</span>
          <div>
            <span className="font-bold tracking-wider text-white">YOGENDRA CHAUDHARY</span>
            <small className="block text-[10px] text-zinc-500 font-mono tracking-widest mt-0.5">CONTENT STUDIO</small>
          </div>
        </div>

        <div className="admin-login-card">
          <div className="admin-eyebrow mb-2">
            <LockKeyhole size={14} /> PRIVATE WORKSPACE
          </div>
          <h1>
            Sign in<span>.</span>
          </h1>
          <p className="admin-login-intro">
            Continue with an authorized Google account to open the studio.
          </p>

          {loginError && <div className="admin-login-error">{loginError}</div>}

          <div className="admin-login-form">
            <button
              id="google-signin-btn"
              type="button"
              disabled={isLoggingIn}
              onClick={() => void handleGoogleSignIn()}
              className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-white hover:bg-zinc-100 !text-[#0b0c10] text-sm font-semibold flex items-center justify-center gap-3 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed shadow-sm"
            >
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              <span>{isLoggingIn ? 'Signing in with Google…' : 'Continue with Google'}</span>
            </button>

            <p className="text-[11px] text-zinc-500 text-center pt-1">
              Authorized Google accounts only
            </p>

            {isEmbeddedFrame && (
              <a
                href={typeof window !== 'undefined' ? window.location.href : '#'}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2 px-3 rounded-lg border border-white/10 bg-white/[0.03] hover:bg-white/[0.07] !text-zinc-300 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
              >
                <ExternalLink size={13} />
                <span>Open studio in new tab if pop-up is blocked</span>
              </a>
            )}
          </div>

          <div className="admin-login-footer">
            <button onClick={() => onNavigate('/')} className="admin-back-link cursor-pointer">
              <ChevronRight size={15} style={{ transform: 'rotate(180deg)' }} /> Back to live portfolio
            </button>
          </div>
        </div>

        <div className="admin-login-bottom">
          <ShieldCheck size={14} className="text-emerald-500" />
          <span>Private admin studio access</span>
        </div>
      </div>
    </div>
  );
};
