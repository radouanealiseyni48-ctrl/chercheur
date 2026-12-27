import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Pool, type PoolConfig } from 'pg';

export interface PasswordHashRecord {
  algorithm: 'scrypt';
  salt: string;
  hash: string;
  updatedAt: string;
}

export interface StoredAuthBundle {
  version: 2;
  primary: PasswordHashRecord | null;
  secondary: PasswordHashRecord | null;
}

export interface StoredSettings {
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
  updatedAt: string | null;
}

export interface StoredRegistration {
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
  status: 'pending' | 'confirmed' | 'rejected';
  rejectionReason: string;
  receiptFileName: string;
  receiptMimeType: 'image/jpeg' | 'image/jpg' | 'image/png' | 'image/webp';
  receiptSizeBytes: number;
  createdAt: string;
  updatedAt: string;
  confirmedAt: string | null;
  rejectedAt: string | null;
}

export interface StoredReceipt {
  registrationId: string;
  dataUrl: string;
  fileName: string;
  mimeType: 'image/jpeg' | 'image/jpg' | 'image/png' | 'image/webp';
  sizeBytes: number;
  uploadedAt: string;
}

interface DatabaseState {
  settings: StoredSettings;
  registrations: StoredRegistration[];
  receipts: Record<string, StoredReceipt>;
}

export interface MzakStorage {
  readonly mode: 'postgres' | 'file';
  init(): Promise<void>;
  getSettings(): Promise<StoredSettings>;
  saveSettings(settings: StoredSettings): Promise<void>;
  listRegistrations(): Promise<StoredRegistration[]>;
  getExistingRegistrationIds(): Promise<Set<string>>;
  getRegistrationByCode(code: string): Promise<StoredRegistration | null>;
  getReceiptByCode(code: string): Promise<StoredReceipt | null>;
  createRegistration(registration: StoredRegistration, receipt: StoredReceipt): Promise<void>;
  updateRegistrationStatus(
    code: string,
    status: 'pending' | 'confirmed' | 'rejected',
    rejectionReason: string,
    nowIso: string
  ): Promise<StoredRegistration | null>;
  deleteRegistration(code: string): Promise<boolean>;
  readAuthBundle(): Promise<StoredAuthBundle>;
  hasStoredAuthBundle(): Promise<boolean>;
  saveAuthBundle(bundle: StoredAuthBundle, createOnly?: boolean): Promise<void>;
}

export const DEFAULT_SERVER_SETTINGS: StoredSettings = {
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
  availableSeries: ['Général (Collège)', 'A', 'C', 'D', 'G', 'L', 'S'],
  updatedAt: null,
};

function parsePasswordHashRecord(raw: unknown): PasswordHashRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<PasswordHashRecord>;
  if (obj.algorithm === 'scrypt' && typeof obj.salt === 'string' && typeof obj.hash === 'string') {
    return {
      algorithm: 'scrypt',
      salt: obj.salt,
      hash: obj.hash,
      updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : '',
    };
  }
  return null;
}

export function parseAuthBundle(raw: unknown): StoredAuthBundle {
  if (!raw || typeof raw !== 'object') {
    return { version: 2, primary: null, secondary: null };
  }
  const parsed = raw as Record<string, unknown>;
  if (parsed.version === 2) {
    return {
      version: 2,
      primary: parsePasswordHashRecord(parsed.primary),
      secondary: parsePasswordHashRecord(parsed.secondary),
    };
  }
  // Backward compatibility for legacy single-password credential records
  const legacy = parsePasswordHashRecord(parsed);
  return {
    version: 2,
    primary: legacy,
    secondary: null,
  };
}

export function mergeSettings(raw: unknown): StoredSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_SERVER_SETTINGS };
  }
  return {
    ...DEFAULT_SERVER_SETTINGS,
    ...(raw as Partial<StoredSettings>),
  };
}

