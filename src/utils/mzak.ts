import {
  ALLOWED_RECEIPT_MIMES,
  MAX_RECEIPT_RAW_BYTES,
  TRACKING_ALPHABET,
  TRACKING_CODE_REGEX,
} from '../config/defaults';
import type {
  AllowedReceiptMimeType,
  DashboardStats,
  RegistrationDraft,
  RegistrationRecord,
  RegistrationStatus,
} from '../types';

/**
 * Generates an unguessable tracking code matching MZ-YYYY-XXXXXXXX
 * (31^8 ≈ 852 billion combinations) to prevent enumeration of student dossiers.
 */
export function generateTrackingCode(year: number = new Date().getFullYear()): string {
  const bytes = new Uint8Array(8);
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 8; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let suffix = '';
  for (let i = 0; i < 8; i++) {
    suffix += TRACKING_ALPHABET[bytes[i] % TRACKING_ALPHABET.length];
  }
  return `MZ-${year}-${suffix}`;
}

export function normalizeTrackingCode(raw: string): string {
  return raw.trim().toUpperCase();
}

export function isValidTrackingCode(code: string): boolean {
  return TRACKING_CODE_REGEX.test(normalizeTrackingCode(code));
}

/**
 * Validates student or deposit phone numbers (supports local 8-digit numbers like 96522262
 * and international formats like +227 96 52 22 62).
 */
export function normalizePhone(raw: string): string {
  return raw.replace(/[\s\-().]+/g, '').trim();
}

export function isValidPhone(raw: string): boolean {
  const cleaned = normalizePhone(raw);
  if (!/^\+?[0-9]{8,15}$/.test(cleaned)) {
    return false;
  }
  return true;
}

/**
 * Formats a phone number cleanly for WhatsApp wa.me links.
 * For 8-digit local numbers without country code, preserves digits directly or adds optional default prefix.
 */
export function buildWhatsAppPhoneDigits(raw: string, defaultCountryCode = '227'): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) {
    return digits.slice(2);
  }
  if (digits.length === 8 && defaultCountryCode) {
    return `${defaultCountryCode}${digits}`;
  }
  return digits;
}

export function buildWhatsAppLink(phone: string, message: string): string {
  const digits = buildWhatsAppPhoneDigits(phone);
  if (!digits) return '#';
  const encoded = encodeURIComponent(message);
  return `https://wa.me/${digits}?text=${encoded}`;
}

export function buildTrackingUrl(baseOrigin: string, trackingCode: string): string {
  const cleanBase = baseOrigin.replace(/\/+$/, '');
  return `${cleanBase}/?suivi=${encodeURIComponent(normalizeTrackingCode(trackingCode))}`;
}

export function buildRegistrationInviteUrl(baseOrigin: string): string {
  const cleanBase = baseOrigin.replace(/\/+$/, '');
  return `${cleanBase}/`;
}

export function buildStudentInviteMessage(params: {
  platformName: string;
  studentName?: string;
  amount: number;
  currency: string;
  depositNumber: string;
  registrationUrl: string;
}): string {
  const greetingName = (params.studentName || '').trim();
  const greeting = greetingName ? `Bonjour ${greetingName},` : 'Bonjour,';
  const formattedFee = formatAmount(params.amount, params.currency);
  return `${greeting}\n\nVoici le lien pour vous inscrire aux cours de renforcement ${params.platformName} (sans téléchargement) :\n${params.registrationUrl}\n\nFrais d'inscription : ${formattedFee}\nNuméro de dépôt : ${params.depositNumber}\n\nMerci de bien conserver la photo du reçu pour finaliser votre inscription.`;
}

export function buildStudentConfirmationMessage(params: {
  platformName: string;
  firstName: string;
  lastName: string;
  trackingCode: string;
  className: string;
  series: string;
}): string {
  return `Bonjour responsable ${params.platformName}, je suis ${params.lastName} ${params.firstName} (classe : ${params.className}, série : ${params.series}). Mon inscription avec le code ${params.trackingCode} a été confirmée. Merci !`;
}

