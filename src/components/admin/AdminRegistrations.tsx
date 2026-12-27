import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  MessageCircle,
  Search,
  Trash2,
} from 'lucide-react';
import type {
  PlatformSettings,
  RegistrationRecord,
  RegistrationStatus,
} from '../../types';
import {
  buildAdminToStudentMessage,
  buildTrackingUrl,
  buildWhatsAppLink,
  filterRegistrations,
  formatAmount,
  formatShortDateFr,
} from '../../utils/mzak';
import { ConfirmModal } from '../ConfirmModal';
import { StatusBadge } from '../StatusBadge';

interface AdminRegistrationsProps {
  records: RegistrationRecord[];
  settings: PlatformSettings;
  onSelectRecord: (record: RegistrationRecord) => void;
  onDeleteRecord: (id: string) => Promise<void>;
}

const FILTER_TABS: Array<{ key: 'all' | RegistrationStatus; label: string }> = [
  { key: 'all', label: 'Toutes' },
  { key: 'pending', label: 'En attente' },
  { key: 'confirmed', label: 'Confirmées' },
  { key: 'rejected', label: 'Refusées' },
];

export function AdminRegistrations({
  records,
  settings,
  onSelectRecord,
  onDeleteRecord,
}: AdminRegistrationsProps) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | RegistrationStatus>('all');
  const [copiedId, setCopiedId] = useState<string>('');
  const [pendingDelete, setPendingDelete] = useState<RegistrationRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filtered = useMemo(
    () => filterRegistrations(records, query, statusFilter),
    [records, query, statusFilter]
  );

  const handleCopy = async (code: string) => {
    try {
      const url = buildTrackingUrl(window.location.origin, code);
      await navigator.clipboard.writeText(url);
      setCopiedId(code);
      window.setTimeout(() => setCopiedId(''), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await onDeleteRecord(pendingDelete.id);
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4 animate-step-in">
      {/* Toolbar: Search & Status Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search
            className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher par nom, code ou téléphone..."
            aria-label="Rechercher un élève"
            className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-slate-300 bg-white text-sm text-[#0F1E33] placeholder:text-slate-400 focus:border-[#1D4ED8] focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl overflow-x-auto">
          {FILTER_TABS.map((tab) => {
            const active = statusFilter === tab.key;
            const count =
              tab.key === 'all'
                ? records.length
                : records.filter((r) => r.status === tab.key).length;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-white text-[#0F1E33] shadow-sm'
                    : 'text-slate-600 hover:text-[#0F1E33]'
                }`}
              >
                {tab.label}{' '}
                <span className="font-mono tabular-nums text-slate-400 ml-0.5">
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Empty / No matches */}
      {filtered.length === 0 ? (
        <div className="rounded-xl bg-white border border-slate-200 p-10 text-center">
          <p className="text-sm font-semibold text-[#0F1E33] mb-1">
            {records.length === 0
              ? "Aucune inscription enregistrée"
              : 'Aucun dossier ne correspond à votre recherche'}
          </p>
          <p className="text-xs text-slate-500">
            {records.length === 0
              ? 'Les dossiers soumis par les élèves apparaîtront ici automatiquement.'
              : 'Modifiez votre recherche ou changez le filtre de statut.'}
          </p>
        </div>
      ) : (
        <>
          {/* Desktop Data Table */}
          <div className="hidden md:block rounded-xl bg-white border border-slate-200 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Élève</th>
                  <th className="py-3 px-4">Code de suivi</th>
                  <th className="py-3 px-4">Téléphone</th>
                  <th className="py-3 px-4">Classe / Série</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Statut</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((rec) => {
                  const trackingUrl = buildTrackingUrl(
                    window.location.origin,
                    rec.trackingCode
                  );
                  const waHref = buildWhatsAppLink(
                    rec.phone,
                    buildAdminToStudentMessage({
                      platformName: settings.platformName,
                      firstName: rec.firstName,
                      lastName: rec.lastName,
                      trackingCode: rec.trackingCode,
                      status: rec.status,
                      rejectionReason: rec.rejectionReason,
                      trackingUrl,
                    })
                  );
                  return (
                    <tr
                      key={rec.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => onSelectRecord(rec)}
                          className="font-semibold text-[#0F1E33] hover:text-[#1D4ED8] text-left cursor-pointer"
                        >
                          {rec.lastName} {rec.firstName}
                        </button>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {rec.trackingCode}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {rec.phone}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                        {rec.className} · {rec.series}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                        {formatShortDateFr(rec.createdAt)}
                      </td>
                      <td className="py-3 px-4">
                        <StatusBadge status={rec.status} compact />
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => onSelectRecord(rec)}
                            className="h-8 w-8 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-[#0F1E33] flex items-center justify-center cursor-pointer"
                            title="Consulter les détails"
                            aria-label={`Consulter ${rec.lastName} ${rec.firstName}`}
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <a
                            href={waHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="h-8 w-8 rounded-lg text-[#16A34A] hover:bg-emerald-50 flex items-center justify-center"
                            title="Prévenir sur WhatsApp"
                            aria-label={`WhatsApp ${rec.lastName} ${rec.firstName}`}
                          >
                            <MessageCircle className="h-4 w-4" />
                          </a>
                          <button
                            type="button"
                            onClick={() => handleCopy(rec.trackingCode)}
                            className="h-8 w-8 rounded-lg text-slate-600 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                            title="Copier le lien de suivi"
                            aria-label={`Copier le lien de ${rec.lastName} ${rec.firstName}`}
                          >
                            {copiedId === rec.trackingCode ? (
                              <Check className="h-4 w-4 text-emerald-700" />
                            ) : (
                              <Copy className="h-4 w-4" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDelete(rec)}
                            className="h-8 w-8 rounded-lg text-red-600 hover:bg-red-50 flex items-center justify-center cursor-pointer"
                            title="Supprimer"
                            aria-label={`Supprimer ${rec.lastName} ${rec.firstName}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Card Rows */}
          <div className="md:hidden space-y-3">
            {filtered.map((rec) => {
              const trackingUrl = buildTrackingUrl(
                window.location.origin,
                rec.trackingCode
              );
              const waHref = buildWhatsAppLink(
                rec.phone,
                buildAdminToStudentMessage({
                  platformName: settings.platformName,
                  firstName: rec.firstName,
                  lastName: rec.lastName,
                  trackingCode: rec.trackingCode,
                  status: rec.status,
                  rejectionReason: rec.rejectionReason,
                  trackingUrl,
                })
              );
              return (
                <div
                  key={rec.id}
                  className="rounded-xl bg-white border border-slate-200 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onSelectRecord(rec)}
                        className="text-sm font-bold text-[#0F1E33] text-left cursor-pointer"
                      >
                        {rec.lastName} {rec.firstName}
                      </button>
                      <p className="font-mono text-xs text-slate-500 tabular-nums mt-0.5">
                        {rec.trackingCode}
                      </p>
                    </div>
                    <StatusBadge status={rec.status} compact />
                  </div>

                  <p className="text-xs text-slate-600">
                    {rec.className} · Série {rec.series} ·{' '}
                    <span className="font-mono tabular-nums">{rec.phone}</span> ·{' '}
                    <span className="font-mono tabular-nums">
                      {formatAmount(rec.amount, rec.currency)}
                    </span>
                  </p>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onSelectRecord(rec)}
                      className="flex-1 min-h-[40px] rounded-lg bg-[#0F1E33] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      Détails
                    </button>
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[40px] px-3 rounded-lg bg-[#16A34A] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                      aria-label={`WhatsApp ${rec.lastName} ${rec.firstName}`}
                    >
                      <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                    <button
                      type="button"
                      onClick={() => handleCopy(rec.trackingCode)}
                      className="min-h-[40px] px-3 rounded-lg border border-slate-300 text-slate-700 inline-flex items-center justify-center cursor-pointer"
                      aria-label={`Copier le lien de ${rec.lastName} ${rec.firstName}`}
                    >
                      {copiedId === rec.trackingCode ? (
                        <Check className="h-3.5 w-3.5 text-emerald-700" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingDelete(rec)}
                      className="min-h-[40px] px-3 rounded-lg border border-red-200 text-red-700 inline-flex items-center justify-center cursor-pointer"
                      aria-label={`Supprimer ${rec.lastName} ${rec.firstName}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {pendingDelete && (
        <ConfirmModal
          title="Supprimer cette inscription ?"
          description={`Le dossier de ${pendingDelete.lastName} ${pendingDelete.firstName} (${pendingDelete.trackingCode}) et son justificatif seront définitivement supprimés.`}
          confirmLabel="Supprimer définitivement"
          cancelLabel="Annuler"
          danger
          loading={deleting}
          onConfirm={() => void confirmDelete()}
          onCancel={() => setPendingDelete(null)}
        />
      )}
    </div>
  );
}
