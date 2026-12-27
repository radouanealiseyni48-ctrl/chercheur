import { CheckCircle2, Clock, XCircle } from 'lucide-react';
import type { RegistrationStatus } from '../types';
import { getStatusLabel } from '../utils/mzak';

interface StatusBadgeProps {
  status: RegistrationStatus;
  compact?: boolean;
}

export function StatusBadge({ status, compact = false }: StatusBadgeProps) {
  const label = getStatusLabel(status);

  if (status === 'confirmed') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 font-semibold whitespace-nowrap shrink-0 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 ${
          compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
        }`}
      >
        <CheckCircle2 className={compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} aria-hidden="true" />
        {label}
      </span>
    );
  }

  if (status === 'rejected') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 font-semibold whitespace-nowrap shrink-0 rounded-md bg-red-50 text-red-800 border border-red-200 ${
          compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
        }`}
      >
        <XCircle className={compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} aria-hidden="true" />
        {label}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-semibold whitespace-nowrap shrink-0 rounded-md bg-amber-50 text-amber-800 border border-amber-200 ${
        compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
      }`}
    >
      <Clock className={compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} aria-hidden="true" />
      {label}
    </span>
  );
}