export function buildAdminToStudentMessage(params: {
  platformName: string;
  firstName: string;
  lastName: string;
  trackingCode: string;
  status: RegistrationStatus;
  rejectionReason?: string;
  trackingUrl: string;
}): string {
  const fullName = `${params.firstName} ${params.lastName}`.trim();
  if (params.status === 'confirmed') {
    return `Bonjour ${fullName}, félicitations ! Votre inscription aux cours de renforcement ${params.platformName} (code ${params.trackingCode}) est CONFIRMÉE. Consultez votre dossier et téléchargez votre quittance ici : ${params.trackingUrl}`;
  }
  if (params.status === 'rejected') {
    const reasonText = params.rejectionReason
      ? ` Motif : ${params.rejectionReason}.`
      : '';
    return `Bonjour ${fullName}, votre inscription ${params.platformName} (code ${params.trackingCode}) n'a pas pu être validée.${reasonText} Consultez les détails ici : ${params.trackingUrl}`;
  }
  return `Bonjour ${fullName}, votre dossier d'inscription ${params.platformName} (code ${params.trackingCode}) est en cours d'examen. Suivez son avancement ici : ${params.trackingUrl}`;
}

export function validateReceiptFile(file: {
  type: string;
  size: number;
  name?: string;
}): { ok: true; mimeType: AllowedReceiptMimeType } | { ok: false; error: string } {
  const rawType = (file.type || '').toLowerCase();
  const ext = (file.name || '').split('.').pop()?.toLowerCase() ?? '';
  let resolvedMime = rawType;

  if (!resolvedMime && ext) {
    if (ext === 'jpg' || ext === 'jpeg') resolvedMime = 'image/jpeg';
    else if (ext === 'png') resolvedMime = 'image/png';
    else if (ext === 'webp') resolvedMime = 'image/webp';
  }

  if (!ALLOWED_RECEIPT_MIMES.includes(resolvedMime as AllowedReceiptMimeType)) {
    return {
      ok: false,
      error: 'Format non pris en charge. Veuillez choisir une image JPG, JPEG, PNG ou WEBP.',
    };
  }
  if (file.size <= 0) {
    return {
      ok: false,
      error: 'Le fichier sélectionné semble vide. Veuillez en choisir un autre.',
    };
  }
  if (file.size > MAX_RECEIPT_RAW_BYTES) {
    return {
      ok: false,
      error: 'La photo dépasse la taille maximale autorisée (10 Mo).',
    };
  }
  return { ok: true, mimeType: resolvedMime as AllowedReceiptMimeType };
}

export function validateDraftStep(
  step: number,
  draft: RegistrationDraft
): { ok: true } | { ok: false; error: string } {
  if (step === 2) {
    if (!draft.lastName.trim()) {
      return { ok: false, error: 'Veuillez saisir votre nom de famille.' };
    }
    if (draft.lastName.trim().length > 80) {
      return { ok: false, error: 'Le nom ne doit pas dépasser 80 caractères.' };
    }
    if (!draft.firstName.trim()) {
      return { ok: false, error: 'Veuillez saisir votre prénom.' };
    }
    if (draft.firstName.trim().length > 80) {
      return { ok: false, error: 'Le prénom ne doit pas dépasser 80 caractères.' };
    }
  }

  if (step === 3) {
    if (!draft.phone.trim()) {
      return { ok: false, error: 'Veuillez renseigner votre numéro de téléphone.' };
    }
    if (!isValidPhone(draft.phone)) {
      return {
        ok: false,
        error: 'Numéro invalide. Saisissez entre 8 et 15 chiffres (ex : 96522262 ou +227 96522262).',
      };
    }
  }

  if (step === 4) {
    if (!draft.className.trim()) {
      return { ok: false, error: 'Veuillez sélectionner votre classe.' };
    }
    if (!draft.series.trim()) {
      return { ok: false, error: 'Veuillez sélectionner votre série.' };
    }
  }

  if (step === 6) {
    if (!draft.receiptDataUrl || !draft.receiptMimeType || !draft.receiptFileName) {
      return {
        ok: false,
        error: 'Veuillez ajouter la photo du reçu de votre dépôt avant de confirmer.',
      };
    }
  }

  return { ok: true };
}

