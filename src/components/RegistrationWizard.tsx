import { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  Copy,
  ImagePlus,
  Loader2,
  Maximize2,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { HERO_STUDY_IMAGE } from '../config/defaults';
import { submitStudentRegistration } from '../lib/mzakService';
import type {
  PlatformSettings,
  ReceiptRecord,
  RegistrationDraft,
  RegistrationRecord,
} from '../types';
import { compressReceiptImage } from '../utils/image';
import { formatAmount, validateDraftStep } from '../utils/mzak';
import { ImageLightbox } from './ImageLightbox';

interface RegistrationWizardProps {
  settings: PlatformSettings;
  onSubmitted: (registration: RegistrationRecord, receipt: ReceiptRecord) => void;
  onGoToTrack: () => void;
}

const STEP_LABELS = [
  'Bienvenue',
  'Identité',
  'Téléphone',
  'Classe',
  'Paiement',
  'Justificatif',
];

const INITIAL_DRAFT: RegistrationDraft = {
  lastName: '',
  firstName: '',
  phone: '',
  className: '',
  series: '',
  receiptDataUrl: '',
  receiptFileName: '',
  receiptMimeType: '',
  receiptSizeBytes: 0,
};

export function RegistrationWizard({
  settings,
  onSubmitted,
  onGoToTrack,
}: RegistrationWizardProps) {
  const [step, setStep] = useState(1);
  const [draft, setDraft] = useState<RegistrationDraft>(INITIAL_DRAFT);
  const [error, setError] = useState('');
  const [copiedDeposit, setCopiedDeposit] = useState(false);
  const [processingImage, setProcessingImage] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [heroFailed, setHeroFailed] = useState(false);

  const galleryInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const updateDraft = (patch: Partial<RegistrationDraft>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
    if (error) setError('');
  };

  const handleNext = () => {
    const check = validateDraftStep(step, draft);
    if (!check.ok) {
      setError(check.error);
      return;
    }
    setError('');
    setStep((s) => Math.min(6, s + 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBack = () => {
    setError('');
    setStep((s) => Math.max(1, s - 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCopyDeposit = async () => {
    try {
      await navigator.clipboard.writeText(settings.depositNumber);
      setCopiedDeposit(true);
      window.setTimeout(() => setCopiedDeposit(false), 2000);
    } catch {
      setError('Impossible de copier automatiquement. Notez le numéro affiché.');
    }
  };

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setProcessingImage(true);
    setError('');
    try {
      const compressed = await compressReceiptImage(file);
      updateDraft({
        receiptDataUrl: compressed.dataUrl,
        receiptFileName: compressed.fileName,
        receiptMimeType: compressed.mimeType,
        receiptSizeBytes: compressed.sizeBytes,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Impossible de traiter cette photo. Essayez une autre image."
      );
    } finally {
      setProcessingImage(false);
      if (galleryInputRef.current) galleryInputRef.current.value = '';
      if (cameraInputRef.current) cameraInputRef.current.value = '';
    }
  };

  const handleRemoveReceipt = () => {
    updateDraft({
      receiptDataUrl: '',
      receiptFileName: '',
      receiptMimeType: '',
      receiptSizeBytes: 0,
    });
  };

  const handleSubmit = async () => {
    for (const s of [2, 3, 4, 6]) {
      const check = validateDraftStep(s, draft);
      if (!check.ok) {
        setStep(s);
        setError(check.error);
        return;
      }
    }

    setSubmitting(true);
    setError('');
    try {
      const result = await submitStudentRegistration(draft, settings);
      onSubmitted(result.registration, result.receipt);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.toLowerCase().includes('quota')) {
        setError(
          'Service temporairement saturé (quota atteint). Veuillez réessayer un peu plus tard.'
        );
      } else {
        setError(
          "L'enregistrement n'a pas pu aboutir. Vérifiez votre connexion Internet et réessayez."
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  // STEP 1 — Welcome landing layout (full 1440px presence + crisp mobile stack)
  if (step === 1) {
    return (
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-14 animate-step-in">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between bg-white border border-slate-200 rounded-2xl p-6 sm:p-10">
            <div>
              <p className="text-xs font-semibold tracking-wider text-[#1D4ED8] uppercase mb-3">
                {settings.platformName} · Cours de renforcement
              </p>
              <h1
                className="text-3xl sm:text-4xl font-bold tracking-tight text-[#0F1E33] leading-[1.15] mb-4"
                style={{ textWrap: 'balance' }}
              >
                {settings.welcomeTitle}
              </h1>
              <p className="text-base text-slate-600 leading-relaxed mb-8 max-w-xl">
                {settings.welcomeMessage}
              </p>

              <div className="flex flex-col sm:flex-row gap-3 mb-8">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="min-h-[48px] px-6 py-3 rounded-xl bg-[#0F1E33] text-white text-sm font-semibold hover:bg-[#1a2f4d] active:scale-[0.99] transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
                >
                  COMMENCER MON INSCRIPTION
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={onGoToTrack}
                  className="min-h-[48px] px-5 py-3 rounded-xl border border-slate-300 text-[#0F1E33] text-sm font-medium hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
                >
                  Suivre un dossier
                </button>
              </div>
            </div>

            <div className="pt-6 border-t border-slate-200 grid grid-cols-3 gap-3 sm:gap-4 text-left items-start">
              <div>
                <p className="text-xs text-slate-500 mb-1">Frais</p>
                <p className="font-mono text-sm sm:text-base font-semibold text-[#0F1E33] tabular-nums leading-tight">
                  {new Intl.NumberFormat('fr-FR').format(settings.paymentAmount)}{' '}
                  <span className="font-sans text-xs font-semibold text-slate-500">
                    {settings.paymentCurrency}
                  </span>
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 mb-1">Dépôt rapide</p>
                <p className="font-mono text-sm sm:text-base font-semibold text-[#0F1E33] tabular-nums leading-tight">
                  {settings.depositNumber}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 mb-1">Procédure</p>
                <p className="text-sm sm:text-base font-semibold text-[#0F1E33] leading-tight">
                  6 étapes
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 relative rounded-2xl overflow-hidden border border-slate-200 bg-[#0F1E33] min-h-[260px] sm:min-h-[340px]">
            {!heroFailed ? (
              <img
                src={HERO_STUDY_IMAGE}
                alt="Élèves concentrés lors d'une séance de cours de renforcement"
                referrerPolicy="no-referrer"
                onError={() => setHeroFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="h-full w-full flex flex-col items-center justify-center p-8 text-center text-white bg-gradient-to-br from-[#0F1E33] to-[#1D4ED8]/70">
                <p className="text-2xl font-bold mb-2">{settings.platformName}</p>
                <p className="text-sm text-slate-200">{settings.tagline}</p>
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#0F1E33]/92 via-[#0F1E33]/50 to-transparent" />
            <div className="absolute bottom-0 left-0 right-0 p-5 sm:p-8 text-white">
              <p className="text-sm sm:text-base font-semibold leading-snug mb-1.5">
                Inscription directe depuis votre téléphone ou ordinateur
              </p>
              <p className="text-xs sm:text-sm text-slate-100 leading-relaxed">
                Aucun téléchargement requis · Code de suivi personnel · Quittance PDF après validation
              </p>
            </div>
          </div>
        </div>

        {/* Clean editorial step overview row */}
        <section className="mt-8 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
          <h2 className="text-sm font-semibold text-[#0F1E33] mb-5">
            Déroulement de votre inscription
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <div>
              <p className="font-mono text-xs text-[#1D4ED8] font-semibold mb-1.5">01</p>
              <p className="text-sm font-semibold text-[#0F1E33] mb-1">Informations personnelles</p>
              <p className="text-xs text-slate-600 leading-relaxed">
                Renseignez votre nom, prénom, numéro de téléphone, classe et série.
              </p>
            </div>
            <div>
              <p className="font-mono text-xs text-[#1D4ED8] font-semibold mb-1.5">02</p>
              <p className="text-sm font-semibold text-[#0F1E33] mb-1">Dépôt des frais</p>
              <p className="text-xs text-slate-600 leading-relaxed">
                Effectuez le dépôt de {formatAmount(settings.paymentAmount, settings.paymentCurrency)} sur le numéro {settings.depositNumber}.
              </p>
            </div>
            <div>
              <p className="font-mono text-xs text-[#1D4ED8] font-semibold mb-1.5">03</p>
              <p className="text-sm font-semibold text-[#0F1E33] mb-1">Envoi du justificatif</p>
              <p className="text-xs text-slate-600 leading-relaxed">
                Ajoutez une photo claire du reçu depuis votre galerie ou l&apos;appareil photo.
              </p>
            </div>
            <div>
              <p className="font-mono text-xs text-[#1D4ED8] font-semibold mb-1.5">04</p>
              <p className="text-sm font-semibold text-[#0F1E33] mb-1">Suivi et quittance PDF</p>
              <p className="text-xs text-slate-600 leading-relaxed">
                Suivez l&apos;état de votre dossier et téléchargez votre quittance officielle une fois confirmé.
              </p>
            </div>
          </div>
        </section>
      </main>
    );
  }

  const progressPct = Math.round((step / 6) * 100);

  return (
    <main className="max-w-2xl mx-auto px-4 sm:px-6 py-6 sm:py-10 animate-step-in">
      {/* Progress bar */}
      <div className="mb-6">
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <p className="text-xs sm:text-sm font-semibold text-[#0F1E33]">
            Étape {step} sur 6 — {STEP_LABELS[step - 1]}
          </p>
          <span className="font-mono text-xs font-medium text-slate-500 tabular-nums">
            {progressPct}%
          </span>
        </div>
        <div
          className="h-2 w-full rounded-full bg-slate-200 overflow-hidden"
          role="progressbar"
          aria-valuenow={step}
          aria-valuemin={1}
          aria-valuemax={6}
          aria-label="Progression de l'inscription"
        >
          <div
            className="h-full bg-[#1D4ED8] rounded-full transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <div className="hidden sm:flex items-center justify-between mt-2">
          {STEP_LABELS.map((label, idx) => {
            const num = idx + 1;
            const active = num === step;
            const done = num < step;
            return (
              <span
                key={label}
                className={`text-[11px] font-medium ${
                  active
                    ? 'text-[#1D4ED8] font-semibold'
                    : done
                    ? 'text-[#0F1E33]'
                    : 'text-slate-400'
                }`}
              >
                {num}. {label}
              </span>
            );
          })}
        </div>
      </div>

      {/* Step Card */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
        {error && (
          <div
            className="mb-5 flex items-start gap-2.5 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-800"
            role="alert"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {/* STEP 2: Last Name & First Name */}
        {step === 2 && (
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#0F1E33] mb-1.5">
              Nom et prénom
            </h1>
            <p className="text-sm text-slate-600 mb-6">
              Veuillez saisir votre identité exacte telle qu&apos;elle figurera sur votre quittance.
            </p>
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="reg-lastname"
                  className="block text-sm font-medium text-[#0F1E33] mb-1.5"
                >
                  Nom <span className="text-red-600">*</span>
                </label>
                <input
                  id="reg-lastname"
                  type="text"
                  autoComplete="family-name"
                  maxLength={80}
                  value={draft.lastName}
                  onChange={(e) => updateDraft({ lastName: e.target.value })}
                  placeholder="Ex : Moussa"
                  className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-4 text-sm text-[#0F1E33] placeholder:text-slate-400 focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="reg-firstname"
                  className="block text-sm font-medium text-[#0F1E33] mb-1.5"
                >
                  Prénom <span className="text-red-600">*</span>
                </label>
                <input
                  id="reg-firstname"
                  type="text"
                  autoComplete="given-name"
                  maxLength={80}
                  value={draft.firstName}
                  onChange={(e) => updateDraft({ firstName: e.target.value })}
                  placeholder="Ex : Amina"
                  className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-4 text-sm text-[#0F1E33] placeholder:text-slate-400 focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 focus:outline-none"
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: Phone Number */}
        {step === 3 && (
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#0F1E33] mb-1.5">
              Numéro de téléphone
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed mb-6">
              {settings.phonePromptMessage}
            </p>
            <div>
              <label
                htmlFor="reg-phone"
                className="block text-sm font-medium text-[#0F1E33] mb-1.5"
              >
                Numéro de téléphone <span className="text-red-600">*</span>
              </label>
              <input
                id="reg-phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                maxLength={25}
                value={draft.phone}
                onChange={(e) => updateDraft({ phone: e.target.value })}
                placeholder="Ex : 96522262 ou +227 96522262"
                className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-4 font-mono text-sm text-[#0F1E33] placeholder:font-sans placeholder:text-slate-400 focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 focus:outline-none tabular-nums"
              />
              <p className="mt-2 text-xs text-slate-500">
                Ce numéro permettra au responsable de vous prévenir sur WhatsApp ou par appel.
              </p>
            </div>
          </div>
        )}

        {/* STEP 4: Class & Series */}
        {step === 4 && (
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#0F1E33] mb-1.5">
              Classe et série
            </h1>
            <p className="text-sm text-slate-600 mb-6">
              Sélectionnez votre niveau scolaire actuel pour rejoindre le bon groupe de renforcement.
            </p>
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="reg-class"
                  className="block text-sm font-medium text-[#0F1E33] mb-1.5"
                >
                  Classe <span className="text-red-600">*</span>
                </label>
                <select
                  id="reg-class"
                  value={draft.className}
                  onChange={(e) => updateDraft({ className: e.target.value })}
                  className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-4 text-sm text-[#0F1E33] focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 focus:outline-none"
                >
                  <option value="">Sélectionnez votre classe</option>
                  {settings.availableClasses.map((cls) => (
                    <option key={cls} value={cls}>
                      {cls}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="reg-series"
                  className="block text-sm font-medium text-[#0F1E33] mb-1.5"
                >
                  Série <span className="text-red-600">*</span>
                </label>
                <select
                  id="reg-series"
                  value={draft.series}
                  onChange={(e) => updateDraft({ series: e.target.value })}
                  className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-4 text-sm text-[#0F1E33] focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 focus:outline-none"
                >
                  <option value="">Sélectionnez votre série</option>
                  {settings.availableSeries.map((ser) => (
                    <option key={ser} value={ser}>
                      {ser}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        )}

        {/* STEP 5: Payment Instructions */}
        {step === 5 && (
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#0F1E33] mb-2">
              {settings.paymentTitle}
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed mb-6">
              Veuillez effectuer un dépôt de{' '}
              <strong className="text-[#0F1E33]">
                {formatAmount(settings.paymentAmount, settings.paymentCurrency)}
              </strong>{' '}
              sur ce numéro :
            </p>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 sm:p-6 mb-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div>
                  <p className="text-xs font-medium text-slate-500 mb-1">Montant à déposer</p>
                  <p className="font-mono text-2xl sm:text-3xl font-bold text-[#0F1E33] tabular-nums tracking-tight">
                    {new Intl.NumberFormat('fr-FR').format(settings.paymentAmount)}
                    <span className="ml-1.5 font-sans text-lg sm:text-xl font-semibold text-slate-600">
                      {settings.paymentCurrency}
                    </span>
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-500 mb-1">Numéro de dépôt</p>
                  <div className="flex items-center gap-2.5">
                    <p className="font-mono text-2xl sm:text-3xl font-bold text-[#1D4ED8] tabular-nums tracking-tight">
                      {settings.depositNumber}
                    </p>
                    <button
                      type="button"
                      onClick={handleCopyDeposit}
                      className="min-h-[38px] px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-[#0F1E33] hover:bg-slate-100 inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      aria-label="Copier le numéro de dépôt"
                    >
                      {copiedDeposit ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                          Copié
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          Copier
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3.5 text-sm text-amber-900 leading-relaxed">
              {settings.paymentNote}
            </div>
          </div>
        )}

        {/* STEP 6: Upload Receipt Proof */}
        {step === 6 && (
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#0F1E33] mb-1.5">
              JUSTIFICATIF DU DÉPÔT
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed mb-6">
              {settings.receiptPromptMessage}
            </p>

            {/* Hidden inputs for Gallery and Camera */}
            <input
              ref={galleryInputRef}
              type="file"
              accept="image/jpeg,image/jpg,image/png,image/webp"
              className="hidden"
              onChange={(e) => handleFileSelected(e.target.files?.[0])}
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => handleFileSelected(e.target.files?.[0])}
            />

            {!draft.receiptDataUrl ? (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={processingImage}
                    onClick={() => galleryInputRef.current?.click()}
                    className="min-h-[112px] rounded-xl border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 hover:border-[#1D4ED8] transition-colors flex flex-col items-center justify-center gap-2 p-4 text-center cursor-pointer disabled:opacity-50"
                  >
                    <ImagePlus className="h-6 w-6 text-[#1D4ED8]" aria-hidden="true" />
                    <span className="text-sm font-semibold text-[#0F1E33]">
                      Choisir depuis la galerie
                    </span>
                    <span className="text-xs text-slate-500">JPG, JPEG, PNG ou WEBP</span>
                  </button>

                  <button
                    type="button"
                    disabled={processingImage}
                    onClick={() => cameraInputRef.current?.click()}
                    className="min-h-[112px] rounded-xl border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 hover:border-[#1D4ED8] transition-colors flex flex-col items-center justify-center gap-2 p-4 text-center cursor-pointer disabled:opacity-50"
                  >
                    <Camera className="h-6 w-6 text-[#1D4ED8]" aria-hidden="true" />
                    <span className="text-sm font-semibold text-[#0F1E33]">
                      Prendre une photo
                    </span>
                    <span className="text-xs text-slate-500">Appareil photo du téléphone</span>
                  </button>
                </div>

                {processingImage && (
                  <div className="flex items-center justify-center gap-2 py-3 text-sm text-slate-600">
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Optimisation de la photo en cours...
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="relative rounded-xl border border-slate-200 bg-slate-50 overflow-hidden">
                  <img
                    src={draft.receiptDataUrl}
                    alt="Aperçu du reçu de dépôt"
                    className="w-full max-h-[320px] object-contain bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setPreviewOpen(true)}
                    className="absolute top-3 right-3 h-9 px-3 rounded-lg bg-[#0F1E33]/85 text-white text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#0F1E33] cursor-pointer"
                    aria-label="Agrandir l'aperçu du reçu"
                  >
                    <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Agrandir
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <p className="text-xs text-slate-500 truncate max-w-[260px]">
                    {draft.receiptFileName} ·{' '}
                    <span className="font-mono tabular-nums">
                      {Math.max(1, Math.round(draft.receiptSizeBytes / 1024))} Ko
                    </span>
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => galleryInputRef.current?.click()}
                      className="min-h-[40px] px-3 rounded-lg border border-slate-300 text-xs font-medium text-[#0F1E33] hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      Changer la photo
                    </button>
                    <button
                      type="button"
                      onClick={handleRemoveReceipt}
                      className="min-h-[40px] px-3 rounded-lg border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Supprimer
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Quick recap before submit */}
            <div className="mt-6 pt-5 border-t border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <p className="text-slate-500">Élève</p>
                <p className="font-semibold text-[#0F1E33] truncate">
                  {draft.lastName} {draft.firstName}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Téléphone</p>
                <p className="font-mono font-semibold text-[#0F1E33] tabular-nums truncate">
                  {draft.phone}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Classe / Série</p>
                <p className="font-semibold text-[#0F1E33] truncate">
                  {draft.className} · {draft.series}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Montant</p>
                <p className="font-mono font-semibold text-[#0F1E33] tabular-nums">
                  {formatAmount(settings.paymentAmount, settings.paymentCurrency)}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Navigation Footer */}
        <div className="mt-8 pt-5 border-t border-slate-100 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleBack}
            disabled={submitting}
            className="min-h-[46px] px-4 sm:px-5 rounded-xl border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            Retour
          </button>

          {step < 5 && (
            <button
              type="button"
              onClick={handleNext}
              className="min-h-[46px] px-6 rounded-xl bg-[#0F1E33] text-white text-sm font-semibold hover:bg-[#1a2f4d] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              Suivant
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </button>
          )}

          {step === 5 && (
            <button
              type="button"
              onClick={handleNext}
              className="min-h-[46px] px-5 sm:px-6 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1e40af] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              J&apos;AI EFFECTUÉ MON DÉPÔT
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </button>
          )}

          {step === 6 && (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting || processingImage}
              className="min-h-[46px] px-5 sm:px-6 rounded-xl bg-[#0F1E33] text-white text-sm font-semibold hover:bg-[#1a2f4d] transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Enregistrement...
                </>
              ) : (
                'CONFIRMER MON INSCRIPTION'
              )}
            </button>
          )}
        </div>
      </section>

      {previewOpen && draft.receiptDataUrl && (
        <ImageLightbox
          src={draft.receiptDataUrl}
          fileName={draft.receiptFileName}
          title="Aperçu du reçu de dépôt"
          onClose={() => setPreviewOpen(false)}
        />
      )}
    </main>
  );
}
