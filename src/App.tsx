import { useEffect, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { RegistrationSummary } from './components/RegistrationSummary';
import { RegistrationWizard } from './components/RegistrationWizard';
import { StudentHeader } from './components/StudentHeader';
import { TrackingView } from './components/TrackingView';
import { AdminPortal } from './components/admin/AdminPortal';
import { DEFAULT_SETTINGS } from './config/defaults';
import { fetchPlatformSettings } from './lib/mzakService';
import type {
  AppRoute,
  PlatformSettings,
  ReceiptRecord,
  RegistrationRecord,
} from './types';
import { parseRouteFromLocation } from './utils/mzak';

function MzakApp() {
  const [route, setRoute] = useState<AppRoute>(() => {
    const parsed = parseRouteFromLocation(window.location.pathname, window.location.search);
    if (parsed.view === 'admin') return { view: 'admin' };
    if (parsed.view === 'track') return { view: 'track', code: parsed.code };
    return { view: 'register' };
  });
  const [settings, setSettings] = useState<PlatformSettings>(DEFAULT_SETTINGS);
  const [submitted, setSubmitted] = useState<{
    registration: RegistrationRecord;
    receipt: ReceiptRecord;
  } | null>(null);

  useEffect(() => {
    let active = true;
    fetchPlatformSettings()
      .then((loaded) => {
        if (active) setSettings(loaded);
      })
      .catch(() => {
        // Keep default settings if offline
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    document.title = `${settings.platformName} — Inscriptions aux cours de renforcement`;
  }, [settings.platformName]);

  useEffect(() => {
    const onPopState = () => {
      const parsed = parseRouteFromLocation(window.location.pathname, window.location.search);
      if (parsed.view === 'admin') setRoute({ view: 'admin' });
      else if (parsed.view === 'track') setRoute({ view: 'track', code: parsed.code });
      else setRoute({ view: 'register' });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = (next: AppRoute) => {
    let nextUrl = '/';
    if (next.view === 'admin') nextUrl = '/admin';
    else if (next.view === 'track') {
      nextUrl = next.code
        ? `/?suivi=${encodeURIComponent(next.code)}`
        : '/suivi';
    }
    window.history.pushState({}, '', nextUrl);
    setRoute(next);
    if (next.view !== 'register') {
      setSubmitted(null);
    }
    window.scrollTo({ top: 0 });
  };

  if (route.view === 'admin') {
    return (
      <AdminPortal
        settings={settings}
        onSettingsUpdated={(updated) => setSettings(updated)}
        onBackToSite={() => navigate({ view: 'register' })}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7F9]">
      <StudentHeader
        settings={settings}
        activeView={route.view}
        onNavigate={(view) => {
          if (view === 'track') navigate({ view: 'track', code: '' });
          else {
            setSubmitted(null);
            navigate({ view: 'register' });
          }
        }}
      />

      <div className="flex-1">
        {route.view === 'track' ? (
          <TrackingView
            settings={settings}
            initialCode={route.code}
            onCodeChange={(code) => {
              const nextUrl = `/?suivi=${encodeURIComponent(code)}`;
              window.history.replaceState({}, '', nextUrl);
            }}
          />
        ) : submitted ? (
          <RegistrationSummary
            settings={settings}
            registration={submitted.registration}
            receipt={submitted.receipt}
            onOpenTracking={(code) => navigate({ view: 'track', code })}
            onStartAnother={() => {
              setSubmitted(null);
              window.scrollTo({ top: 0 });
            }}
          />
        ) : (
          <RegistrationWizard
            settings={settings}
            onSubmitted={(registration, receipt) => {
              setSubmitted({ registration, receipt });
              window.scrollTo({ top: 0 });
            }}
            onGoToTrack={() => navigate({ view: 'track', code: '' })}
          />
        )}
      </div>

      <footer className="border-t border-slate-200 bg-white mt-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <p>
            © {new Date().getFullYear()} {settings.platformName} · {settings.tagline}
          </p>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => navigate({ view: 'register' })}
              className="hover:text-[#0F1E33] cursor-pointer"
            >
              Inscription
            </button>
            <button
              type="button"
              onClick={() => navigate({ view: 'track', code: '' })}
              className="hover:text-[#0F1E33] cursor-pointer"
            >
              Suivre mon dossier
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MzakApp />
    </ErrorBoundary>
  );
}
