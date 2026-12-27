import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Check, Copy, Link2, Users } from 'lucide-react';
import type {
  DashboardStats,
  PlatformSettings,
  RegistrationRecord,
} from '../../types';
import { formatAmount, formatDateTimeFr } from '../../utils/mzak';
import { StatusBadge } from '../StatusBadge';

interface AdminOverviewProps {
  stats: DashboardStats;
  records: RegistrationRecord[];
  settings: PlatformSettings;
  onSelectRecord: (record: RegistrationRecord) => void;
  onViewAll: () => void;
}

export function AdminOverview({
  stats,
  records,
  settings,
  onSelectRecord,
  onViewAll,
}: AdminOverviewProps) {
  const [copiedPublicLink, setCopiedPublicLink] = useState(false);
  const publicUrl = `${window.location.origin}/`;

  const handleCopyPublicLink = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopiedPublicLink(true);
      window.setTimeout(() => setCopiedPublicLink(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const recent = records.slice(0, 6);

  return (
    <div className="space-y-6 animate-step-in">
      {/* Shareable student link strip */}
      <div className="rounded-xl bg-white border border-slate-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-10 w-10 rounded-lg bg-[#1D4ED8]/10 text-[#1D4ED8] flex items-center justify-center shrink-0">
            <Link2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">
              Lien d&apos;inscription à partager aux élèves
            </p>
            <p className="font-mono text-sm font-semibold text-[#0F1E33] truncate">
              {publicUrl}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleCopyPublicLink}
          className="min-h-[42px] px-4 rounded-lg bg-[#0F1E33] hover:bg-[#1a2f4d] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
        >
          {copiedPublicLink ? (
            <>
              <Check className="h-4 w-4 text-emerald-300" aria-hidden="true" />
              Lien copié
            </>
          ) : (
            <>
              <Copy className="h-4 w-4" aria-hidden="true" />
              Copier le lien
            </>
          )}
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        <div className="rounded-xl bg-white border border-slate-200 p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500 mb-1.5">Total inscrits</p>
          <p className="font-mono text-2xl sm:text-3xl font-bold text-[#0F1E33] tabular-nums">
            {stats.total}
          </p>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 p-4 sm:p-5">
          <p className="text-xs font-medium text-amber-700 mb-1.5">En attente</p>
          <p className="font-mono text-2xl sm:text-3xl font-bold text-amber-700 tabular-nums">
            {stats.pending}
          </p>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 p-4 sm:p-5">
          <p className="text-xs font-medium text-emerald-700 mb-1.5">Confirmées</p>
          <p className="font-mono text-2xl sm:text-3xl font-bold text-emerald-700 tabular-nums">
            {stats.confirmed}
          </p>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 p-4 sm:p-5">
          <p className="text-xs font-medium text-red-700 mb-1.5">Refusées</p>
          <p className="font-mono text-2xl sm:text-3xl font-bold text-red-700 tabular-nums">
            {stats.rejected}
          </p>
        </div>

        <div className="col-span-2 lg:col-span-1 rounded-xl bg-white border border-slate-200 p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500 mb-1.5">
            Paiements déclarés
          </p>
          <p className="font-mono text-xl sm:text-2xl font-bold text-[#0F1E33] tabular-nums truncate">
            {formatAmount(stats.totalDeclaredAmount, settings.paymentCurrency)}
          </p>
        </div>
      </div>

      {/* Empty state if genuinely zero registrations */}
      {records.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-8 sm:p-12 text-center">
          <div className="mx-auto h-12 w-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mb-3">
            <Users className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="text-base font-semibold text-[#0F1E33] mb-1.5">
            Aucune inscription enregistrée pour le moment
          </h2>
          <p className="text-sm text-slate-500 max-w-md mx-auto leading-relaxed mb-5">
            Partagez le lien d&apos;inscription ci-dessus avec vos élèves. Chaque nouveau dossier apparaîtra automatiquement ici en temps réel.
          </p>
          <button
            type="button"
            onClick={handleCopyPublicLink}
            className="min-h-[42px] px-5 rounded-lg border border-slate-300 text-sm font-medium text-[#0F1E33] hover:bg-slate-50 inline-flex items-center gap-2 cursor-pointer"
          >
            <Copy className="h-4 w-4" aria-hidden="true" />
            Copier le lien d&apos;inscription
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Bar chart by class */}
          <div className="lg:col-span-7 rounded-xl bg-white border border-slate-200 p-5">
            <h2 className="text-sm font-semibold text-[#0F1E33] mb-4">
              Inscriptions par classe
            </h2>
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.byClass} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: '#475569', fontSize: 12 }}
                    axisLine={{ stroke: '#CBD5E1' }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: '#64748B', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: '#F1F5F9' }}
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #E2E8F0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" name="Élèves" fill="#1D4ED8" radius={[6, 6, 0, 0]} maxBarSize={44} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Status distribution bars */}
          <div className="lg:col-span-5 rounded-xl bg-white border border-slate-200 p-5 flex flex-col justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#0F1E33] mb-4">
                Répartition des statuts
              </h2>
              <div className="space-y-4">
                {stats.byStatus.map((item) => {
                  const pct = stats.total > 0 ? Math.round((item.value / stats.total) * 100) : 0;
                  const barColor =
                    item.key === 'confirmed'
                      ? 'bg-emerald-600'
                      : item.key === 'rejected'
                      ? 'bg-red-600'
                      : 'bg-amber-500';
                  return (
                    <div key={item.key}>
                      <div className="flex items-center justify-between text-xs font-medium mb-1.5">
                        <span className="text-[#0F1E33]">{item.name}</span>
                        <span className="font-mono text-slate-600 tabular-nums">
                          {item.value} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${barColor} transition-all duration-300`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between text-xs">
              <span className="text-slate-500">Montant confirmé</span>
              <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                {formatAmount(stats.confirmedAmount, settings.paymentCurrency)}
              </span>
            </div>
          </div>

          {/* Latest registrations list */}
          <div className="lg:col-span-12 rounded-xl bg-white border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#0F1E33]">
                Dernières inscriptions
              </h2>
              <button
                type="button"
                onClick={onViewAll}
                className="text-xs font-semibold text-[#1D4ED8] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                Voir tout
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {recent.map((rec) => (
                <button
                  key={rec.id}
                  type="button"
                  onClick={() => onSelectRecord(rec)}
                  className="w-full px-5 py-3.5 hover:bg-slate-50 transition-colors flex flex-wrap items-center justify-between gap-3 text-left cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0F1E33] truncate">
                      {rec.lastName} {rec.firstName}
                    </p>
                    <p className="text-xs text-slate-500">
                      <span className="font-mono tabular-nums">{rec.trackingCode}</span> · {rec.className} · Série {rec.series} · {formatDateTimeFr(rec.createdAt)}
                    </p>
                  </div>
                  <StatusBadge status={rec.status} compact />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
