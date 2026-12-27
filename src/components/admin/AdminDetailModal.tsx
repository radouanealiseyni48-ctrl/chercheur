import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  FileText,
  Loader2,
  Maximize2,
  MessageCircle,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  fetchReceiptByRegistrationId,
  updateRegistrationStatus,
} from '../../lib/mzakService';
import type {
  PlatformSettings,
  ReceiptRecord,
  RegistrationRecord,
} from '../../types';
import { downloadDataUrl } from '../../utils/image';
import {
  buildAdminToStudentMessage,
  buildTrackingUrl,
  buildWhatsAppLink,
  canDownloadOfficialReceipt,
  formatAmount,
  formatDateTimeFr,
} from '../../utils/mzak';
import { generateOfficialReceiptPdf } from '../../utils/pdf';
import { ConfirmModal } from '../ConfirmModal';
import { ImageLightbox } from '../ImageLightbox';
import { StatusBadge } from '../StatusBadge';

interface AdminDetailModalProps {
  adminToken: string;
  registration: RegistrationRecord;
  settings: PlatformSettings;
  onClose: () => void;
  onUpdated: (updated: RegistrationRecord) => void;
  onDeleted: (registrationId: string) => Promise<void>;
}

export function AdminDetailModal({
  adminToken,
  registration,
  settings,
  onClose,
  onUpdated,
  onDeleted,
}: AdminDetailModalProps) {
  const [receipt, setReceipt] = useState<ReceiptRecord | null>(null);
  const [loadingReceipt, setLoadingReceipt] = useState(true);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [rejectMode, setRejectMode] = useState(false);
  const [rejectionReason, setRejectionReason] = useState(registration.rejectionReason || '');
  const [busyAction, setBusyAction] = useState<string>('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  useEffect(() => {
    let active = true;
    setLoadingReceipt(true);
    fetchReceiptByRegistrationId(registration.id)
      .then((rec) => {
        if (active) setReceipt(rec);
      })
      .catch(() => {
        if (active) setReceipt(null);
      })
      .finally(() => {
        if (active) setLoadingReceipt(false);
      });
    return () => {
      active = false;
    };
  }, [registration.id]);

  useEffect(() => {
    setRejectionReason(registration.rejectionReason || '');
    setRejectMode(false);
    setError('');
  }, [registration.id, registration.status, registration.rejectionReason]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !lightboxOpen && !confirmDeleteOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, lightboxOpen, confirmDeleteOpen]);

  const trackingUrl = buildTrackingUrl(window.location.origin, registration.trackingCode);

  const whatsappUrl = buildWhatsAppLink(
    registration.phone,
    buildAdminToStudentMessage({
      platformName: settings.platformName,
      firstName: registration.firstName,
      lastName: registration.lastName,
      trackingCode: registration.trackingCode,
      status: registration.status,
      rejectionReason: registration.rejectionReason,
      trackingUrl,
    })
  );

  const handleStatusChange = async (
    nextStatus: 'pending' | 'confirmed' | 'rejected'
  ) => {
    if (nextStatus === 'rejected' && !rejectionReason.trim()) {
      setError('Veuillez saisir un motif de refus avant de confirmer le refus.');
      return;
    }

    setBusyAction(nextStatus);
    setError('');
    setNotice('');
    try {
      const updated = await updateRegistrationStatus({
        adminToken,
        registrationId: registration.id,
        status: nextStatus,
        rejectionReason: nextStatus === 'rejected' ? rejectionReason : '',
      });
      onUpdated(updated);
      setRejectMode(false);
      setNotice(
        nextStatus === 'confirmed'
          ? "Inscription validée. L'élève peut désormais télécharger sa quittance."
          : nextStatus === 'rejected'
          ? "Inscription refusée avec succès."
          : "Le dossier a été remis en attente."
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de mettre à jour le statut.'
      );
    } finally {
      setBusyAction('');
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(trackingUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setError('Impossible de copier automatiquement le lien.');
    }
  };

  const handleDownloadPdf = async () => {
    if (!canDownloadOfficialReceipt(registration.status)) return;
    setBusyAction('pdf');
    setError('');
    try {
      await generateOfficialReceiptPdf({ registration, receipt, settings });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de générer la quittance PDF.'
      );
    } finally {
      setBusyAction('');
    }
  };

  const handleConfirmDelete = async () => {
    setBusyAction('delete');
    setError('');
    try {
      await onDeleted(registration.id);
      setConfirmDeleteOpen(false);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de supprimer ce dossier.'
      );
      setBusyAction('');
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-40 flex items-center justify-center bg-[#0F1E33]/55 backdrop-blur-[2px] p-3 sm:p-6 overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-labelledby="detail-modal-title"
        onClick={onClose}
      >
        <div
          className="w-full max-w-4xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden my-auto animate-step-in max-h-[92vh] flex flex-col"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Modal Header */}
          <div className="px-5 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 bg-white shrink-0">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5 mb-0.5">
                <h2
                  id="detail-modal-title"
                  className="text-lg font-bold text-[#0F1E33] truncate"
                >
                  {registration.lastName} {registration.firstName}
                </h2>
                <StatusBadge status={registration.status} compact />
              </div>
              <p className="font-mono text-xs text-slate-500 tabular-nums">
                {registration.trackingCode} · Inscrit le {formatDateTimeFr(registration.createdAt)}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="h-9 w-9 rounded-lg text-slate-500 hover:bg-slate-100 flex items-center justify-center shrink-0 cursor-pointer"
              aria-label="Fermer la fenêtre de détails"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Modal Body */}
          <div className="overflow-y-auto p-5 sm:p-6 space-y-6">
            {error && (
              <div
                className="flex items-start gap-2.5 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-800"
                role="alert"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}
            {notice && (
              <div className="flex items-start gap-2.5 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{notice}</span>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left: Student Information & Validation Controls */}
              <div className="lg:col-span-6 space-y-5">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="text-xs text-slate-500 mb-0.5">Nom</p>
                    <p className="font-semibold text-[#0F1E33]">{registration.lastName}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 mb-0.5">Prénom</p>
                    <p className="font-semibold text-[#0F1E33]">{registration.firstName}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 mb-0.5">Téléphone</p>
                    <p className="font-mono font-semibold text-[#0F1E33] tabular-nums">
                      {registration.phone}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 mb-0.5">Montant déclaré</p>
                    <p className="font-mono font-semibold text-[#0F1E33] tabular-nums">
                      {formatAmount(registration.amount, registration.currency)}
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
                    <p className="text-xs text-slate-500 mb-0.5">Numéro de dépôt</p>
                    <p className="font-mono font-medium text-slate-700 tabular-nums">
                      {registration.depositNumber}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 mb-0.5">Dernière mise à jour</p>
                    <p className="font-mono text-xs font-medium text-slate-700 tabular-nums">
                      {formatDateTimeFr(registration.updatedAt)}
                    </p>
                  </div>
                </div>

                {registration.status === 'rejected' && registration.rejectionReason && (
                  <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-900">
                    <p className="text-xs font-semibold text-red-700 mb-0.5">
                      Motif de refus enregistré
                    </p>
                    <p>{registration.rejectionReason}</p>
                  </div>
                )}

                {/* Validation Controls */}
                <div className="space-y-3">
                  <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Décision administrative
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {registration.status !== 'confirmed' && (
                      <button
                        type="button"
                        disabled={Boolean(busyAction)}
                        onClick={() => void handleStatusChange('confirmed')}
                        className="min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {busyAction === 'confirmed' ? (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        )}
                        Valider l&apos;inscription
                      </button>
                    )}

                    {registration.status !== 'rejected' && (
                      <button
                        type="button"
                        disabled={Boolean(busyAction)}
                        onClick={() => setRejectMode((v) => !v)}
                        className="min-h-[44px] px-4 rounded-xl bg-red-700 hover:bg-red-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                      >
                        <XCircle className="h-4 w-4" aria-hidden="true" />
                        Refuser l&apos;inscription
                      </button>
                    )}

                    {registration.status !== 'pending' && (
                      <button
                        type="button"
                        disabled={Boolean(busyAction)}
                        onClick={() => void handleStatusChange('pending')}
                        className="min-h-[44px] px-4 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {busyAction === 'pending' ? (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <Clock className="h-4 w-4" aria-hidden="true" />
                        )}
                        Remettre en attente
                      </button>
                    )}
                  </div>

                  {rejectMode && (
                    <div className="rounded-xl border border-red-200 bg-red-50/70 p-4 space-y-3">
                      <label
                        htmlFor="rejection-reason"
                        className="block text-xs font-semibold text-red-900"
                      >
                        Motif du refus (visible par l&apos;élève)
                      </label>
                      <textarea
                        id="rejection-reason"
                        rows={3}
                        maxLength={500}
                        value={rejectionReason}
                        onChange={(e) => setRejectionReason(e.target.value)}
                        placeholder="Ex : La photo du reçu est illisible, ou le montant déposé ne correspond pas aux 500 FCFA requis."
                        className="w-full rounded-lg border border-red-200 bg-white px-3 py-2 text-sm text-[#0F1E33] focus:border-red-500 focus:outline-none"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setRejectMode(false)}
                          className="px-3 py-2 rounded-lg text-xs font-medium text-slate-700 hover:bg-white cursor-pointer"
                        >
                          Annuler
                        </button>
                        <button
                          type="button"
                          disabled={busyAction === 'rejected'}
                          onClick={() => void handleStatusChange('rejected')}
                          className="px-4 py-2 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                        >
                          {busyAction === 'rejected' && (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          )}
                          Confirmer le refus
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Right: Deposit Receipt Proof */}
              <div className="lg:col-span-6 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Photo du reçu de dépôt
                  </h3>
                  {receipt?.dataUrl && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setLightboxOpen(true)}
                        className="text-xs font-medium text-[#1D4ED8] hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Agrandir
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadDataUrl(receipt.dataUrl, receipt.fileName)}
                        className="text-xs font-medium text-[#0F1E33] hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        Télécharger
                      </button>
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 min-h-[240px] max-h-[340px] flex items-center justify-center overflow-hidden">
                  {loadingReceipt ? (
                    <div className="flex items-center gap-2 text-sm text-slate-500 p-8">
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Chargement du justificatif...
                    </div>
                  ) : receipt?.dataUrl ? (
                    <button
                      type="button"
                      onClick={() => setLightboxOpen(true)}
                      className="w-full h-full flex items-center justify-center bg-white cursor-zoom-in"
                      aria-label="Agrandir la photo du reçu"
                    >
                      <img
                        src={receipt.dataUrl}
                        alt={`Reçu de dépôt de ${registration.lastName} ${registration.firstName}`}
                        className="max-h-[320px] w-full object-contain"
                      />
                    </button>
                  ) : (
                    <p className="text-sm text-slate-500 p-6 text-center">
                      Justificatif indisponible pour ce dossier.
                    </p>
                  )}
                </div>
                <p className="text-xs text-slate-500">
                  Fichier : {registration.receiptFileName} ·{' '}
                  <span className="font-mono tabular-nums">
                    {Math.max(1, Math.round(registration.receiptSizeBytes / 1024))} Ko
                  </span>
                </p>
              </div>
            </div>
          </div>

          {/* Modal Action Footer */}
          <div className="px-5 sm:px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[42px] px-4 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                Prévenir sur WhatsApp
              </a>

              <button
                type="button"
                onClick={handleCopyLink}
                className="min-h-[42px] px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-[#0F1E33] text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
              >
                {copiedLink ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                    Lien copié
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" aria-hidden="true" />
                    Copier le lien
                  </>
                )}
              </button>

              {canDownloadOfficialReceipt(registration.status) && (
                <button
                  type="button"
                  disabled={busyAction === 'pdf'}
                  onClick={() => void handleDownloadPdf()}
                  className="min-h-[42px] px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-[#0F1E33] text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  <FileText className="h-4 w-4" aria-hidden="true" />
                  Quittance PDF
                </button>
              )}
            </div>

            <button
              type="button"
              disabled={Boolean(busyAction)}
              onClick={() => setConfirmDeleteOpen(true)}
              className="min-h-[42px] px-3.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-700 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Supprimer
            </button>
          </div>
        </div>
      </div>

      {lightboxOpen && receipt?.dataUrl && (
        <ImageLightbox
          src={receipt.dataUrl}
          fileName={receipt.fileName}
          title={`Reçu — ${registration.lastName} ${registration.firstName}`}
          onClose={() => setLightboxOpen(false)}
        />
      )}

      {confirmDeleteOpen && (
        <ConfirmModal
          title="Supprimer cette inscription ?"
          description={`Le dossier de ${registration.lastName} ${registration.firstName} (${registration.trackingCode}) et son justificatif de dépôt seront définitivement supprimés.`}
          confirmLabel="Supprimer définitivement"
          cancelLabel="Annuler"
          danger
          loading={busyAction === 'delete'}
          onConfirm={() => void handleConfirmDelete()}
          onCancel={() => setConfirmDeleteOpen(false)}
        />
      )}
    </>
  );
}
