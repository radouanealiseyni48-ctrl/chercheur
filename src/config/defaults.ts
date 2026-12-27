import type { PlatformSettings } from '../types';

export const ADMIN_BOOTSTRAP_EMAIL = 'radouanealiseyni34@gmail.com';

export const HERO_STUDY_IMAGE = '/src/assets/images/mzak_hero_study_1798130133250.jpg';

export const DEFAULT_SETTINGS: PlatformSettings = {
  platformName: 'M.ZAK',
  logoDataUrl: '',
  tagline: 'Cours de renforcement — Inscription en ligne',
  welcomeTitle: 'BIENVENUE SUR M.ZAK',
  welcomeMessage: 'Inscrivez-vous aux cours de renforcement en quelques étapes simples.',
  phonePromptMessage:
    'Veuillez renseigner votre numéro de téléphone afin que nous puissions vous contacter concernant votre inscription.',
  paymentTitle: "IMPORTANT : FRAIS D'INSCRIPTION",
  paymentAmount: 500,
  paymentCurrency: 'FCFA',
  depositNumber: '97512262',
  paymentNote:
    "Veuillez bien conserver le reçu du dépôt effectué, car il vous sera demandé à l'étape suivante pour finaliser votre inscription.",
  whatsappNumber: '96522262',
  receiptPromptMessage:
    'Pour finaliser votre inscription, veuillez fournir une photo du reçu de votre dépôt.',
  pendingMessage:
    'Votre dossier a été enregistré avec succès. Votre inscription est actuellement en attente de validation par le responsable de M.ZAK. Veuillez conserver votre code de suivi.',
  availableClasses: [
    '6ème',
    '5ème',
    '4ème',
    '3ème',
    'Seconde',
    'Première',
    'Terminale',
  ],
  availableSeries: [
    'Général (Collège)',
    'A',
    'C',
    'D',
    'G',
    'L',
    'S',
  ],
};

export const ALLOWED_RECEIPT_MIMES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
] as const;

export const MAX_RECEIPT_RAW_BYTES = 10 * 1024 * 1024; // 10 MB before compression
export const MAX_RECEIPT_DATA_URL_LENGTH = 920000; // safely under Firestore 1 MiB limit
export const MAX_LOGO_DATA_URL_LENGTH = 280000;

export const TRACKING_CODE_REGEX = /^MZ-[0-9]{4}-[A-HJ-NP-Z2-9]{8}$/;
export const TRACKING_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
