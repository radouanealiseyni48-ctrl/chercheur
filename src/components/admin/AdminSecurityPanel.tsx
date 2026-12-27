import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import {
  changeAdminPassword,
  type AdminPasswordSource,
} from '../../lib/adminAuthClient';
import {
  MIN_ADMIN_PASSWORD_LENGTH,
  validateAdminPasswordInput,
} from '../../utils/adminPassword';

interface AdminSecurityPanelProps {
  token: string;
  primarySource: AdminPasswordSource;
  secondarySource: AdminPasswordSource;
  onTokenRotated: (nextToken: string) => void;
  onLockNow: () => void;
}

interface PasswordSlotCardProps {
  slot: 1 | 2;
  title: string;
  description: string;
  envVarName: 'ADMIN_PASSWORD' | 'ADMIN_PASSWORD_2';
  source: AdminPasswordSource;
  token: string;
  onTokenRotated: (nextToken: string) => void;
}

function PasswordSlotCard({
  slot,
  title,
  description,
  envVarName,
  source,
  token,
  onTokenRotated,
}: PasswordSlotCardProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!currentPassword) {
      setError('Veuillez saisir votre mot de passe actuel.');
      return;
    }

    const check = validateAdminPasswordInput(newPassword, confirmPassword);
    if (!check.ok) {
      setError(check.error);
      return;
    }

    setSaving(true);
    try {
      const result = await changeAdminPassword({
        token,
        slot,
        currentPassword,
        newPassword,
        confirmPassword,
      });
      onTokenRotated(result.token);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSuccess(
        `Le mot de passe n° ${slot} a été mis à jour. Toutes les autres sessions ont été fermées.`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de modifier le mot de passe.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-xl bg-white border border-slate-200 p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="flex items-start gap-2.5">
          <KeyRound className="h-5 w-5 text-[#1D4ED8] mt-0.5 shrink-0" aria-hidden="true" />
          <div>
            <h2 className="text-base font-semibold text-[#0F1E33]">{title}</h2>
            <p className="text-xs text-slate-500 mt-0.5">{description}</p>
          </div>
        </div>
        {source !== 'env' && (
          <button
            type="button"
            onClick={() => setShowPasswords((v) => !v)}
            className="text-xs font-medium text-slate-600 hover:text-[#0F1E33] inline-flex items-center gap-1 shrink-0 cursor-pointer"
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
        )}
      </div>

      {source === 'env' ? (
        <div className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3.5 text-sm text-slate-700 leading-relaxed">
          Ce mot de passe est géré par la variable secrète serveur{' '}
          <code className="font-mono text-xs bg-white border border-slate-200 px-1.5 py-0.5 rounded">
            {envVarName}
          </code>
          . Pour le modifier, mettez à jour ce secret dans <strong>Paramètres → Secrets</strong> puis redémarrez l&apos;application.
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div
              className="flex items-start gap-2.5 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-800"
              role="alert"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="flex items-start gap-2.5 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{success}</span>
            </div>
          )}

          <div>
            <label
              htmlFor={`sec-current-pwd-${slot}`}
              className="block text-xs font-medium text-slate-600 mb-1.5"
            >
              Mot de passe n° {slot} actuel
            </label>
            <input
              id={`sec-current-pwd-${slot}`}
              type={showPasswords ? 'text' : 'password'}
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => {
                setCurrentPassword(e.target.value);
                if (error) setError('');
              }}
              className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3.5 text-sm text-[#0F1E33] focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor={`sec-new-pwd-${slot}`}
                className="block text-xs font-medium text-slate-600 mb-1.5"
              >
                Nouveau ({MIN_ADMIN_PASSWORD_LENGTH}+ caractères)
              </label>
              <input
                id={`sec-new-pwd-${slot}`}
                type={showPasswords ? 'text' : 'password'}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  if (error) setError('');
                }}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3.5 text-sm text-[#0F1E33] focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor={`sec-confirm-pwd-${slot}`}
                className="block text-xs font-medium text-slate-600 mb-1.5"
              >
                Confirmer le nouveau
              </label>
              <input
                id={`sec-confirm-pwd-${slot}`}
                type={showPasswords ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (error) setError('');
                }}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3.5 text-sm text-[#0F1E33] focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 focus:outline-none"
              />
            </div>
          </div>

          <div className="pt-1 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-5 rounded-lg bg-[#0F1E33] hover:bg-[#1a2f4d] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Mise à jour...
                </>
              ) : (
                `Mettre à jour le mot de passe n° ${slot}`
              )}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

export function AdminSecurityPanel({
  token,
  primarySource,
  secondarySource,
  onTokenRotated,
  onLockNow,
}: AdminSecurityPanelProps) {
  return (
    <div className="space-y-6 max-w-2xl animate-step-in">
      <section className="rounded-xl bg-white border border-slate-200 p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#0F1E33]">
                Double mot de passe actif
              </h2>
              <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                L&apos;accès au tableau de bord exige la validation successive de vos deux mots de passe secrets distincts. Aucun compte externe n&apos;est requis.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onLockNow}
            className="min-h-[40px] px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0F1E33] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            Verrouiller
          </button>
        </div>
      </section>

      <PasswordSlotCard
        slot={1}
        title="Mot de passe n° 1 (Principal)"
        description="Vérifié à la première étape de connexion."
        envVarName="ADMIN_PASSWORD"
        source={primarySource}
        token={token}
        onTokenRotated={onTokenRotated}
      />

      <PasswordSlotCard
        slot={2}
        title="Mot de passe n° 2 (Sécurité)"
        description="Vérifié à la deuxième étape — doit être différent du premier."
        envVarName="ADMIN_PASSWORD_2"
        source={secondarySource}
        token={token}
        onTokenRotated={onTokenRotated}
      />
    </div>
  );
}