function toIsoString(val: unknown): string {
  if (val instanceof Date) return val.toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function toNullableIsoString(val: unknown): string | null {
  if (val === null || val === undefined) return null;
  if (val instanceof Date) return val.toISOString();
  if (typeof val === 'string' && val.length > 0) return val;
  return null;
}

export function mapRowToRegistration(row: Record<string, unknown>): StoredRegistration {
  const statusRaw = row.status;
  const status: StoredRegistration['status'] =
    statusRaw === 'confirmed' || statusRaw === 'rejected' ? statusRaw : 'pending';
  const mimeRaw = String(row.receipt_mime_type || 'image/jpeg');
  const mimeType: StoredRegistration['receiptMimeType'] =
    mimeRaw === 'image/png' || mimeRaw === 'image/webp' || mimeRaw === 'image/jpg'
      ? mimeRaw
      : 'image/jpeg';

  return {
    id: String(row.id),
    trackingCode: String(row.tracking_code),
    lastName: String(row.last_name),
    firstName: String(row.first_name),
    fullNameLower: String(row.full_name_lower),
    phone: String(row.phone),
    className: String(row.class_name),
    series: String(row.series),
    amount: Number(row.amount) || 0,
    currency: String(row.currency || 'FCFA'),
    depositNumber: String(row.deposit_number || '97512262'),
    status,
    rejectionReason: String(row.rejection_reason || ''),
    receiptFileName: String(row.receipt_file_name || 'justificatif.jpg'),
    receiptMimeType: mimeType,
    receiptSizeBytes: Number(row.receipt_size_bytes) || 0,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
    confirmedAt: toNullableIsoString(row.confirmed_at),
    rejectedAt: toNullableIsoString(row.rejected_at),
  };
}

export function mapRowToReceipt(row: Record<string, unknown>): StoredReceipt {
  const mimeRaw = String(row.mime_type || 'image/jpeg');
  const mimeType: StoredReceipt['mimeType'] =
    mimeRaw === 'image/png' || mimeRaw === 'image/webp' || mimeRaw === 'image/jpg'
      ? mimeRaw
      : 'image/jpeg';

  return {
    registrationId: String(row.registration_id),
    dataUrl: String(row.data_url),
    fileName: String(row.file_name || 'justificatif.jpg'),
    mimeType,
    sizeBytes: Number(row.size_bytes) || 0,
    uploadedAt: toIsoString(row.uploaded_at),
  };
}

function buildPoolConfig(databaseUrl: string): PoolConfig {
  let isLocal = false;
  let sslDisabled = false;
  try {
    const parsed = new URL(databaseUrl);
    const host = parsed.hostname.toLowerCase();
    isLocal = host === 'localhost' || host === '127.0.0.1' || host === '::1';
    sslDisabled = parsed.searchParams.get('sslmode') === 'disable';
  } catch {
    isLocal = false;
    sslDisabled = false;
  }

  return {
    connectionString: databaseUrl,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
    ssl: isLocal || sslDisabled ? undefined : { rejectUnauthorized: true },
  };
}

function createPostgresStorage(databaseUrl: string): MzakStorage {
  const pool = new Pool(buildPoolConfig(databaseUrl));

  return {
    mode: 'postgres',

    async init(): Promise<void> {
      const client = await pool.connect();
      try {
        await client.query(`
          CREATE TABLE IF NOT EXISTS mzak_settings (
            id TEXT PRIMARY KEY,
            payload JSONB NOT NULL,
            updated_at TIMESTAMPTZ
          );
        `);

        await client.query(`
          CREATE TABLE IF NOT EXISTS mzak_registrations (
            id TEXT PRIMARY KEY,
            tracking_code TEXT NOT NULL,
            last_name TEXT NOT NULL,
            first_name TEXT NOT NULL,
            full_name_lower TEXT NOT NULL,
            phone TEXT NOT NULL,
            class_name TEXT NOT NULL,
            series TEXT NOT NULL,
            amount INTEGER NOT NULL,
            currency TEXT NOT NULL,
            deposit_number TEXT NOT NULL,
            status TEXT NOT NULL CHECK (status IN ('pending', 'confirmed', 'rejected')),
            rejection_reason TEXT NOT NULL DEFAULT '',
            receipt_file_name TEXT NOT NULL,
            receipt_mime_type TEXT NOT NULL,
            receipt_size_bytes INTEGER NOT NULL,
            created_at TIMESTAMPTZ NOT NULL,
            updated_at TIMESTAMPTZ NOT NULL,
            confirmed_at TIMESTAMPTZ,
            rejected_at TIMESTAMPTZ
          );
        `);

        await client.query(`
          CREATE INDEX IF NOT EXISTS idx_mzak_registrations_created_at
          ON mzak_registrations (created_at DESC);
        `);

        await client.query(`
          CREATE TABLE IF NOT EXISTS mzak_receipts (
            registration_id TEXT PRIMARY KEY
              REFERENCES mzak_registrations(id) ON DELETE CASCADE,
            data_url TEXT NOT NULL,
            file_name TEXT NOT NULL,
            mime_type TEXT NOT NULL,
            size_bytes INTEGER NOT NULL,
            uploaded_at TIMESTAMPTZ NOT NULL
          );
        `);

        await client.query(`
          CREATE TABLE IF NOT EXISTS mzak_admin_auth (
            id TEXT PRIMARY KEY,
            payload JSONB NOT NULL,
            updated_at TIMESTAMPTZ NOT NULL
          );
        `);
      } finally {
        client.release();
      }
    },

    async getSettings(): Promise<StoredSettings> {
      const result = await pool.query(
        'SELECT payload FROM mzak_settings WHERE id = $1 LIMIT 1',
        ['platform']
      );
      if (result.rows.length === 0) {
        return { ...DEFAULT_SERVER_SETTINGS };
      }
      return mergeSettings(result.rows[0].payload);
    },

    async saveSettings(settings: StoredSettings): Promise<void> {
      await pool.query(
        `INSERT INTO mzak_settings (id, payload, updated_at)
         VALUES ($1, $2::jsonb, $3)
         ON CONFLICT (id)
         DO UPDATE SET payload = EXCLUDED.payload, updated_at = EXCLUDED.updated_at`,
        ['platform', JSON.stringify(settings), settings.updatedAt || new Date().toISOString()]
      );
    },

    async listRegistrations(): Promise<StoredRegistration[]> {
      const result = await pool.query(
        `SELECT id, tracking_code, last_name, first_name, full_name_lower,
                phone, class_name, series, amount, currency, deposit_number,
                status, rejection_reason, receipt_file_name, receipt_mime_type,
                receipt_size_bytes, created_at, updated_at, confirmed_at, rejected_at
         FROM mzak_registrations
         ORDER BY created_at DESC`
      );
      return result.rows.map((row) => mapRowToRegistration(row as Record<string, unknown>));
    },

    async getExistingRegistrationIds(): Promise<Set<string>> {
      const result = await pool.query('SELECT id FROM mzak_registrations');
      return new Set(result.rows.map((r) => String(r.id)));
    },

    async getRegistrationByCode(code: string): Promise<StoredRegistration | null> {
      const result = await pool.query(
        `SELECT id, tracking_code, last_name, first_name, full_name_lower,
                phone, class_name, series, amount, currency, deposit_number,
                status, rejection_reason, receipt_file_name, receipt_mime_type,
                receipt_size_bytes, created_at, updated_at, confirmed_at, rejected_at
         FROM mzak_registrations
         WHERE id = $1
         LIMIT 1`,
        [code]
      );
      if (result.rows.length === 0) return null;
      return mapRowToRegistration(result.rows[0] as Record<string, unknown>);
    },

    async getReceiptByCode(code: string): Promise<StoredReceipt | null> {
      const result = await pool.query(
        `SELECT registration_id, data_url, file_name, mime_type, size_bytes, uploaded_at
         FROM mzak_receipts
         WHERE registration_id = $1
         LIMIT 1`,
        [code]
      );
      if (result.rows.length === 0) return null;
      return mapRowToReceipt(result.rows[0] as Record<string, unknown>);
    },

    async createRegistration(
      registration: StoredRegistration,
      receipt: StoredReceipt
    ): Promise<void> {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query(
          `INSERT INTO mzak_registrations (
            id, tracking_code, last_name, first_name, full_name_lower,
            phone, class_name, series, amount, currency, deposit_number,
            status, rejection_reason, receipt_file_name, receipt_mime_type,
            receipt_size_bytes, created_at, updated_at, confirmed_at, rejected_at
          ) VALUES (
            $1, $2, $3, $4, $5,
            $6, $7, $8, $9, $10, $11,
            $12, $13, $14, $15,
            $16, $17, $18, $19, $20
          )`,
          [
            registration.id,
            registration.trackingCode,
            registration.lastName,
            registration.firstName,
            registration.fullNameLower,
            registration.phone,
            registration.className,
            registration.series,
            registration.amount,
            registration.currency,
            registration.depositNumber,
            registration.status,
            registration.rejectionReason,
            registration.receiptFileName,
            registration.receiptMimeType,
            registration.receiptSizeBytes,
            registration.createdAt,
            registration.updatedAt,
            registration.confirmedAt,
            registration.rejectedAt,
          ]
        );
        await client.query(
          `INSERT INTO mzak_receipts (
            registration_id, data_url, file_name, mime_type, size_bytes, uploaded_at
          ) VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            receipt.registrationId,
            receipt.dataUrl,
            receipt.fileName,
            receipt.mimeType,
            receipt.sizeBytes,
            receipt.uploadedAt,
          ]
        );
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },

    async updateRegistrationStatus(
      code: string,
      status: 'pending' | 'confirmed' | 'rejected',
      rejectionReason: string,
      nowIso: string
    ): Promise<StoredRegistration | null> {
      const reason = status === 'rejected' ? rejectionReason : '';
      const confirmedAt = status === 'confirmed' ? nowIso : null;
      const rejectedAt = status === 'rejected' ? nowIso : null;

      const result = await pool.query(
        `UPDATE mzak_registrations
         SET status = $2,
             rejection_reason = $3,
             updated_at = $4,
             confirmed_at = $5,
             rejected_at = $6
         WHERE id = $1
         RETURNING id, tracking_code, last_name, first_name, full_name_lower,
                   phone, class_name, series, amount, currency, deposit_number,
                   status, rejection_reason, receipt_file_name, receipt_mime_type,
                   receipt_size_bytes, created_at, updated_at, confirmed_at, rejected_at`,
        [code, status, reason, nowIso, confirmedAt, rejectedAt]
      );
      if (result.rows.length === 0) return null;
      return mapRowToRegistration(result.rows[0] as Record<string, unknown>);
    },

    async deleteRegistration(code: string): Promise<boolean> {
      const result = await pool.query('DELETE FROM mzak_registrations WHERE id = $1', [code]);
      return (result.rowCount ?? 0) > 0;
    },

    async readAuthBundle(): Promise<StoredAuthBundle> {
      const result = await pool.query(
        'SELECT payload FROM mzak_admin_auth WHERE id = $1 LIMIT 1',
        ['credentials']
      );
      if (result.rows.length === 0) {
        return { version: 2, primary: null, secondary: null };
      }
      return parseAuthBundle(result.rows[0].payload);
    },

    async hasStoredAuthBundle(): Promise<boolean> {
      const result = await pool.query(
        'SELECT 1 FROM mzak_admin_auth WHERE id = $1 LIMIT 1',
        ['credentials']
      );
      return result.rows.length > 0;
    },

    async saveAuthBundle(bundle: StoredAuthBundle, createOnly = false): Promise<void> {
      const nowIso = new Date().toISOString();
      if (createOnly) {
        const result = await pool.query(
          `INSERT INTO mzak_admin_auth (id, payload, updated_at)
           VALUES ($1, $2::jsonb, $3)
           ON CONFLICT (id) DO NOTHING`,
          ['credentials', JSON.stringify(bundle), nowIso]
        );
        if ((result.rowCount ?? 0) === 0) {
          const err = new Error('Credentials already initialized') as Error & { code?: string };
          err.code = 'EEXIST';
          throw err;
        }
        return;
      }

      await pool.query(
        `INSERT INTO mzak_admin_auth (id, payload, updated_at)
         VALUES ($1, $2::jsonb, $3)
         ON CONFLICT (id)
         DO UPDATE SET payload = EXCLUDED.payload, updated_at = EXCLUDED.updated_at`,
        ['credentials', JSON.stringify(bundle), nowIso]
      );
    },
  };
}

function createFileStorage(rootDir: string): MzakStorage {
  const dataDir = path.resolve(rootDir, '.data');
  const authStoreFile = path.resolve(dataDir, 'admin-auth.json');
  const dbStoreFile = path.resolve(dataDir, 'mzak-store.json');

  function isSafeDataPath(target: string): boolean {
    return target.startsWith(dataDir + path.sep);
  }

  function writeJsonAtomic(targetFile: string, data: unknown, createOnly = false): void {
    if (!isSafeDataPath(targetFile)) {
      throw new Error('Chemin de stockage invalide.');
    }
    fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
    const serialized = JSON.stringify(data, null, 2);

    if (createOnly) {
      const fd = fs.openSync(targetFile, 'wx', 0o600);
      try {
        fs.writeFileSync(fd, serialized, 'utf8');
      } finally {
        fs.closeSync(fd);
      }
      return;
    }

    const tmpFile = path.resolve(
      dataDir,
      `${path.basename(targetFile)}.${crypto.randomBytes(6).toString('hex')}.tmp`
    );
    if (!isSafeDataPath(tmpFile)) {
      throw new Error('Chemin temporaire invalide.');
    }
    fs.writeFileSync(tmpFile, serialized, { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpFile, targetFile);
  }

  function readDb(): DatabaseState {
    try {
      if (!isSafeDataPath(dbStoreFile) || !fs.existsSync(dbStoreFile)) {
        return {
          settings: { ...DEFAULT_SERVER_SETTINGS },
          registrations: [],
          receipts: {},
        };
      }
      const raw = fs.readFileSync(dbStoreFile, 'utf8');
      const parsed = JSON.parse(raw) as Partial<DatabaseState>;
      return {
        settings: mergeSettings(parsed.settings),
        registrations: Array.isArray(parsed.registrations) ? parsed.registrations : [],
        receipts: parsed.receipts && typeof parsed.receipts === 'object' ? parsed.receipts : {},
      };
    } catch {
      return {
        settings: { ...DEFAULT_SERVER_SETTINGS },
        registrations: [],
        receipts: {},
      };
    }
  }

  function saveDb(state: DatabaseState): void {
    writeJsonAtomic(dbStoreFile, state, false);
  }

  return {
    mode: 'file',

    async init(): Promise<void> {
      // Directory created lazily on first write
    },

    async getSettings(): Promise<StoredSettings> {
      return readDb().settings;
    },

    async saveSettings(settings: StoredSettings): Promise<void> {
      const db = readDb();
      db.settings = settings;
      saveDb(db);
    },

    async listRegistrations(): Promise<StoredRegistration[]> {
      return readDb().registrations;
    },

    async getExistingRegistrationIds(): Promise<Set<string>> {
      return new Set(readDb().registrations.map((r) => r.id));
    },

    async getRegistrationByCode(code: string): Promise<StoredRegistration | null> {
      return readDb().registrations.find((r) => r.id === code) ?? null;
    },

    async getReceiptByCode(code: string): Promise<StoredReceipt | null> {
      return readDb().receipts[code] ?? null;
    },

    async createRegistration(
      registration: StoredRegistration,
      receipt: StoredReceipt
    ): Promise<void> {
      const db = readDb();
      db.registrations.unshift(registration);
      db.receipts[registration.id] = receipt;
      saveDb(db);
    },

    async updateRegistrationStatus(
      code: string,
      status: 'pending' | 'confirmed' | 'rejected',
      rejectionReason: string,
      nowIso: string
    ): Promise<StoredRegistration | null> {
      const db = readDb();
      const idx = db.registrations.findIndex((r) => r.id === code);
      if (idx === -1) return null;
      const current = db.registrations[idx];
      const updated: StoredRegistration = {
        ...current,
        status,
        rejectionReason: status === 'rejected' ? rejectionReason : '',
        updatedAt: nowIso,
        confirmedAt: status === 'confirmed' ? nowIso : null,
        rejectedAt: status === 'rejected' ? nowIso : null,
      };
      db.registrations[idx] = updated;
      saveDb(db);
      return updated;
    },

    async deleteRegistration(code: string): Promise<boolean> {
      const db = readDb();
      const before = db.registrations.length;
      db.registrations = db.registrations.filter((r) => r.id !== code);
      delete db.receipts[code];
      if (db.registrations.length === before) return false;
      saveDb(db);
      return true;
    },

    async readAuthBundle(): Promise<StoredAuthBundle> {
      try {
        if (!isSafeDataPath(authStoreFile) || !fs.existsSync(authStoreFile)) {
          return { version: 2, primary: null, secondary: null };
        }
        const raw = fs.readFileSync(authStoreFile, 'utf8');
        return parseAuthBundle(JSON.parse(raw));
      } catch {
        return { version: 2, primary: null, secondary: null };
      }
    },

    async hasStoredAuthBundle(): Promise<boolean> {
      return isSafeDataPath(authStoreFile) && fs.existsSync(authStoreFile);
    },

    async saveAuthBundle(bundle: StoredAuthBundle, createOnly = false): Promise<void> {
      writeJsonAtomic(authStoreFile, bundle, createOnly);
    },
  };
}

export function createStorage(rootDir: string, databaseUrl?: string): MzakStorage {
  const trimmedUrl = typeof databaseUrl === 'string' ? databaseUrl.trim() : '';
  if (trimmedUrl) {
    return createPostgresStorage(trimmedUrl);
  }
  return createFileStorage(rootDir);
}
