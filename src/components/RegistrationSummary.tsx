import { useState } from 'react';
import { Check, Copy, ExternalLink, Maximize2, RotateCcw } from 'lucide-react';
import type { PlatformSettings, ReceiptRecord, RegistrationRecord } from '../types';
import { buildTrackingUrl, formatAmount, formatDateTimeFr } from '../utils/mzak';
import { ImageLightbox } from './ImageLightbox';
import { StatusBadge } from './StatusBadge';

interface RegistrationSummaryProps {
  settings: PlatformSettings;
  registration: RegistrationRecord;
  receipt: ReceiptRecord;
  onOpenTracking: (code: string) => void;
  onStartAnother: () => void;
}

export function RegistrationSummary({
  settings,
  registration,
  receipt,
  onOpenTracking,
  onStartAnother,
}: RegistrationSummaryProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const trackingUrl = buildTrackingUrl(window.location.origin, registration.trackingCode);

  const copyText = async (value: string, target: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(value);
      if (target === 'code') {
        setCopiedCode(true);
        window.setTimeout(() => setCopiedCode(false), 2000);
      } else {
        setCopiedLink(true);
        window.setTimeout(() => setCopiedLink(false), 2000);
      }
    } catch {
      // Fallback ignored; user can still select text manually
    }
  };

  return (
    <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12 animate-step-in">
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        {/* Header banner */}
        <div className="bg-[#0F1E33] px-6 sm:px-8 py-6 text-white">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <span className="text-xs font-semibold tracking-wider text-slate-300 uppercase">
              {settings.platformName} · Récapitulatif d&apos;inscription
            </span>
            <StatusBadge status={registration.status} compact />
          </div>
          <h1 className="text-2xl font-bold tracking-tight mb-2">
            Dossier enregistré avec succès
          </h1>
          <p className="text-sm text-slate-200 leading-relaxed max-w-2xl">
            {settings.pendingMessage}
          </p>
        </div>

        <div className="p-6 sm:p-8 space-y-6">
          {/* Unique tracking code & link */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl bg-slate-50 border border-slate-200 p-4 sm:p-5">
            <div>
              <p className="text-xs font-medium text-slate-500 mb-1">
                Code unique de suivi
              </p>
              <div className="flex items-center gap-2">
                <p className="font-mono text-lg sm:text-xl font-bold text-[#0F1E33] tabular-nums select-all">
                  {registration.trackingCode}
                </p>
                <button
                  type="button"
                  onClick={() => copyText(registration.trackingCode, 'code')}
                  className="h-8 px-2.5 rounded-md border border-slate-300 bg-white text-xs font-medium text-[#0F1E33] hover:bg-slate-100 inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedCode ? (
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

            <div>
              <p className="text-xs font-medium text-slate-500 mb-1">
                Lien personnel de suivi
              </p>
              <div className="flex items-center gap-2">
                <p className="font-mono text-xs text-slate-700 truncate flex-1 bg-white border border-slate-200 rounded-md px-2.5 py-2">
                  {trackingUrl}
                </p>
                <button
                  type="button"
                  onClick={() => copyText(trackingUrl, 'link')}
                  className="h-8 px-2.5 rounded-md border border-slate-300 bg-white text-xs font-medium text-[#0F1E33] hover:bg-slate-100 inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  {copiedLink ? (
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

          {/* Student information table */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm border-b border-slate-200 pb-6">
            <div>
              <p className="text-xs text-slate-500 mb-0.5">Nom et prénom</p>
              <p className="font-semibold text-[#0F1E33]">
                {registration.lastName} {registration.firstName}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 mb-0.5">Numéro de téléphone</p>
              <p className="font-mono font-semibold text-[#0F1E33] tabular-nums">
                {registration.phone}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 mb-0.5">Classe</p>
              <p className="font-semibold text-[#0F1E33]">{registration.className}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500 mb-0.5">Série</p>
              <p className="font-semibold text-[#0F1E33]">{registration.series}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500 mb-0.5">Montant déclaré</p>
              <p className="font-mono font-semibold text-[#0F1E33] tabular-nums">
                {formatAmount(registration.amount, registration.currency)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 mb-0.5">Date et heure</p>
              <p className="font-mono font-semibold text-[#0F1E33] tabular-nums">
                {formatDateTimeFr(registration.createdAt)}
              </p>
            </div>
            <div className="sm:col-span-2">
              <p className="text-xs text-slate-500 mb-1">Statut initial</p>
              <p className="text-sm font-semibold text-amber-800">
                EN ATTENTE DE VALIDATION
              </p>
            </div>
          </div>

          {/* Receipt preview */}
          <div>
            <p className="text-xs font-medium text-slate-500 mb-2">
              Photo du justificatif fourni
            </p>
            <div className="relative rounded-xl border border-slate-200 bg-slate-50 overflow-hidden">
              <img
                src={receipt.dataUrl}
                alt="Reçu de dépôt fourni"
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

          {/* Actions */}
          <div className="pt-2 flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={() => onOpenTracking(registration.trackingCode)}
              className="flex-1 min-h-[46px] px-5 rounded-xl bg-[#0F1E33] text-white text-sm font-semibold hover:bg-[#1a2f4d] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              Ouvrir ma page de suivi
            </button>
            <button
              type="button"
              onClick={onStartAnother}
              className="min-h-[46px] px-5 rounded-xl border border-slate-300 text-sm font-medium text-[#0F1E33] hover:bg-slate-50 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Nouvelle inscription
            </button>
          </div>
        </div>
      </div>

      {lightboxOpen && (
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