export function canDownloadOfficialReceipt(status: RegistrationStatus): boolean {
  return status === 'confirmed';
}

export function getStatusLabel(status: RegistrationStatus): string {
  switch (status) {
    case 'confirmed':
      return 'CONFIRMÉE';
    case 'rejected':
      return 'REFUSÉE';
    default:
      return 'EN ATTENTE';
  }
}

export function computeDashboardStats(records: RegistrationRecord[]): DashboardStats {
  let pending = 0;
  let confirmed = 0;
  let rejected = 0;
  let totalDeclaredAmount = 0;
  let confirmedAmount = 0;
  const classCounts = new Map<string, number>();

  for (const r of records) {
    totalDeclaredAmount += Number.isFinite(r.amount) ? r.amount : 0;
    if (r.status === 'pending') pending++;
    else if (r.status === 'confirmed') {
      confirmed++;
      confirmedAmount += Number.isFinite(r.amount) ? r.amount : 0;
    } else if (r.status === 'rejected') rejected++;

    const cls = r.className || 'Non précisée';
    classCounts.set(cls, (classCounts.get(cls) ?? 0) + 1);
  }

  const byClass = Array.from(classCounts.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  return {
    total: records.length,
    pending,
    confirmed,
    rejected,
    totalDeclaredAmount,
    confirmedAmount,
    byClass,
    byStatus: [
      { name: 'En attente', value: pending, key: 'pending' },
      { name: 'Confirmées', value: confirmed, key: 'confirmed' },
      { name: 'Refusées', value: rejected, key: 'rejected' },
    ],
  };
}

export function filterRegistrations(
  records: RegistrationRecord[],
  query: string,
  statusFilter: 'all' | RegistrationStatus
): RegistrationRecord[] {
  const q = query.trim().toLowerCase();
  return records.filter((r) => {
    if (statusFilter !== 'all' && r.status !== statusFilter) return false;
    if (!q) return true;
    return (
      r.lastName.toLowerCase().includes(q) ||
      r.firstName.toLowerCase().includes(q) ||
      r.fullNameLower.includes(q) ||
      r.trackingCode.toLowerCase().includes(q) ||
      r.phone.toLowerCase().includes(q) ||
      r.className.toLowerCase().includes(q) ||
      r.series.toLowerCase().includes(q)
    );
  });
}

export function formatAmount(amount: number, currency: string): string {
  const formatted = new Intl.NumberFormat('fr-FR').format(Math.round(amount));
  return `${formatted} ${currency}`;
}

export function formatDateTimeFr(date: Date | null | undefined): string {
  if (!date) return '—';
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return '—';
  }
}

export function formatShortDateFr(date: Date | null | undefined): string {
  if (!date) return '—';
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(date);
  } catch {
    return '—';
  }
}

export function parseRouteFromLocation(pathname: string, search: string): {
  view: 'register' | 'track' | 'admin';
  code: string;
} {
  const params = new URLSearchParams(search);
  const trackingParam = params.get('suivi') || params.get('code') || '';
  const cleanPath = pathname.replace(/\/+$/, '') || '/';

  if (cleanPath === '/admin') {
    return { view: 'admin', code: '' };
  }
  if (cleanPath === '/suivi' || trackingParam) {
    return { view: 'track', code: normalizeTrackingCode(trackingParam) };
  }
  return { view: 'register', code: '' };
}
