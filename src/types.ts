export type RegistrationStatus = 'pending' | 'confirmed' | 'rejected';

export type AllowedReceiptMimeType =
  | 'image/jpeg'
  | 'image/jpg'
  | 'image/png'
  | 'image/webp';

export interface PlatformSettings {
  platformName: string;
  logoDataUrl: string;
  tagline: string;
  welcomeTitle: string;
  welcomeMessage: string;
  phonePromptMessage: string;
  paymentTitle: string;
  paymentAmount: number;
  paymentCurrency: string;
  depositNumber: string;
  paymentNote: string;
  whatsappNumber: string;
  receiptPromptMessage: string;
  pendingMessage: string;
  availableClasses: string[];
  availableSeries: string[];
  updatedAt?: Date | null;
  updatedBy?: string;
}

export interface RegistrationRecord {
  id: string;
  trackingCode: string;
  lastName: string;
  firstName: string;
  fullNameLower: string;
  phone: string;
  className: string;
  series: string;
  amount: number;
  currency: string;
  depositNumber: string;
  status: RegistrationStatus;
  rejectionReason: string;
  receiptFileName: string;
  receiptMimeType: AllowedReceiptMimeType;
  receiptSizeBytes: number;
  createdAt: Date | null;
  updatedAt: Date | null;
  confirmedAt: Date | null;
  rejectedAt: Date | null;
}

export interface ReceiptRecord {
  registrationId: string;
  dataUrl: string;
  fileName: string;
  mimeType: AllowedReceiptMimeType;
  sizeBytes: number;
  uploadedAt: Date | null;
}

export interface RegistrationDraft {
  lastName: string;
  firstName: string;
  phone: string;
  className: string;
  series: string;
  receiptDataUrl: string;
  receiptFileName: string;
  receiptMimeType: AllowedReceiptMimeType | '';
  receiptSizeBytes: number;
}

export interface DashboardStats {
  total: number;
  pending: number;
  confirmed: number;
  rejected: number;
  totalDeclaredAmount: number;
  confirmedAmount: number;
  byClass: Array<{ name: string; count: number }>;
  byStatus: Array<{ name: string; value: number; key: RegistrationStatus }>;
}

export type AppRoute =
  | { view: 'register' }
  | { view: 'track'; code: string }
  | { view: 'admin' };
