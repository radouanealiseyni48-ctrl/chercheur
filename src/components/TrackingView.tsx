import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Loader2,
  Maximize2,
  MessageCircle,
  RefreshCw,
  Search,
  XCircle,
} from 'lucide-react';
import {
  fetchReceiptByRegistrationId,
  fetchRegistrationByCode,
} from '../lib/mzakService';
import type { PlatformSettings, ReceiptRecord, RegistrationRecord } from '../types';
import {
  buildStudentConfirmationMessage,
  buildTrackingUrl,
  buildWhatsAppLink,
  canDownloadOfficialReceipt,
  formatAmount,
  formatDateTimeFr,
  isValidTrackingCode,
  normalizeTrackingCode,
} from '../utils/mzak';
import { generateOfficialReceiptPdf } from '../utils/pdf';
import { ImageLightbox } from './ImageLightbox';
import { StatusBadge } from './StatusBadge';

interface TrackingViewProps {
  settings: PlatformSettings;
  initialCode: string;
  onCodeChange: (code: string) => void;
}

export function TrackingView({
  settings,
  initialCode,
  onCodeChange,
}: TrackingViewProps) {
  const [inputCode, setInputCode] = useState(initialCode);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [registration, setRegistration] = useState<RegistrationRecord | null>(null);
  const [receipt, setReceipt] = useState<ReceiptRecord | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const loadDossier = async (rawCode: string) => {
    const code = normalizeTrackingCode(rawCode);
    if (!code) {
      setError('Veuillez saisir votre code de suivi personnel.');
      return;
    }
    if (!isValidTrackingCode(code)) {
      setRegistration(null);
      setReceipt(null);
      setError(
        'Format de code invalide. Exemple attendu : MZ-2026-ABCD2345.'
      );
      return;
    }

    setLoading(true);
    setError('');
    try {
      const reg = await fetchRegistrationByCode(code);
      if (!reg) {
        setRegistration(null);
        setReceipt(null);
        setError(
          'Aucun dossier trouvé pour ce code. Vérifiez les caractères saisis ou le lien reçu.'
        );
        return;
      }
      setRegistration(reg);
      onCodeChange(code);
      const rec = await fetchReceiptByRegistrationId(code);
      setReceipt(rec);
    } catch {
      setError(
        'Impossible de consulter ce dossier pour le moment. Vérifiez votre connexion Internet.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialCode) {
      setInputCode(initialCode);
      void loadDossier(initialCode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCode]);

  const handleDownloadPdf = async () => {
    if (!registration || !canDownloadOfficialReceipt(registration.status)) return;
    setDownloadingPdf(true);
    setError('');
    try {
      await generateOfficialReceiptPdf({
        registration,
        receipt,
        settings,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de générer la quittance PDF pour le moment.'
      );
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleCopyLink = async () => {
    if (!registration) return;
    try {
      const url = buildTrackingUrl(window.location.origin, registration.trackingCode);
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const whatsappHref = registration
    ? buildWhatsAppLink(
        settings.whatsappNumber,
        buildStudentConfirmationMessage({
          platformName: settings.platformName,
          firstName: registration.firstName,
          lastName: registration.lastName,
          trackingCode: registration.trackingCode,
          className: registration.className,
          series: registration.series,
        })
      )
    : '#';

  const whatsappHelpHref = registration
    ? buildWhatsAppLink(
        settings.whatsappNumber,
        `Bonjour responsable ${settings.platformName}, je vous contacte au sujet de mon inscription ${registration.lastName} ${registration.firstName} (code ${registration.trackingCode}).`
      )
    : '#';

  return (
    <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12 animate-step-in">
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F1E33] mb-1.5">
          Suivi de mon inscription
        </h1>
        <p className="text-sm text-slate-600">
          Entrez votre code personnel de suivi pour consulter l&apos;état de votre dossier et télécharger votre quittance après confirmation.
        </p>
      </div>

      {/* Lookup form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void loadDossier(inputCode);
        }}
        className="flex flex-col sm:flex-row gap-3 mb-6"
      >
        <div className="relative flex-1">
          <Search
            className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={inputCode}
            onChange={(e) => setInputCode(e.target.value.toUpperCase())}
            placeholder="Code de suivi (ex : MZ-2026-ABCD2345)"
            aria-label="Code de suivi personnel"
            className="w-full min-h-[48px] pl-10 pr-4 rounded-xl border border-slate-300 bg-white font-mono text-sm text-[#0F1E33] placeholder:font-sans placeholder:text-slate-400 focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="min-h-[48px] px-6 rounded-xl bg-[#0F1E33] text-white text-sm font-semibold hover:bg-[#1a2f4d] transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-60"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Recherche...
            </>
          ) : (
            'Consulter'
          )}
        </button>
      </form>

      {error && (
        <div
          className="mb-6 flex items-start gap-2.5 rounded-xl bg-red-50 border border-red-200 px-4 py-3.5 text-sm text-red-800"
          role="alert"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {!registration && !loading && !error && (
        <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center">
          <Search className="h-8 w-8 text-slate-300 mx-auto mb-3" aria-hidden="true" />
          <p className="text-sm font-semibold text-[#0F1E33] mb-1">
            Consultez uniquement votre dossier
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
            Ouvrez directement le lien personnel reçu à la fin de votre inscription ou saisissez votre code unique ci-dessus.
          </p>
        </div>
      )}

      {registration && (
        <section className="rounded-2xl bg-white border border-slate-200 overflow-hidden animate-step-in">
          {/* Status Header Block */}
          {registration.status === 'pending' && (
            <div className="bg-amber-50 border-b border-amber-200 px-6 py-5 flex items-start gap-3.5">
              <div className="h-10 w-10 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                <Clock className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <h2 className="text-base font-bold text-amber-900">
                    Inscription en attente de validation
                  </h2>
                  <StatusBadge status="pending" compact />
                </div>
                <p className="text-sm text-amber-800 leading-relaxed">
                  Votre inscription est en attente. Le responsable doit encore examiner votre dossier.
                </p>
              </div>
            </div>
          )}

          {registration.status === 'confirmed' && (
            <div className="bg-emerald-50 border-b border-emerald-200 px-6 py-5 flex items-start gap-3.5">
              <div className="h-10 w-10 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <h2 className="text-base font-bold text-emerald-900">
                    Inscription confirmée
                  </h2>
                  <StatusBadge status="confirmed" compact />
                </div>
                <p className="text-sm text-emerald-800 leading-relaxed">
                  Félicitations ! Votre inscription a été confirmée. Vous pouvez maintenant télécharger votre quittance d&apos;inscription.
                </p>
              </div>
            </div>
          )}

          {registration.status === 'rejected' && (
            <div className="bg-red-50 border-b border-red-200 px-6 py-5 flex items-start gap-3.5">
              <div className="h-10 w-10 rounded-full bg-red-100 text-red-800 flex items-center justify-center shrink-0">
                <XCircle className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <h2 className="text-base font-bold text-red-900">
                    Inscription refusée
                  </h2>
                  <StatusBadge status="rejected" compact />
                </div>
                <p className="text-sm text-red-800 leading-relaxed mb-2">
                  Votre inscription n&apos;a pas été acceptée. Veuillez consulter le motif du refus ou contacter le responsable.
                </p>
                {registration.rejectionReason && (
                  <div className="rounded-lg bg-white/80 border border-red-200 px-3.5 py-2.5 text-sm text-red-900">
                    <span className="font-semibold">Motif du refus : </span>
                    {registration.rejectionReason}
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="p-6 space-y-6">
            {/* Primary Status Action Buttons */}
            {registration.status === 'confirmed' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  disabled={downloadingPdf}
                  className="min-h-[48px] px-5 rounded-xl bg-[#0F1E33] text-white text-sm font-semibold hover:bg-[#1a2f4d] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {downloadingPdf ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Génération PDF...
                    </>
                  ) : (
                    <>
                      <Download className="h-4 w-4" aria-hidden="true" />
                      TÉLÉCHARGER MA QUITTANCE
                    </>
                  )}
                </button>
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[48px] px-5 rounded-xl bg-[#16A34A] text-white text-sm font-semibold hover:bg-[#15803D] transition-colors inline-flex items-center justify-center gap-2 text-center"
                >
                  <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>ENVOYER SUR WHATSAPP</span>
                </a>
              </div>
            )}

            {registration.status === 'rejected' && (
              <div>
                <a
                  href={whatsappHelpHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:w-auto min-h-[46px] px-5 rounded-xl bg-[#16A34A] text-white text-sm font-semibold hover:bg-[#15803D] transition-colors inline-flex items-center justify-center gap-2"
                >
                  <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Contacter le responsable sur WhatsApp
                </a>
              </div>
            )}

            {/* Dossier metadata */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
              <div>
                <p className="text-xs text-slate-500">Code de suivi</p>
                <p className="font-mono text-lg font-bold text-[#0F1E33] tabular-nums">
                  {registration.trackingCode}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void loadDossier(registration.trackingCode)}
                  className="min-h-[38px] px-3 rounded-lg border border-slate-300 text-xs font-medium text-[#0F1E33] hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Actualiser
                </button>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="min-h-[38px] px-3 rounded-lg border border-slate-300 text-xs font-medium text-[#0F1E33] hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedLink ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                      Lien copié
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      Copier le lien
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-xs text-slate-500 mb-0.5">Nom et prénom</p>
                <p className="font-semibold text-[#0F1E33]">
                  {registration.lastName} {registration.firstName}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 mb-0.5">Téléphone</p>
                <p className="font-mono font-semibold text-[#0F1E33] tabular-nums">
                  {registration.phone}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 mb-0.5">Classe et série</p>
                <p className="font-semibold text-[#0F1E33]">
                  {registration.className} · Série {registration.series}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 mb-0.5">Montant déclaré</p>
                <p className="font-mono font-semibold text-[#0F1E33] tabular-nums">
                  {formatAmount(registration.amount, registration.currency)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 mb-0.5">Date d&apos;inscription</p>
                <p className="font-mono font-medium text-slate-700 tabular-nums">
                  {formatDateTimeFr(registration.createdAt)}
                </p>
              </div>
              {registration.confirmedAt && (
                <div>
                  <p className="text-xs text-slate-500 mb-0.5">Date de confirmation</p>
                  <p className="font-mono font-medium text-emerald-800 tabular-nums">
                    {formatDateTimeFr(registration.confirmedAt)}
                  </p>
                </div>
              )}
            </div>

            {/* Receipt Proof */}
            {receipt?.dataUrl && (
              <div className="pt-4 border-t border-slate-200">
                <p className="text-xs font-medium text-slate-500 mb-2">
                  Justificatif de dépôt enregistré
                </p>
                <div className="relative rounded-xl border border-slate-200 bg-slate-50 overflow-hidden">
                  <img
                    src={receipt.dataUrl}
                    alt="Justificatif de dépôt"
                    className="w-full max-h-[260px] object-contain bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setLightboxOpen(true)}
                    className="absolute top-3 right-3 h-9 px-3 rounded-lg bg-[#0F1E33]/85 text-white text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#0F1E33] cursor-pointer"
                  >
                    <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Agrandir
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {lightboxOpen && receipt?.dataUrl && (
        <ImageLightbox
          src={receipt.dataUrl}
          fileName={receipt.fileName}
          title="Justificatif de dépôt"
          onClose={() => setLightboxOpen(false)}
        />
      )}
    </main>
  );
}
