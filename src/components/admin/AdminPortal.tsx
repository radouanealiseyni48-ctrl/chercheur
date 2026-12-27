import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LayoutDashboard,
  Loader2,
  Lock,
  Menu,
  MessageCircle,
  RefreshCw,
  Settings,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import {
  fetchAdminAuthStatus,
  loginAdminStep1,
  loginAdminStep2,
  logoutAdminPasswordSession,
  setupAdminPasswords,
  setupAdminSecondaryPassword,
  type AdminPasswordSource,
} from '../../lib/adminAuthClient';
import {
  deleteRegistrationAndReceipt,
  fetchAdminRegistrations,
} from '../../lib/mzakService';
import type { PlatformSettings, RegistrationRecord } from '../../types';
import {
  MIN_ADMIN_PASSWORD_LENGTH,
  validateAdminPasswordInput,
  validateDoublePasswordPair,
} from '../../utils/adminPassword';
import { computeDashboardStats } from '../../utils/mzak';
import { BrandMark } from '../BrandMark';
import { AdminDetailModal } from './AdminDetailModal';
import { AdminInstallButton } from './AdminInstallButton';
import { AdminInvite } from './AdminInvite';
import { AdminOverview } from './AdminOverview';
import { AdminRegistrations } from './AdminRegistrations';
import { AdminSecurityPanel } from './AdminSecurityPanel';
import { AdminSettings } from './AdminSettings';
import { OfflineIndicator } from './OfflineIndicator';

interface AdminPortalProps {
  settings: PlatformSettings;
  onSettingsUpdated: (settings: PlatformSettings) => void;
  onBackToSite: () => void;
}

type AdminTab = 'overview' | 'registrations' | 'invite' | 'settings' | 'security';

