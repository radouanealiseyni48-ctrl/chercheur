import { DEFAULT_SETTINGS, MAX_LOGO_DATA_URL_LENGTH } from '../config/defaults';
import type {
  AllowedReceiptMimeType,
  PlatformSettings,
  ReceiptRecord,
  RegistrationDraft,
  RegistrationRecord,
  RegistrationStatus,
} from '../types';
import { normalizePhone, normalizeTrackingCode } from '../utils/mzak';

function parseIsoDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value === 'string') {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

function mapRegistration(raw: Record<string, unknown>): RegistrationRecord {
  const statusRaw = String(raw.status || 'pending');
  const status: RegistrationStatus =
    statusRaw === 'confirmed' || statusRaw === 'rejected' ? statusRaw : 'pending';

  return {
    id: String(raw.id || raw.trackingCode || ''),
    trackingCode: String(raw.trackingCode || raw.id || ''),
    lastName: String(raw.lastName || ''),
    firstName: String(raw.firstName || ''),
    fullNameLower: String(raw.fullNameLower || ''),
    phone: String(raw.phone || ''),
    className: String(raw.className || ''),
    series: String(raw.series || ''),
    amount: Number(raw.amount ?? 0),
    currency: String(raw.currency || 'FCFA'),
    depositNumber: String(raw.depositNumber || ''),
    status,
    rejectionReason: String(raw.rejectionReason || ''),
    receiptFileName: String(raw.receiptFileName || 'justificatif.jpg'),
    receiptMimeType: (raw.receiptMimeType || 'image/jpeg') as AllowedReceiptMimeType,
    receiptSizeBytes: Number(raw.receiptSizeBytes ?? 0),
    createdAt: parseIsoDate(raw.createdAt),
    updatedAt: parseIsoDate(raw.updatedAt),
    confirmedAt: parseIsoDate(raw.confirmedAt),
    rejectedAt: parseIsoDate(raw.rejectedAt),
  };
}

function mapReceipt(raw: Record<string, unknown>): ReceiptRecord {
  return {
    registrationId: String(raw.registrationId || ''),
    dataUrl: String(raw.dataUrl || ''),
    fileName: String(raw.fileName || 'justificatif.jpg'),
    mimeType: (raw.mimeType || 'image/jpeg') as AllowedReceiptMimeType,
    sizeBytes: Number(raw.sizeBytes ?? 0),
    uploadedAt: parseIsoDate(raw.uploadedAt),
  };
}

function mapSettings(raw: Partial<PlatformSettings> | undefined): PlatformSettings {
  if (!raw) return { ...DEFAULT_SETTINGS };
  return {
    platformName:
      typeof raw.platformName === 'string' && raw.platformName.trim()
        ? raw.platformName
        : DEFAULT_SETTINGS.platformName,
    logoDataUrl: typeof raw.logoDataUrl === 'string' ? raw.logoDataUrl : '',
    tagline:
      typeof raw.tagline === 'string' ? raw.tagline : DEFAULT_SETTINGS.tagline,
    welcomeTitle:
      typeof raw.welcomeTitle === 'string' && raw.welcomeTitle.trim()
        ? raw.welcomeTitle
        : DEFAULT_SETTINGS.welcomeTitle,
    welcomeMessage:
      typeof raw.welcomeMessage === 'string' && raw.welcomeMessage.trim()
        ? raw.welcomeMessage
        : DEFAULT_SETTINGS.welcomeMessage,
    phonePromptMessage:
      typeof raw.phonePromptMessage === 'string' && raw.phonePromptMessage.trim()
        ? raw.phonePromptMessage
        : DEFAULT_SETTINGS.phonePromptMessage,
    paymentTitle:
      typeof raw.paymentTitle === 'string' && raw.paymentTitle.trim()
        ? raw.paymentTitle
        : DEFAULT_SETTINGS.paymentTitle,
    paymentAmount:
      typeof raw.paymentAmount === 'number' && Number.isFinite(raw.paymentAmount)
        ? raw.paymentAmount
        : DEFAULT_SETTINGS.paymentAmount,
    paymentCurrency:
      typeof raw.paymentCurrency === 'string' && raw.paymentCurrency.trim()
        ? raw.paymentCurrency
        : DEFAULT_SETTINGS.paymentCurrency,
    depositNumber:
      typeof raw.depositNumber === 'string' && raw.depositNumber.trim()
        ? raw.depositNumber
        : DEFAULT_SETTINGS.depositNumber,
    paymentNote:
      typeof raw.paymentNote === 'string' && raw.paymentNote.trim()
        ? raw.paymentNote
        : DEFAULT_SETTINGS.paymentNote,
    whatsappNumber:
      typeof raw.whatsappNumber === 'string' && raw.whatsappNumber.trim()
        ? raw.whatsappNumber
        : DEFAULT_SETTINGS.whatsappNumber,
    receiptPromptMessage:
      typeof raw.receiptPromptMessage === 'string' && raw.receiptPromptMessage.trim()
        ? raw.receiptPromptMessage
        : DEFAULT_SETTINGS.receiptPromptMessage,
    pendingMessage:
      typeof raw.pendingMessage === 'string' && raw.pendingMessage.trim()
        ? raw.pendingMessage
        : DEFAULT_SETTINGS.pendingMessage,
    availableClasses:
      Array.isArray(raw.availableClasses) && raw.availableClasses.length > 0
        ? raw.availableClasses.map((c) => String(c))
        : [...DEFAULT_SETTINGS.availableClasses],
    availableSeries:
      Array.isArray(raw.availableSeries) && raw.availableSeries.length > 0
        ? raw.availableSeries.map((s) => String(s))
        : [...DEFAULT_SETTINGS.availableSeries],
    updatedAt: parseIsoDate(raw.updatedAt),
  };
}

async function parseErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: string };
    return data.error || fallback;
  } catch {
    return fallback;
  }
}

