import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Lock,
  MessageCircle,
  RotateCcw,
  Send,
  ShieldCheck,
} from 'lucide-react';
import type { PlatformSettings } from '../../types';
import {
  buildRegistrationInviteUrl,
  buildStudentInviteMessage,
  buildWhatsAppLink,
  buildWhatsAppPhoneDigits,
  isValidPhone,
} from '../../utils/mzak';

interface AdminInviteProps {
  settings: PlatformSettings;
}

export function AdminInvite({ settings }: AdminInviteProps) {
  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://mzak.app';
  const registrationUrl = useMemo(
    () => buildRegistrationInviteUrl(origin),
    [origin]
  );
  const adminPrivateUrl = `${origin.replace(/\/+$/, '')}/admin`;

  const [phone, setPhone] = useState('');
  const [studentName, setStudentName] = useState('');
  const [customMessage, setCustomMessage] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState('');
  const [copiedKey, setCopiedKey] = useState<'link' | 'message' | 'admin' | null>(null);
  const [sentFeedback, setSentFeedback] = useState('');

  const defaultMessage = useMemo(
    () =>
      buildStudentInviteMessage({
        platformName: settings.platformName,
        studentName,
        amount: settings.paymentAmount,
        currency: settings.paymentCurrency,
        depositNumber: settings.depositNumber,
        registrationUrl,
      }),
    [
      settings.platformName,
      settings.paymentAmount,
      settings.paymentCurrency,
      settings.depositNumber,
      studentName,
      registrationUrl,
    ]
  );

  const activeMessage = customMessage !== null ? customMessage : defaultMessage;
  const trimmedPhone = phone.trim();
  const phoneIsValid = trimmedPhone.length > 0 && isValidPhone(trimmedPhone);
  const normalizedDigits = phoneIsValid ? buildWhatsAppPhoneDigits(trimmedPhone) : '';
  const waUrl = phoneIsValid ? buildWhatsAppLink(trimmedPhone, activeMessage) : '#';

  const copyText = async (text: string, key: 'link' | 'message' | 'admin') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2200);
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  };

  const handleBlockedSend = () => {
    setSentFeedback('');
    if (!trimmedPhone) {
      setPhoneError("Veuillez saisir le numéro WhatsApp de l'élève.");
    } else {
      setPhoneError(
        'Numéro invalide. Saisissez entre 8 et 15 chiffres (ex : 97512262 ou +227 97512262).'
      );
    }
  };

  return (
    <div className="space-y-6 max-w-2xl animate-step-in">
      {/* Direct WhatsApp Sender */}
      <section className="rounded-xl bg-white border border-slate-200 p-5 sm:p-6">
        <div className="flex items-start gap-3 mb-5">
          <div className="h-10 w-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <MessageCircle className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-[#0F1E33]">
              Envoyer le lien d&apos;inscription par WhatsApp
            </h2>
            <p className="text-sm text-slate-600 mt-1 leading-relaxed">
              Composez le numéro d&apos;un élève pour ouvrir WhatsApp avec le lien d&apos;inscription et les informations de dépôt déjà prêts.
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="invite-phone"
                className="block text-xs font-medium text-slate-600 mb-1.5"
              >
                Numéro WhatsApp de l&apos;élève *
              </label>
              <input
                id="invite-phone"
                type="tel"
                inputMode="tel"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  if (phoneError) setPhoneError('');
                  if (sentFeedback) setSentFeedback('');
                }}
                placeholder="Ex : 97512262 ou +227 97512262"
                className="w-full min-h-[46px] rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-[#0F1E33] placeholder:text-slate-400 focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 focus:outline-none tabular-nums"
              />
              {phoneIsValid && normalizedDigits && (
                <p className="text-[11px] text-emerald-700 mt-1.5 font-medium tabular-nums">
                  Destinataire WhatsApp : +{normalizedDigits}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="invite-student-name"
                className="block text-xs font-medium text-slate-600 mb-1.5"
              >
                Nom / prénom (facultatif)
              </label>
              <input
                id="invite-student-name"
                type="text"
                maxLength={80}
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                placeholder="Ex : Aminata Diallo"
                className="w-full min-h-[46px] rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-[#0F1E33] placeholder:text-slate-400 focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 focus:outline-none"
              />
            </div>
          </div>

          {phoneError && (
            <div
              className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-800"
              role="alert"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{phoneError}</span>
            </div>
          )}

          {sentFeedback && (
            <div className="flex items-start gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-800">
              <Check className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{sentFeedback}</span>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="invite-message"
                className="text-xs font-medium text-slate-600"
              >
                Message prérempli
              </label>
              {customMessage !== null && (
                <button
                  type="button"
                  onClick={() => setCustomMessage(null)}
                  className="text-xs font-medium text-slate-500 hover:text-[#0F1E33] inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  Réinitialiser
                </button>
              )}
            </div>
            <textarea
              id="invite-message"
              rows={7}
              value={activeMessage}
              onChange={(e) => setCustomMessage(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-3 text-sm text-[#0F1E33] leading-relaxed focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 focus:outline-none resize-y"
            />
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            {phoneIsValid ? (
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() =>
                  setSentFeedback(
                    `Ouverture de WhatsApp vers +${normalizedDigits} avec le lien d'inscription.`
                  )
                }
                className="flex-1 min-h-[46px] px-5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                Envoyer sur WhatsApp
              </a>
            ) : (
              <button
                type="button"
                onClick={handleBlockedSend}
                className="flex-1 min-h-[46px] px-5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                Envoyer sur WhatsApp
              </button>
            )}

            <button
              type="button"
              onClick={() => void copyText(activeMessage, 'message')}
              className="min-h-[46px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium text-[#0F1E33] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer shrink-0"
            >
              {copiedKey === 'message' ? (
                <>
                  <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  Message copié
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  Copier le message
                </>
              )}
            </button>
          </div>
        </div>
      </section>

      {/* Public Registration Link */}
      <section className="rounded-xl bg-white border border-slate-200 p-5 sm:p-6 space-y-3">
        <div className="flex items-start gap-3">
          <div className="h-9 w-9 rounded-lg bg-blue-50 text-[#1D4ED8] flex items-center justify-center shrink-0">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-[#0F1E33]">
              Lien d&apos;inscription élève (sans accès admin)
            </h3>
            <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
              Lorsque l&apos;élève clique sur ce lien, il voit uniquement le formulaire d&apos;inscription et le suivi de son dossier — aucun bouton d&apos;administration n&apos;apparaît.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            readOnly
            value={registrationUrl}
            aria-label="Lien public d'inscription élève"
            className="flex-1 min-h-[42px] rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-xs sm:text-sm font-mono text-[#0F1E33] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => void copyText(registrationUrl, 'link')}
            className="min-h-[42px] px-4 rounded-lg bg-[#0F1E33] hover:bg-[#1a2f4d] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
          >
            {copiedKey === 'link' ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Copié
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Copier le lien
              </>
            )}
          </button>
        </div>
      </section>

      {/* Private Owner Admin URL */}
      <section className="rounded-xl bg-slate-50 border border-slate-200 p-5 sm:p-6 space-y-3">
        <div className="flex items-start gap-3">
          <div className="h-9 w-9 rounded-lg bg-[#0F1E33] text-white flex items-center justify-center shrink-0">
            <Lock className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-[#0F1E33]">
              Votre lien administrateur privé (ne pas partager)
            </h3>
            <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
              Puisque le bouton d&apos;administration est masqué aux élèves, enregistrez cette adresse dans vos favoris pour revenir sur votre tableau de bord protégé par double mot de passe.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            readOnly
            value={adminPrivateUrl}
            aria-label="Lien privé administrateur"
            className="flex-1 min-h-[42px] rounded-lg border border-slate-200 bg-white px-3.5 text-xs sm:text-sm font-mono text-slate-700 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => void copyText(adminPrivateUrl, 'admin')}
            className="min-h-[42px] px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-[#0F1E33] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
          >
            {copiedKey === 'admin' ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                Copié
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Copier mon lien admin
              </>
            )}
          </button>
        </div>
      </section>
    </div>
  );
}