export function AdminPortal({
  settings,
  onSettingsUpdated,
  onBackToSite,
}: AdminPortalProps) {
  // Both pendingToken (step 1 only) and sessionToken (full access) stay strictly in React memory
  const [statusLoading, setStatusLoading] = useState(true);
  const [primaryConfigured, setPrimaryConfigured] = useState(false);
  const [secondaryConfigured, setSecondaryConfigured] = useState(false);
  const [primarySource, setPrimarySource] = useState<AdminPasswordSource>('none');
  const [secondarySource, setSecondarySource] = useState<AdminPasswordSource>('none');

  const [pendingToken, setPendingToken] = useState('');
  const [sessionToken, setSessionToken] = useState('');

  // Form inputs
  const [password1, setPassword1] = useState('');
  const [confirmPassword1, setConfirmPassword1] = useState('');
  const [password2, setPassword2] = useState('');
  const [confirmPassword2, setConfirmPassword2] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');

  // Dashboard state
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [records, setRecords] = useState<RegistrationRecord[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [dataError, setDataError] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const loadPasswordStatus = useCallback(async () => {
    setStatusLoading(true);
    setAuthError('');
    try {
      const status = await fetchAdminAuthStatus();
      setPrimaryConfigured(status.primaryConfigured);
      setSecondaryConfigured(status.secondaryConfigured);
      setPrimarySource(status.primarySource);
      setSecondarySource(status.secondarySource);
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Impossible de contacter le serveur de sécurité.'
      );
    } finally {
      setStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPasswordStatus();
  }, [loadPasswordStatus]);

  // Attach owner-only PWA manifest exclusively while on /admin so students
  // opening "/" never receive an install prompt for M.ZAK Admin.
  useEffect(() => {
    const manifestId = 'mzak-admin-manifest';
    let link = document.getElementById(manifestId) as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement('link');
      link.id = manifestId;
      link.rel = 'manifest';
      link.href = '/admin-manifest.webmanifest';
      document.head.appendChild(link);
    }
    const appleTitle = document.querySelector('meta[name="apple-mobile-web-app-title"]');
    const previousTitle = appleTitle?.getAttribute('content') || 'M.ZAK';
    if (appleTitle) {
      appleTitle.setAttribute('content', 'M.ZAK Admin');
    }
    return () => {
      document.getElementById(manifestId)?.remove();
      if (appleTitle) {
        appleTitle.setAttribute('content', previousTitle);
      }
    };
  }, []);

  const loadRegistrations = useCallback(async (token: string, silent = false) => {
    if (!token) return;
    if (silent) setRefreshing(true);
    else setDataLoading(true);
    setDataError('');
    try {
      const list = await fetchAdminRegistrations(token);
      setRecords(list);
    } catch (err) {
      const typed = err as Error & { unauthorized?: boolean };
      if (typed.unauthorized) {
        setSessionToken('');
        setPendingToken('');
        setRecords([]);
        setSelectedId(null);
        setAuthError('Votre session a expiré. Veuillez saisir vos deux mots de passe.');
        return;
      }
      setDataError(
        typed.message || 'Impossible de charger les inscriptions pour le moment.'
      );
    } finally {
      setDataLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!sessionToken) return;
    void loadRegistrations(sessionToken, false);
    const interval = window.setInterval(() => {
      void loadRegistrations(sessionToken, true);
    }, 15000);
    return () => window.clearInterval(interval);
  }, [sessionToken, loadRegistrations]);

  const stats = useMemo(() => computeDashboardStats(records), [records]);

  const selectedRecord = useMemo(
    () => records.find((r) => r.id === selectedId) || null,
    [records, selectedId]
  );

  const clearAuthFields = () => {
    setPassword1('');
    setConfirmPassword1('');
    setPassword2('');
    setConfirmPassword2('');
    setShowPasswords(false);
  };

  const resetToStep1 = async (errorMessage = '') => {
    const prevPending = pendingToken;
    setPendingToken('');
    setPassword2('');
    setConfirmPassword2('');
    setShowPasswords(false);
    setAuthError(errorMessage);
    if (prevPending) {
      await logoutAdminPasswordSession(prevPending);
    }
  };

  const handleFullInitialSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    const check = secondaryConfigured
      ? validateAdminPasswordInput(password1, confirmPassword1)
      : validateDoublePasswordPair({
          password1,
          confirmPassword1,
          password2,
          confirmPassword2,
        });

    if (!check.ok) {
      setAuthError(check.error);
      return;
    }

    setAuthBusy(true);
    try {
      const result = await setupAdminPasswords({
        password1,
        confirmPassword1,
        password2,
        confirmPassword2,
      });
      setSessionToken(result.token);
      setPrimaryConfigured(true);
      setSecondaryConfigured(true);
      setPrimarySource(result.primarySource);
      setSecondarySource(result.secondarySource);
      clearAuthFields();
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : "Impossible d'enregistrer vos mots de passe."
      );
      await loadPasswordStatus();
    } finally {
      setAuthBusy(false);
    }
  };

  const handleStep1Submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (!password1) {
      setAuthError('Veuillez saisir le premier mot de passe.');
      return;
    }

    setAuthBusy(true);
    try {
      const result = await loginAdminStep1(password1);
      setPendingToken(result.pendingToken);
      setSecondaryConfigured(result.secondaryConfigured);
      setPrimarySource(result.primarySource);
      setSecondarySource(result.secondarySource);
      setPassword1('');
      setPassword2('');
      setConfirmPassword2('');
      setShowPasswords(false);
    } catch (err) {
      const typed = err as Error & { needsSetup?: boolean };
      if (typed.needsSetup) {
        setPrimaryConfigured(false);
        setPrimarySource('none');
      }
      setAuthError(typed.message || 'Premier mot de passe incorrect.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleStep2Login = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (!password2) {
      setAuthError('Veuillez saisir le second mot de passe.');
      return;
    }

    setAuthBusy(true);
    try {
      const result = await loginAdminStep2(pendingToken, password2);
      setPendingToken('');
      setSessionToken(result.token);
      setPrimarySource(result.primarySource);
      setSecondarySource(result.secondarySource);
      clearAuthFields();
    } catch (err) {
      const typed = err as Error & {
        restartStep1?: boolean;
        needsSecondarySetup?: boolean;
      };
      if (typed.restartStep1) {
        await resetToStep1(typed.message);
      } else if (typed.needsSecondarySetup) {
        setSecondaryConfigured(false);
        setSecondarySource('none');
        setAuthError(typed.message);
      } else {
        setAuthError(typed.message || 'Second mot de passe incorrect.');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleStep2Setup = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    const check = validateAdminPasswordInput(password2, confirmPassword2);
    if (!check.ok) {
      setAuthError(check.error);
      return;
    }

    setAuthBusy(true);
    try {
      const result = await setupAdminSecondaryPassword({
        pendingToken,
        password2,
        confirmPassword2,
      });
      setPendingToken('');
      setSessionToken(result.token);
      setSecondaryConfigured(true);
      setPrimarySource(result.primarySource);
      setSecondarySource(result.secondarySource);
      clearAuthFields();
    } catch (err) {
      const typed = err as Error & { restartStep1?: boolean };
      if (typed.restartStep1) {
        await resetToStep1(typed.message);
      } else {
        setAuthError(
          typed.message || "Impossible d'enregistrer le second mot de passe."
        );
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLock = async () => {
    const token = sessionToken;
    const pending = pendingToken;
    setSessionToken('');
    setPendingToken('');
    setRecords([]);
    setSelectedId(null);
    clearAuthFields();
    setAuthError('');
    if (token) await logoutAdminPasswordSession(token);
    if (pending) await logoutAdminPasswordSession(pending);
  };

  const handleRecordUpdated = (updated: RegistrationRecord) => {
    setRecords((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
  };

  const handleDeleteRecord = async (id: string) => {
    await deleteRegistrationAndReceipt(id, sessionToken);
    setRecords((prev) => prev.filter((r) => r.id !== id));
    if (selectedId === id) setSelectedId(null);
  };

  if (statusLoading) {
    return (
      <div className="min-h-screen bg-[#F6F7F9] flex items-center justify-center p-6">
        <div className="flex items-center gap-2.5 text-sm text-slate-600">
          <Loader2 className="h-5 w-5 animate-spin text-[#1D4ED8]" aria-hidden="true" />
          Chargement de l&apos;espace administrateur...
        </div>
      </div>
    );
  }

  // Double password authentication gate (no account login required)
  if (!sessionToken) {
    const isInitialSetup = !primaryConfigured;
    const isStep2 = primaryConfigured && Boolean(pendingToken);
    const isStep2Setup = isStep2 && !secondaryConfigured;

    return (
      <div className="min-h-screen bg-[#F6F7F9] flex flex-col items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-7 sm:p-8 animate-step-in">
          <div className="flex items-center gap-3 mb-6">
            <BrandMark
              logoDataUrl={settings.logoDataUrl}
              platformName={settings.platformName}
              size="md"
            />
            <div className="min-w-0">
              <h1 className="text-lg font-bold text-[#0F1E33]">
                {settings.platformName}
              </h1>
              <p className="text-xs text-slate-500">Espace Propriétaire — Double sécurité</p>
            </div>
          </div>

          {!isInitialSetup && (
            <div className="mb-5 flex items-center gap-2" aria-label="Progression de connexion">
              <div
                className={`flex-1 flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold border ${
                  isStep2
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-[#0F1E33] border-[#0F1E33] text-white'
                }`}
              >
                {isStep2 ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-white/20 text-[10px]">
                    1
                  </span>
                )}
                <span className="truncate">Mot de passe 1</span>
              </div>
              <div
                className={`flex-1 flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold border ${
                  isStep2
                    ? 'bg-[#0F1E33] border-[#0F1E33] text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-500'
                }`}
              >
                <span
                  className={`inline-flex h-4 w-4 items-center justify-center rounded-full text-[10px] ${
                    isStep2 ? 'bg-white/20' : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  2
                </span>
                <span className="truncate">Mot de passe 2</span>
              </div>
            </div>
          )}

          <div className="mb-5">
            <h2 className="text-xl font-bold text-[#0F1E33] mb-1.5">
              {isInitialSetup
                ? 'Configurer le double mot de passe'
                : isStep2Setup
                  ? 'Créer le second mot de passe'
                  : isStep2
                    ? 'Vérification — Étape 2/2'
                    : 'Connexion — Étape 1/2'}
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              {isInitialSetup
                ? `Définissez deux mots de passe secrets différents (minimum ${MIN_ADMIN_PASSWORD_LENGTH} caractères chacun) pour protéger votre tableau de bord.`
                : isStep2Setup
                  ? `Premier mot de passe validé. Choisissez maintenant un second mot de passe secret différent (minimum ${MIN_ADMIN_PASSWORD_LENGTH} caractères) pour activer la double protection.`
                  : isStep2
                    ? 'Premier mot de passe validé. Saisissez maintenant votre second mot de passe de sécurité pour ouvrir le tableau de bord.'
                    : 'Saisissez votre premier mot de passe administrateur pour démarrer la vérification en deux étapes.'}
            </p>
          </div>

          {authError && (
            <div
              className="mb-4 flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-800"
              role="alert"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{authError}</span>
            </div>
          )}

          {/* State 1: Full initial dual setup */}
          {isInitialSetup && (
            <form onSubmit={handleFullInitialSetup} className="space-y-4">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowPasswords((v) => !v)}
                  className="text-xs font-medium text-slate-500 hover:text-[#0F1E33] inline-flex items-center gap-1 cursor-pointer"
                >
                  {showPasswords ? (
                    <>
                      <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                      Masquer
                    </>
                  ) : (
                    <>
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      Afficher
                    </>
                  )}
                </button>
              </div>

              <div className="space-y-3 rounded-xl bg-slate-50 border border-slate-200 p-3.5">
                <p className="text-xs font-semibold text-[#0F1E33]">Mot de passe n° 1</p>
                <input
                  id="setup-pwd-1"
                  type={showPasswords ? 'text' : 'password'}
                  autoFocus
                  autoComplete="new-password"
                  value={password1}
                  onChange={(e) => {
                    setPassword1(e.target.value);
                    if (authError) setAuthError('');
                  }}
                  placeholder={`Premier mot de passe (${MIN_ADMIN_PASSWORD_LENGTH}+ car.)`}
                  className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-[#0F1E33] placeholder:text-slate-400 focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 focus:outline-none"
                />
                <input
                  id="setup-pwd-1-confirm"
                  type={showPasswords ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword1}
                  onChange={(e) => {
                    setConfirmPassword1(e.target.value);
                    if (authError) setAuthError('');
                  }}
                  placeholder="Confirmer le mot de passe n° 1"
                  className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-[#0F1E33] placeholder:text-slate-400 focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 focus:outline-none"
                />
              </div>

              {!secondaryConfigured && (
                <div className="space-y-3 rounded-xl bg-slate-50 border border-slate-200 p-3.5">
                  <p className="text-xs font-semibold text-[#0F1E33]">
                    Mot de passe n° 2 (différent du premier)
                  </p>
                  <input
                    id="setup-pwd-2"
                    type={showPasswords ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={password2}
                    onChange={(e) => {
                      setPassword2(e.target.value);
                      if (authError) setAuthError('');
                    }}
                    placeholder={`Second mot de passe (${MIN_ADMIN_PASSWORD_LENGTH}+ car.)`}
                    className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-[#0F1E33] placeholder:text-slate-400 focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 focus:outline-none"
                  />
                  <input
                    id="setup-pwd-2-confirm"
                    type={showPasswords ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword2}
                    onChange={(e) => {
                      setConfirmPassword2(e.target.value);
                      if (authError) setAuthError('');
                    }}
                    placeholder="Confirmer le mot de passe n° 2"
                    className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-[#0F1E33] placeholder:text-slate-400 focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 focus:outline-none"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={authBusy}
                className="w-full min-h-[48px] px-5 rounded-xl bg-[#0F1E33] hover:bg-[#1a2f4d] text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {authBusy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Enregistrement...
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    Activer et accéder
                  </>
                )}
              </button>
            </form>
          )}

          {/* State 2: Step 1 Login */}
          {!isInitialSetup && !isStep2 && (
            <form onSubmit={handleStep1Submit} className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="admin-password-step1"
                    className="text-sm font-medium text-[#0F1E33]"
                  >
                    Premier mot de passe
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowPasswords((v) => !v)}
                    className="text-xs font-medium text-slate-500 hover:text-[#0F1E33] inline-flex items-center gap-1 cursor-pointer"
                  >
                    {showPasswords ? (
                      <>
                        <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                        Masquer
                      </>
                    ) : (
                      <>
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        Afficher
                      </>
                    )}
                  </button>
                </div>
                <input
                  id="admin-password-step1"
                  type={showPasswords ? 'text' : 'password'}
                  autoFocus
                  autoComplete="current-password"
                  value={password1}
                  onChange={(e) => {
                    setPassword1(e.target.value);
                    if (authError) setAuthError('');
                  }}
                  placeholder="Saisissez le mot de passe n° 1"
                  className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-4 text-sm text-[#0F1E33] placeholder:text-slate-400 focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={authBusy}
                className="w-full min-h-[48px] px-5 rounded-xl bg-[#0F1E33] hover:bg-[#1a2f4d] text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {authBusy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Vérification...
                  </>
                ) : (
                  <>
                    Continuer vers l&apos;étape 2
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </>
                )}
              </button>
            </form>
          )}

          {/* State 3: Step 2 Login (existing second password) */}
          {isStep2 && !isStep2Setup && (
            <form onSubmit={handleStep2Login} className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="admin-password-step2"
                    className="text-sm font-medium text-[#0F1E33]"
                  >
                    Second mot de passe
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowPasswords((v) => !v)}
                    className="text-xs font-medium text-slate-500 hover:text-[#0F1E33] inline-flex items-center gap-1 cursor-pointer"
                  >
                    {showPasswords ? (
                      <>
                        <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                        Masquer
                      </>
                    ) : (
                      <>
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        Afficher
                      </>
                    )}
                  </button>
                </div>
                <input
                  id="admin-password-step2"
                  type={showPasswords ? 'text' : 'password'}
                  autoFocus
                  autoComplete="current-password"
                  value={password2}
                  onChange={(e) => {
                    setPassword2(e.target.value);
                    if (authError) setAuthError('');
                  }}
                  placeholder="Saisissez le mot de passe n° 2"
                  className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-4 text-sm text-[#0F1E33] placeholder:text-slate-400 focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={authBusy}
                className="w-full min-h-[48px] px-5 rounded-xl bg-[#0F1E33] hover:bg-[#1a2f4d] text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {authBusy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Vérification...
                  </>
                ) : (
                  <>
                    <Lock className="h-4 w-4" aria-hidden="true" />
                    Accéder au tableau de bord
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => void resetToStep1()}
                className="w-full min-h-[40px] px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-600 transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Recommencer à l&apos;étape 1
              </button>
            </form>
          )}

          {/* State 4: Step 2 First-time setup (after password 1 verified) */}
          {isStep2Setup && (
            <form onSubmit={handleStep2Setup} className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="setup-step2-pwd"
                    className="text-sm font-medium text-[#0F1E33]"
                  >
                    Nouveau second mot de passe
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowPasswords((v) => !v)}
                    className="text-xs font-medium text-slate-500 hover:text-[#0F1E33] inline-flex items-center gap-1 cursor-pointer"
                  >
                    {showPasswords ? (
                      <>
                        <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                        Masquer
                      </>
                    ) : (
                      <>
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        Afficher
                      </>
                    )}
                  </button>
                </div>
                <input
                  id="setup-step2-pwd"
                  type={showPasswords ? 'text' : 'password'}
                  autoFocus
                  autoComplete="new-password"
                  value={password2}
                  onChange={(e) => {
                    setPassword2(e.target.value);
                    if (authError) setAuthError('');
                  }}
                  placeholder={`Minimum ${MIN_ADMIN_PASSWORD_LENGTH} caractères (différent du n° 1)`}
                  className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-4 text-sm text-[#0F1E33] placeholder:text-slate-400 focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="setup-step2-confirm"
                  className="block text-sm font-medium text-[#0F1E33] mb-1.5"
                >
                  Confirmer le second mot de passe
                </label>
                <input
                  id="setup-step2-confirm"
                  type={showPasswords ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword2}
                  onChange={(e) => {
                    setConfirmPassword2(e.target.value);
                    if (authError) setAuthError('');
                  }}
                  placeholder="Répétez le second mot de passe"
                  className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-4 text-sm text-[#0F1E33] placeholder:text-slate-400 focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={authBusy}
                className="w-full min-h-[48px] px-5 rounded-xl bg-[#0F1E33] hover:bg-[#1a2f4d] text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {authBusy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Activation...
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    Activer et accéder
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => void resetToStep1()}
                className="w-full min-h-[40px] px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-600 transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Recommencer à l&apos;étape 1
              </button>
            </form>
          )}

          <div className="mt-4 pt-4 border-t border-slate-100 space-y-2.5">
            <AdminInstallButton variant="card" />
            <button
              type="button"
              onClick={onBackToSite}
              className="w-full min-h-[40px] px-4 rounded-xl text-sm font-medium text-slate-600 hover:text-[#0F1E33] hover:bg-slate-50 transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Retour au formulaire d&apos;inscription
            </button>
          </div>
        </div>
        <OfflineIndicator />
      </div>
    );
  }

  const navItems: Array<{ key: AdminTab; label: string; icon: typeof LayoutDashboard }> = [
    { key: 'overview', label: "Vue d'ensemble", icon: LayoutDashboard },
    { key: 'registrations', label: `Inscriptions (${records.length})`, icon: Users },
    { key: 'invite', label: 'Envoyer le lien', icon: MessageCircle },
    { key: 'settings', label: 'Paramètres', icon: Settings },
    { key: 'security', label: 'Double mot de passe', icon: KeyRound },
  ];

  const tabTitles: Record<AdminTab, string> = {
    overview: 'Tableau de bord',
    registrations: 'Gestion des inscriptions',
    invite: 'Inviter un élève sur WhatsApp',
    settings: 'Paramètres de la plateforme',
    security: 'Double mot de passe administrateur',
  };

  return (
    <div className="min-h-screen bg-[#F6F7F9] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-[#0F1E33] text-white border-r border-slate-800">
        <div className="px-5 h-16 flex items-center gap-3 border-b border-white/10">
          <BrandMark
            logoDataUrl={settings.logoDataUrl}
            platformName={settings.platformName}
            size="sm"
          />
          <div className="min-w-0">
            <p className="text-base font-bold leading-tight truncate">
              {settings.platformName}
            </p>
            <p className="text-[11px] text-slate-300 truncate">Administration</p>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1" aria-label="Navigation administrateur">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`w-full min-h-[44px] px-3.5 rounded-lg text-sm font-medium flex items-center gap-3 transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-white/12 text-white'
                    : 'text-slate-300 hover:bg-white/8 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-2">
          <AdminInstallButton variant="sidebar" />
          <button
            type="button"
            onClick={() => void handleLock()}
            className="w-full min-h-[40px] px-3 rounded-lg bg-white/14 hover:bg-white/22 text-xs font-semibold text-white flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            Verrouiller l&apos;accès
          </button>
          <button
            type="button"
            onClick={onBackToSite}
            className="w-full min-h-[38px] px-3 rounded-lg bg-white/8 hover:bg-white/15 text-xs font-medium text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Voir le site élève
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden bg-[#0F1E33]/50 backdrop-blur-[2px]"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="w-72 max-w-[82vw] h-full bg-[#0F1E33] text-white flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 h-14 flex items-center justify-between border-b border-white/10">
              <span className="font-bold text-base">{settings.platformName} Admin</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="h-9 w-9 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer"
                aria-label="Fermer le menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.key);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full min-h-[44px] px-3.5 rounded-lg text-sm font-medium flex items-center gap-3 cursor-pointer ${
                      active ? 'bg-white/12 text-white' : 'text-slate-300 hover:bg-white/8'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-white/10 space-y-2">
              <AdminInstallButton variant="sidebar" />
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  void handleLock();
                }}
                className="w-full min-h-[40px] rounded-lg bg-white/15 text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                Verrouiller l&apos;accès
              </button>
              <button
                type="button"
                onClick={onBackToSite}
                className="w-full min-h-[40px] rounded-lg bg-white/8 text-xs font-medium text-white cursor-pointer"
              >
                Voir le site élève
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-14 lg:h-16 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden h-9 w-9 rounded-lg border border-slate-200 text-[#0F1E33] flex items-center justify-center shrink-0 cursor-pointer"
              aria-label="Ouvrir le menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="text-base sm:text-lg font-bold text-[#0F1E33] truncate">
              {tabTitles[activeTab]}
            </h1>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <AdminInstallButton variant="header" />
            {(activeTab === 'overview' || activeTab === 'registrations') && (
              <button
                type="button"
                onClick={() => void loadRegistrations(sessionToken, true)}
                disabled={refreshing}
                className="min-h-[38px] px-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-[#0F1E33] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                aria-label="Actualiser les inscriptions"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">Actualiser</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {dataError && (
            <div
              className="mb-5 flex items-start gap-2.5 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-800"
              role="alert"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{dataError}</span>
            </div>
          )}

          {dataLoading && activeTab !== 'invite' && activeTab !== 'settings' && activeTab !== 'security' ? (
            <div className="flex items-center justify-center py-20 text-sm text-slate-500 gap-2">
              <Loader2 className="h-5 w-5 animate-spin text-[#1D4ED8]" aria-hidden="true" />
              Chargement des inscriptions...
            </div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <AdminOverview
                  stats={stats}
                  records={records}
                  settings={settings}
                  onSelectRecord={(rec) => setSelectedId(rec.id)}
                  onViewAll={() => setActiveTab('registrations')}
                />
              )}

              {activeTab === 'registrations' && (
                <AdminRegistrations
                  records={records}
                  settings={settings}
                  onSelectRecord={(rec) => setSelectedId(rec.id)}
                  onDeleteRecord={handleDeleteRecord}
                />
              )}

              {activeTab === 'invite' && <AdminInvite settings={settings} />}

              {activeTab === 'settings' && (
                <AdminSettings
                  adminToken={sessionToken}
                  settings={settings}
                  onSaved={onSettingsUpdated}
                />
              )}

              {activeTab === 'security' && (
                <AdminSecurityPanel
                  token={sessionToken}
                  primarySource={primarySource}
                  secondarySource={secondarySource}
                  onTokenRotated={(nextToken) => setSessionToken(nextToken)}
                  onLockNow={() => void handleLock()}
                />
              )}
            </>
          )}
        </main>
      </div>

      {selectedRecord && (
        <AdminDetailModal
          adminToken={sessionToken}
          registration={selectedRecord}
          settings={settings}
          onClose={() => setSelectedId(null)}
          onUpdated={handleRecordUpdated}
          onDeleted={handleDeleteRecord}
        />
      )}
      <OfflineIndicator />
    </div>
  );
}