export async function fetchPlatformSettings(): Promise<PlatformSettings> {
  const res = await fetch('/api/settings', {
    method: 'GET',
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  });
  if (!res.ok) return { ...DEFAULT_SETTINGS };
  const data = (await res.json()) as Partial<PlatformSettings>;
  return mapSettings(data);
}

export async function savePlatformSettings(
  settings: PlatformSettings,
  adminToken: string
): Promise<PlatformSettings> {
  if (!adminToken) {
    throw new Error('Session administrateur requise pour enregistrer les paramètres.');
  }
  if (settings.logoDataUrl && settings.logoDataUrl.length > MAX_LOGO_DATA_URL_LENGTH) {
    throw new Error('Le logo est trop volumineux. Choisissez une image plus légère.');
  }
  const res = await fetch('/api/admin/settings', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify(settings),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, "Impossible d'enregistrer les paramètres."));
  }
  const data = (await res.json()) as Partial<PlatformSettings>;
  return mapSettings(data);
}

export async function submitStudentRegistration(
  draft: RegistrationDraft,
  _settings: PlatformSettings
): Promise<{ registration: RegistrationRecord; receipt: ReceiptRecord }> {
  const res = await fetch('/api/registrations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      lastName: draft.lastName.trim(),
      firstName: draft.firstName.trim(),
      phone: normalizePhone(draft.phone),
      className: draft.className.trim(),
      series: draft.series.trim(),
      receiptDataUrl: draft.receiptDataUrl,
      receiptFileName: draft.receiptFileName || 'justificatif.jpg',
      receiptMimeType: draft.receiptMimeType || 'image/jpeg',
      receiptSizeBytes: draft.receiptSizeBytes || 0,
    }),
  });
  if (!res.ok) {
    throw new Error(
      await parseErrorMessage(res, "L'enregistrement n'a pas pu aboutir. Veuillez réessayer.")
    );
  }
  const data = (await res.json()) as {
    registration: Record<string, unknown>;
    receipt: Record<string, unknown>;
  };
  return {
    registration: mapRegistration(data.registration),
    receipt: mapReceipt(data.receipt),
  };
}

export async function fetchRegistrationByCode(
  rawCode: string
): Promise<RegistrationRecord | null> {
  const code = normalizeTrackingCode(rawCode);
  if (!code) return null;
  const res = await fetch(`/api/registrations/${encodeURIComponent(code)}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Impossible de consulter ce dossier.'));
  }
  const data = (await res.json()) as Record<string, unknown>;
  return mapRegistration(data);
}

export async function fetchReceiptByRegistrationId(
  rawCode: string
): Promise<ReceiptRecord | null> {
  const code = normalizeTrackingCode(rawCode);
  if (!code) return null;
  const res = await fetch(`/api/registrations/${encodeURIComponent(code)}/receipt`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  });
  if (res.status === 404) return null;
  if (!res.ok) return null;
  const data = (await res.json()) as Record<string, unknown>;
  return mapReceipt(data);
}

export async function fetchAdminRegistrations(
  adminToken: string
): Promise<RegistrationRecord[]> {
  const res = await fetch('/api/admin/registrations', {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    cache: 'no-store',
  });
  if (res.status === 401) {
    const err = new Error('Session expirée. Veuillez saisir votre mot de passe.') as Error & {
      unauthorized?: boolean;
    };
    err.unauthorized = true;
    throw err;
  }
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Impossible de charger les inscriptions.'));
  }
  const list = (await res.json()) as Array<Record<string, unknown>>;
  return Array.isArray(list) ? list.map(mapRegistration) : [];
}

export async function updateRegistrationStatus(params: {
  adminToken: string;
  registrationId: string;
  status: RegistrationStatus;
  rejectionReason?: string;
}): Promise<RegistrationRecord> {
  const code = normalizeTrackingCode(params.registrationId);
  const res = await fetch(`/api/admin/registrations/${encodeURIComponent(code)}/status`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${params.adminToken}`,
    },
    body: JSON.stringify({
      status: params.status,
      rejectionReason: params.status === 'rejected' ? (params.rejectionReason || '').trim() : '',
    }),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Impossible de mettre à jour le statut.'));
  }
  const data = (await res.json()) as Record<string, unknown>;
  return mapRegistration(data);
}

export async function deleteRegistrationAndReceipt(
  registrationId: string,
  adminToken: string
): Promise<void> {
  const code = normalizeTrackingCode(registrationId);
  const res = await fetch(`/api/admin/registrations/${encodeURIComponent(code)}`, {
    method: 'DELETE',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Impossible de supprimer ce dossier.'));
  }
}
