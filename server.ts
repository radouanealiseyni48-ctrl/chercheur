import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import {
  createStorage,
  DEFAULT_SERVER_SETTINGS,
  type PasswordHashRecord,
  type StoredAuthBundle,
  type StoredReceipt,
  type StoredRegistration,
  type StoredSettings,
} from './server/storage.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';
const ROOT_DIR = process.cwd();
const DIST_DIR = path.resolve(ROOT_DIR, 'dist');
const storage = createStorage(ROOT_DIR, process.env.DATABASE_URL);

const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
const PENDING_SESSION_TTL_MS = 5 * 60 * 1000; // 5 minutes for step 2 verification
const RATE_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_FAILED_ATTEMPTS = 5;
const MAX_PUBLIC_REGISTRATIONS_PER_WINDOW = 15;
const MAX_PUBLIC_LOOKUPS_PER_WINDOW = 60;
const MAX_SESSIONS = 50;
const MAX_PENDING_SESSIONS = 50;
const MAX_RATE_LIMIT_KEYS = 2000;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;

const MAX_RECEIPT_DATA_URL_LENGTH = 950000;
const MAX_LOGO_DATA_URL_LENGTH = 280000;
const TRACKING_CODE_REGEX = /^MZ-[0-9]{4}-[A-HJ-NP-Z2-9]{8}$/;
const TRACKING_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ALLOWED_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);

interface SessionEntry {
  token: string;
  expiresAt: number;
}

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const sessions = new Map<string, SessionEntry>();
const pendingSessions = new Map<string, SessionEntry>();
const failedAttempts = new Map<string, RateLimitEntry>();

function hashPasswordScrypt(password: string, saltHex?: string): { salt: string; hash: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, Buffer.from(salt, 'hex'), 64);
  return { salt, hash: derived.toString('hex') };
}

function timingSafeEqualString(a: string, b: string): boolean {
  const aHash = crypto.createHash('sha256').update(a, 'utf8').digest();
  const bHash = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(aHash, bHash);
}

function verifyAgainstStored(password: string, cred: PasswordHashRecord): boolean {
  if (!cred.salt || !cred.hash) return false;
  const derived = crypto.scryptSync(password, Buffer.from(cred.salt, 'hex'), 64);
  const expected = Buffer.from(cred.hash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function getEnvPassword(slot: 1 | 2): string {
  const raw = slot === 1 ? process.env.ADMIN_PASSWORD : process.env.ADMIN_PASSWORD_2;
  return typeof raw === 'string' && raw.trim().length > 0 ? raw.trim() : '';
}

function buildPasswordRecord(password: string): PasswordHashRecord {
  const { salt, hash } = hashPasswordScrypt(password);
  return {
    algorithm: 'scrypt',
    salt,
    hash,
    updatedAt: new Date().toISOString(),
  };
}

async function getPasswordSource(slot: 1 | 2): Promise<'env' | 'claimed' | 'none'> {
  if (getEnvPassword(slot)) return 'env';
  const bundle = await storage.readAuthBundle();
  const record = slot === 1 ? bundle.primary : bundle.secondary;
  return record ? 'claimed' : 'none';
}

async function verifyPasswordSlot(slot: 1 | 2, candidate: string): Promise<boolean> {
  const envPwd = getEnvPassword(slot);
  if (envPwd) {
    return timingSafeEqualString(candidate, envPwd);
  }
  const bundle = await storage.readAuthBundle();
  const stored = slot === 1 ? bundle.primary : bundle.secondary;
  if (!stored) return false;
  return verifyAgainstStored(candidate, stored);
}

function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    void fn(req, res, next).catch(next);
  };
}

function pruneMap(map: Map<string, SessionEntry>): void {
  const now = Date.now();
  for (const [key, entry] of map.entries()) {
    if (entry.expiresAt <= now) {
      map.delete(key);
    }
  }
}

function issueSession(): SessionEntry {
  pruneMap(sessions);
  while (sessions.size >= MAX_SESSIONS) {
    const oldestKey = sessions.keys().next().value;
    if (!oldestKey) break;
    sessions.delete(oldestKey);
  }
  const token = crypto.randomBytes(32).toString('hex');
  const entry: SessionEntry = {
    token,
    expiresAt: Date.now() + SESSION_TTL_MS,
  };
  sessions.set(token, entry);
  return entry;
}

function issuePendingSession(): SessionEntry {
  pruneMap(pendingSessions);
  while (pendingSessions.size >= MAX_PENDING_SESSIONS) {
    const oldestKey = pendingSessions.keys().next().value;
    if (!oldestKey) break;
    pendingSessions.delete(oldestKey);
  }
  const token = crypto.randomBytes(32).toString('hex');
  const entry: SessionEntry = {
    token,
    expiresAt: Date.now() + PENDING_SESSION_TTL_MS,
  };
  pendingSessions.set(token, entry);
  return entry;
}

function extractBearerToken(req: express.Request): string {
  const authHeader = req.headers.authorization;
  if (typeof authHeader !== 'string') return '';
  if (!authHeader.startsWith('Bearer ')) return '';
  return authHeader.slice('Bearer '.length).trim();
}

function requireAdminSession(req: express.Request): SessionEntry | null {
  pruneMap(sessions);
  const token = extractBearerToken(req);
  if (!token) return null;
  const entry = sessions.get(token);
  if (!entry || entry.expiresAt <= Date.now()) {
    sessions.delete(token);
    return null;
  }
  return entry;
}

function requirePendingSession(req: express.Request): SessionEntry | null {
  pruneMap(pendingSessions);
  const token = extractBearerToken(req);
  if (!token) return null;
  const entry = pendingSessions.get(token);
  if (!entry || entry.expiresAt <= Date.now()) {
    pendingSessions.delete(token);
    return null;
  }
  return entry;
}

function getClientIpKey(req: express.Request): string {
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function pruneRateLimits(): void {
  const now = Date.now();
  for (const [key, entry] of failedAttempts.entries()) {
    if (entry.resetAt <= now) {
      failedAttempts.delete(key);
    }
  }
  while (failedAttempts.size >= MAX_RATE_LIMIT_KEYS) {
    const oldestKey = failedAttempts.keys().next().value;
    if (!oldestKey) break;
    failedAttempts.delete(oldestKey);
  }
}

function checkRateLimit(
  ipKey: string,
  maxAttempts = MAX_FAILED_ATTEMPTS
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const entry = failedAttempts.get(ipKey);
  if (!entry || entry.resetAt <= now) {
    failedAttempts.delete(ipKey);
    return { allowed: true, retryAfterSec: 0 };
  }
  if (entry.count >= maxAttempts) {
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)) };
  }
  return { allowed: true, retryAfterSec: 0 };
}

function recordFailedAttempt(ipKey: string): void {
  const now = Date.now();
  const entry = failedAttempts.get(ipKey);
  if (!entry || entry.resetAt <= now) {
    pruneRateLimits();
    failedAttempts.set(ipKey, { count: 1, resetAt: now + RATE_WINDOW_MS });
  } else {
    entry.count += 1;
    failedAttempts.set(ipKey, entry);
  }
}

function consumeRateQuota(
  bucketKey: string,
  maxRequests: number
): { allowed: boolean; retryAfterSec: number } {
  const check = checkRateLimit(bucketKey, maxRequests);
  if (!check.allowed) return check;
  recordFailedAttempt(bucketKey);
  return { allowed: true, retryAfterSec: 0 };
}

function clearFailedAttempts(ipKey: string): void {
  failedAttempts.delete(ipKey);
}

function isValidNewPassword(password: unknown): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof password !== 'string') {
    return { ok: false, error: 'Le mot de passe doit être une chaîne de caractères valide.' };
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return {
      ok: false,
      error: `Le mot de passe doit contenir au moins ${MIN_PASSWORD_LENGTH} caractères.`,
    };
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    return {
      ok: false,
      error: `Le mot de passe ne doit pas dépasser ${MAX_PASSWORD_LENGTH} caractères.`,
    };
  }
  return { ok: true, value: password };
}

function detectImageMagicMime(base64Payload: string): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  try {
    const header = Buffer.from(base64Payload.slice(0, 32), 'base64');
    if (header.length >= 3 && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) {
      return 'image/jpeg';
    }
    if (
      header.length >= 8 &&
      header[0] === 0x89 &&
      header[1] === 0x50 &&
      header[2] === 0x4e &&
      header[3] === 0x47 &&
      header[4] === 0x0d &&
      header[5] === 0x0a &&
      header[6] === 0x1a &&
      header[7] === 0x0a
    ) {
      return 'image/png';
    }
    if (
      header.length >= 12 &&
      header.toString('ascii', 0, 4) === 'RIFF' &&
      header.toString('ascii', 8, 12) === 'WEBP'
    ) {
      return 'image/webp';
    }
    return null;
  } catch {
    return null;
  }
}

function isValidImageDataUrl(url: unknown, maxLen: number): url is string {
  if (typeof url !== 'string' || url.length < 32 || url.length > maxLen) return false;
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(url);
  if (!match) return false;
  const declared = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
  const detected = detectImageMagicMime(match[2]);
  return detected !== null && detected === declared;
}

function generateUniqueTrackingCode(existingIds: Set<string>): string {
  const year = new Date().getFullYear();
  for (let attempt = 0; attempt < 20; attempt++) {
    const bytes = crypto.randomBytes(8);
    let suffix = '';
    for (let i = 0; i < 8; i++) {
      suffix += TRACKING_ALPHABET[bytes[i] % TRACKING_ALPHABET.length];
    }
    const candidate = `MZ-${year}-${suffix}`;
    if (!existingIds.has(candidate)) return candidate;
  }
  throw new Error('Impossible de générer un code de suivi unique.');
}

function sanitizeString(value: unknown, maxLen: number, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  return value.trim().slice(0, maxLen);
}

function sanitizeStringList(value: unknown, fallback: string[]): string[] {
  if (!Array.isArray(value)) return [...fallback];
  const cleaned = value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim().slice(0, 50))
    .filter(Boolean)
    .slice(0, 25);
  return cleaned.length > 0 ? Array.from(new Set(cleaned)) : [...fallback];
}

function isValidPhone(raw: string): boolean {
  const cleaned = raw.replace(/[\s\-().]+/g, '').trim();
  return /^\+?[0-9]{8,15}$/.test(cleaned);
}

async function startServer() {
  await storage.init();

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Security headers compatible with iframe preview and PWA mobile camera access
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    next();
  });

  const authJson = express.json({ limit: '16kb' });
  const settingsJson = express.json({ limit: '512kb' });
  const registrationJson = express.json({ limit: '2mb' });

  // --- Public API: Platform settings ---
  app.get(
    '/api/settings',
    asyncHandler(async (_req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const settings = await storage.getSettings();
      res.json(settings);
    })
  );

  // --- Public API: Create student registration + receipt ---
  app.post(
    '/api/registrations',
    registrationJson,
    asyncHandler(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const regRate = consumeRateQuota(
        `${getClientIpKey(req)}:register`,
        MAX_PUBLIC_REGISTRATIONS_PER_WINDOW
      );
      if (!regRate.allowed) {
        res.setHeader('Retry-After', String(regRate.retryAfterSec));
        res.status(429).json({
          error: `Trop de soumissions récentes. Réessayez dans ${Math.ceil(regRate.retryAfterSec / 60)} minute(s).`,
        });
        return;
      }
      const body = req.body as Record<string, unknown> | undefined;
      if (!body || typeof body !== 'object') {
        res.status(400).json({ error: 'Données invalides.' });
        return;
      }

      const lastName = sanitizeString(body.lastName, 80);
      const firstName = sanitizeString(body.firstName, 80);
      const rawPhone = sanitizeString(body.phone, 25);
      const phone = rawPhone.replace(/[\s\-().]+/g, '').trim();
      const className = sanitizeString(body.className, 50);
      const series = sanitizeString(body.series, 50);
      const receiptFileName = sanitizeString(body.receiptFileName, 160, 'justificatif.jpg');
      const receiptMimeType = sanitizeString(body.receiptMimeType, 32).toLowerCase();
      const receiptDataUrl = body.receiptDataUrl;
      const rawSizeBytes = Number(body.receiptSizeBytes);

      if (!lastName || !firstName) {
        res.status(400).json({ error: 'Le nom et le prénom sont obligatoires.' });
        return;
      }
      if (!isValidPhone(rawPhone)) {
        res.status(400).json({ error: 'Numéro de téléphone invalide.' });
        return;
      }
      if (!className || !series) {
        res.status(400).json({ error: 'La classe et la série sont obligatoires.' });
        return;
      }
      if (!ALLOWED_MIMES.has(receiptMimeType) || !isValidImageDataUrl(receiptDataUrl, MAX_RECEIPT_DATA_URL_LENGTH)) {
        res.status(400).json({
          error: 'Justificatif invalide. Veuillez envoyer une photo JPG, JPEG, PNG ou WEBP.',
        });
        return;
      }

      const sizeBytes = Number.isFinite(rawSizeBytes) && rawSizeBytes > 0
        ? Math.min(10000000, Math.round(rawSizeBytes))
        : Math.round((receiptDataUrl.length * 3) / 4);

      const settings = await storage.getSettings();
      const existingIds = await storage.getExistingRegistrationIds();
      const trackingCode = generateUniqueTrackingCode(existingIds);
      const nowIso = new Date().toISOString();

      const registration: StoredRegistration = {
        id: trackingCode,
        trackingCode,
        lastName,
        firstName,
        fullNameLower: `${lastName} ${firstName}`.toLowerCase().slice(0, 165),
        phone,
        className,
        series,
        amount: Math.max(0, Math.min(10000000, Math.round(Number(settings.paymentAmount) || 0))),
        currency: settings.paymentCurrency || 'FCFA',
        depositNumber: settings.depositNumber || '97512262',
        status: 'pending',
        rejectionReason: '',
        receiptFileName,
        receiptMimeType: receiptMimeType as StoredReceipt['mimeType'],
        receiptSizeBytes: sizeBytes,
        createdAt: nowIso,
        updatedAt: nowIso,
        confirmedAt: null,
        rejectedAt: null,
      };

      const receipt: StoredReceipt = {
        registrationId: trackingCode,
        dataUrl: receiptDataUrl,
        fileName: receiptFileName,
        mimeType: receiptMimeType as StoredReceipt['mimeType'],
        sizeBytes,
        uploadedAt: nowIso,
      };

      await storage.createRegistration(registration, receipt);

      res.status(201).json({ registration, receipt });
    })
  );

  // --- Public API: Read ONLY a single registration by unguessable tracking code ---
  app.get(
    '/api/registrations/:code',
    asyncHandler(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const lookupRate = consumeRateQuota(
        `${getClientIpKey(req)}:lookup`,
        MAX_PUBLIC_LOOKUPS_PER_WINDOW
      );
      if (!lookupRate.allowed) {
        res.setHeader('Retry-After', String(lookupRate.retryAfterSec));
        res.status(429).json({
          error: 'Trop de requêtes. Veuillez patienter quelques minutes.',
        });
        return;
      }
      const code = String(req.params.code || '').trim().toUpperCase();
      if (!TRACKING_CODE_REGEX.test(code)) {
        res.status(400).json({ error: 'Format de code de suivi invalide.' });
        return;
      }
      const record = await storage.getRegistrationByCode(code);
      if (!record) {
        res.status(404).json({ error: 'Aucun dossier trouvé pour ce code.' });
        return;
      }
      res.json(record);
    })
  );

  // --- Public API: Read ONLY the receipt attached to a single tracking code ---
  app.get(
    '/api/registrations/:code/receipt',
    asyncHandler(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const lookupRate = consumeRateQuota(
        `${getClientIpKey(req)}:lookup`,
        MAX_PUBLIC_LOOKUPS_PER_WINDOW
      );
      if (!lookupRate.allowed) {
        res.setHeader('Retry-After', String(lookupRate.retryAfterSec));
        res.status(429).json({
          error: 'Trop de requêtes. Veuillez patienter quelques minutes.',
        });
        return;
      }
      const code = String(req.params.code || '').trim().toUpperCase();
      if (!TRACKING_CODE_REGEX.test(code)) {
        res.status(400).json({ error: 'Format de code de suivi invalide.' });
        return;
      }
      const receipt = await storage.getReceiptByCode(code);
      if (!receipt) {
        res.status(404).json({ error: 'Justificatif introuvable.' });
        return;
      }
      res.json(receipt);
    })
  );

  // --- Admin Auth Endpoints (Double Password Protection) ---
  app.get(
    '/api/admin/status',
    asyncHandler(async (_req, res) => {
      const primarySource = await getPasswordSource(1);
      const secondarySource = await getPasswordSource(2);
      const primaryConfigured = primarySource !== 'none';
      const secondaryConfigured = secondarySource !== 'none';
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        configured: primaryConfigured && secondaryConfigured,
        primaryConfigured,
        secondaryConfigured,
        primarySource,
        secondarySource,
      });
    })
  );

  app.get(
    '/api/admin/session',
    asyncHandler(async (req, res) => {
      const session = requireAdminSession(req);
      res.setHeader('Cache-Control', 'no-store');
      if (!session) {
        res.status(401).json({ valid: false });
        return;
      }
      res.json({
        valid: true,
        expiresAt: session.expiresAt,
        primarySource: await getPasswordSource(1),
        secondarySource: await getPasswordSource(2),
      });
    })
  );

  app.post(
    '/api/admin/setup',
    authJson,
    asyncHandler(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const primarySource = await getPasswordSource(1);
      const secondarySource = await getPasswordSource(2);
      if (primarySource !== 'none') {
        res.status(409).json({
          error: 'Le premier mot de passe administrateur est déjà configuré.',
        });
        return;
      }

      const body = req.body as {
        password1?: unknown;
        confirmPassword1?: unknown;
        password2?: unknown;
        confirmPassword2?: unknown;
      } | undefined;

      const check1 = isValidNewPassword(body?.password1);
      if (!check1.ok) {
        res.status(400).json({ error: `Mot de passe n° 1 : ${check1.error}` });
        return;
      }
      if (typeof body?.confirmPassword1 !== 'string' || body.confirmPassword1 !== check1.value) {
        res.status(400).json({ error: 'Les confirmations du mot de passe n° 1 ne correspondent pas.' });
        return;
      }

      let nextSecondary: PasswordHashRecord | null = null;
      if (secondarySource === 'none') {
        const check2 = isValidNewPassword(body?.password2);
        if (!check2.ok) {
          res.status(400).json({ error: `Mot de passe n° 2 : ${check2.error}` });
          return;
        }
        if (typeof body?.confirmPassword2 !== 'string' || body.confirmPassword2 !== check2.value) {
          res.status(400).json({
            error: 'Les confirmations du mot de passe n° 2 ne correspondent pas.',
          });
          return;
        }
        if (check1.value === check2.value) {
          res.status(400).json({
            error: 'Les deux mots de passe de sécurité doivent être différents.',
          });
          return;
        }
        nextSecondary = buildPasswordRecord(check2.value);
      } else if (await verifyPasswordSlot(2, check1.value)) {
        res.status(400).json({
          error: 'Le mot de passe n° 1 doit être différent du mot de passe n° 2.',
        });
        return;
      }

      try {
        const current = await storage.readAuthBundle();
        const exists = await storage.hasStoredAuthBundle();
        const nextBundle: StoredAuthBundle = {
          version: 2,
          primary: buildPasswordRecord(check1.value),
          secondary: secondarySource === 'env' ? current.secondary : nextSecondary,
        };
        await storage.saveAuthBundle(nextBundle, !exists);
      } catch (err) {
        const code = (err as { code?: string })?.code;
        if (code === 'EEXIST') {
          res.status(409).json({ error: 'Les mots de passe administrateur sont déjà configurés.' });
          return;
        }
        console.error('Failed to initialize double admin credentials:', err);
        res.status(500).json({ error: "Impossible d'enregistrer les mots de passe." });
        return;
      }

      const session = issueSession();
      res.status(201).json({
        token: session.token,
        expiresAt: session.expiresAt,
        primarySource: 'claimed',
        secondarySource: await getPasswordSource(2),
      });
    })
  );

  // Step 1: Verify first password -> issue short-lived pendingToken (grants NO data access)
  app.post(
    '/api/admin/login',
    authJson,
    asyncHandler(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const primarySource = await getPasswordSource(1);
      const secondarySource = await getPasswordSource(2);
      if (primarySource === 'none') {
        res.status(409).json({
          error: 'Aucun mot de passe administrateur n’est encore défini.',
          needsSetup: true,
        });
        return;
      }

      const ipKey = `${getClientIpKey(req)}:step1`;
      const rate = checkRateLimit(ipKey);
      if (!rate.allowed) {
        res.setHeader('Retry-After', String(rate.retryAfterSec));
        res.status(429).json({
          error: `Trop de tentatives incorrectes. Réessayez dans ${Math.ceil(rate.retryAfterSec / 60)} minute(s).`,
        });
        return;
      }

      const body = req.body as { password?: unknown } | undefined;
      if (typeof body?.password !== 'string' || !body.password) {
        res.status(400).json({ error: 'Veuillez saisir le premier mot de passe.' });
        return;
      }

      if (!(await verifyPasswordSlot(1, body.password))) {
        recordFailedAttempt(ipKey);
        res.status(401).json({ error: 'Premier mot de passe incorrect.' });
        return;
      }

      clearFailedAttempts(ipKey);
      const pending = issuePendingSession();
      res.json({
        step: 'second_password',
        pendingToken: pending.token,
        pendingExpiresAt: pending.expiresAt,
        secondaryConfigured: secondarySource !== 'none',
        primarySource,
        secondarySource,
      });
    })
  );

  // Step 2 (existing): Verify second password with valid pendingToken -> issue full session
  app.post(
    '/api/admin/login/step2',
    authJson,
    asyncHandler(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const pending = requirePendingSession(req);
      if (!pending) {
        res.status(401).json({
          error: 'Votre première vérification a expiré. Recommencez à l’étape 1.',
          restartStep1: true,
        });
        return;
      }

      const secondarySource = await getPasswordSource(2);
      if (secondarySource === 'none') {
        res.status(409).json({
          error: 'Le second mot de passe n’est pas encore défini.',
          needsSecondarySetup: true,
        });
        return;
      }

      const ipKey = `${getClientIpKey(req)}:step2`;
      const rate = checkRateLimit(ipKey);
      if (!rate.allowed) {
        res.setHeader('Retry-After', String(rate.retryAfterSec));
        res.status(429).json({
          error: `Trop de tentatives incorrectes. Réessayez dans ${Math.ceil(rate.retryAfterSec / 60)} minute(s).`,
        });
        return;
      }

      const body = req.body as { password2?: unknown } | undefined;
      if (typeof body?.password2 !== 'string' || !body.password2) {
        res.status(400).json({ error: 'Veuillez saisir le second mot de passe.' });
        return;
      }

      if (!(await verifyPasswordSlot(2, body.password2))) {
        recordFailedAttempt(ipKey);
        res.status(401).json({ error: 'Second mot de passe incorrect.' });
        return;
      }

      clearFailedAttempts(ipKey);
      pendingSessions.delete(pending.token);
      const session = issueSession();
      res.json({
        token: session.token,
        expiresAt: session.expiresAt,
        primarySource: await getPasswordSource(1),
        secondarySource,
      });
    })
  );

  // Step 2 (first-time setup): Requires valid pendingToken proving user passed password 1
  app.post(
    '/api/admin/setup-step2',
    authJson,
    asyncHandler(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const pending = requirePendingSession(req);
      if (!pending) {
        res.status(401).json({
          error: 'Votre première vérification a expiré. Recommencez à l’étape 1.',
          restartStep1: true,
        });
        return;
      }

      if ((await getPasswordSource(2)) !== 'none') {
        res.status(409).json({
          error: 'Un second mot de passe est déjà configuré.',
        });
        return;
      }

      const body = req.body as { password2?: unknown; confirmPassword2?: unknown } | undefined;
      const check2 = isValidNewPassword(body?.password2);
      if (!check2.ok) {
        res.status(400).json({ error: `Mot de passe n° 2 : ${check2.error}` });
        return;
      }
      if (typeof body?.confirmPassword2 !== 'string' || body.confirmPassword2 !== check2.value) {
        res.status(400).json({
          error: 'Les deux saisies du second mot de passe ne correspondent pas.',
        });
        return;
      }
      if (await verifyPasswordSlot(1, check2.value)) {
        res.status(400).json({
          error: 'Le second mot de passe doit être différent du premier.',
        });
        return;
      }

      try {
        const current = await storage.readAuthBundle();
        await storage.saveAuthBundle(
          {
            version: 2,
            primary: current.primary,
            secondary: buildPasswordRecord(check2.value),
          },
          false
        );
      } catch (err) {
        console.error('Failed to save secondary admin credential:', err);
        res.status(500).json({ error: "Impossible d'enregistrer le second mot de passe." });
        return;
      }

      pendingSessions.delete(pending.token);
      const session = issueSession();
      res.status(201).json({
        token: session.token,
        expiresAt: session.expiresAt,
        primarySource: await getPasswordSource(1),
        secondarySource: 'claimed',
      });
    })
  );

  app.post(
    '/api/admin/change-password',
    authJson,
    asyncHandler(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const session = requireAdminSession(req);
      if (!session) {
        res.status(401).json({ error: 'Session expirée. Veuillez vous reconnecter.' });
        return;
      }

      const body = req.body as {
        slot?: unknown;
        currentPassword?: unknown;
        newPassword?: unknown;
        confirmPassword?: unknown;
      } | undefined;

      const slot: 1 | 2 = body?.slot === 2 ? 2 : 1;
      const otherSlot: 1 | 2 = slot === 1 ? 2 : 1;
      const slotSource = await getPasswordSource(slot);
      if (slotSource === 'env') {
        const envName = slot === 1 ? 'ADMIN_PASSWORD' : 'ADMIN_PASSWORD_2';
        res.status(400).json({
          error: `Ce mot de passe est défini dans les secrets du serveur (${envName}). Modifiez-le depuis Paramètres -> Secrets.`,
        });
        return;
      }

      const changeKey = `${getClientIpKey(req)}:change-pwd`;
      const changeRate = checkRateLimit(changeKey);
      if (!changeRate.allowed) {
        res.setHeader('Retry-After', String(changeRate.retryAfterSec));
        res.status(429).json({
          error: `Trop de tentatives incorrectes. Réessayez dans ${Math.ceil(changeRate.retryAfterSec / 60)} minute(s).`,
        });
        return;
      }

      if (typeof body?.currentPassword !== 'string' || !body.currentPassword) {
        res.status(400).json({ error: 'Veuillez saisir votre mot de passe actuel.' });
        return;
      }

      if (!(await verifyPasswordSlot(slot, body.currentPassword))) {
        recordFailedAttempt(changeKey);
        res.status(401).json({ error: 'Le mot de passe actuel est incorrect.' });
        return;
      }
      clearFailedAttempts(changeKey);

      const check = isValidNewPassword(body.newPassword);
      if (!check.ok) {
        res.status(400).json({ error: check.error });
        return;
      }
      if (typeof body?.confirmPassword !== 'string' || body.confirmPassword !== check.value) {
        res.status(400).json({ error: 'Les deux nouveaux mots de passe ne correspondent pas.' });
        return;
      }
      if (await verifyPasswordSlot(otherSlot, check.value)) {
        res.status(400).json({
          error: 'Le nouveau mot de passe doit être différent de l’autre mot de passe de sécurité.',
        });
        return;
      }

      try {
        const bundle = await storage.readAuthBundle();
        const updatedRecord = buildPasswordRecord(check.value);
        await storage.saveAuthBundle(
          {
            version: 2,
            primary: slot === 1 ? updatedRecord : bundle.primary,
            secondary: slot === 2 ? updatedRecord : bundle.secondary,
          },
          false
        );
      } catch (err) {
        console.error('Failed to update admin credential:', err);
        res.status(500).json({ error: 'Impossible de mettre à jour le mot de passe.' });
        return;
      }

      sessions.clear();
      pendingSessions.clear();
      const nextSession = issueSession();
      res.json({
        token: nextSession.token,
        expiresAt: nextSession.expiresAt,
        primarySource: await getPasswordSource(1),
        secondarySource: await getPasswordSource(2),
      });
    })
  );

  app.post('/api/admin/logout', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const token = extractBearerToken(req);
    if (token) {
      sessions.delete(token);
      pendingSessions.delete(token);
    }
    res.json({ ok: true });
  });

  // --- Protected Admin Data Endpoints ---
  app.get(
    '/api/admin/registrations',
    asyncHandler(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      if (!requireAdminSession(req)) {
        res.status(401).json({ error: 'Session administrateur requise.' });
        return;
      }
      const list = await storage.listRegistrations();
      res.json(list);
    })
  );

  app.patch(
    '/api/admin/registrations/:code/status',
    authJson,
    asyncHandler(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      if (!requireAdminSession(req)) {
        res.status(401).json({ error: 'Session administrateur requise.' });
        return;
      }
      const code = String(req.params.code || '').trim().toUpperCase();
      if (!TRACKING_CODE_REGEX.test(code)) {
        res.status(400).json({ error: 'Code de suivi invalide.' });
        return;
      }
      const body = req.body as { status?: unknown; rejectionReason?: unknown } | undefined;
      const status = body?.status;
      if (status !== 'pending' && status !== 'confirmed' && status !== 'rejected') {
        res.status(400).json({ error: 'Statut invalide.' });
        return;
      }
      const reason = sanitizeString(body?.rejectionReason, 500);
      if (status === 'rejected' && !reason) {
        res.status(400).json({ error: 'Veuillez saisir un motif de refus.' });
        return;
      }

      const updated = await storage.updateRegistrationStatus(
        code,
        status,
        reason,
        new Date().toISOString()
      );
      if (!updated) {
        res.status(404).json({ error: 'Inscription introuvable.' });
        return;
      }

      res.json(updated);
    })
  );

  app.delete(
    '/api/admin/registrations/:code',
    asyncHandler(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      if (!requireAdminSession(req)) {
        res.status(401).json({ error: 'Session administrateur requise.' });
        return;
      }
      const code = String(req.params.code || '').trim().toUpperCase();
      if (!TRACKING_CODE_REGEX.test(code)) {
        res.status(400).json({ error: 'Code de suivi invalide.' });
        return;
      }
      const deleted = await storage.deleteRegistration(code);
      if (!deleted) {
        res.status(404).json({ error: 'Inscription introuvable.' });
        return;
      }
      res.json({ ok: true });
    })
  );

  app.put(
    '/api/admin/settings',
    settingsJson,
    asyncHandler(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      if (!requireAdminSession(req)) {
        res.status(401).json({ error: 'Session administrateur requise.' });
        return;
      }
      const body = req.body as Record<string, unknown> | undefined;
      if (!body || typeof body !== 'object') {
        res.status(400).json({ error: 'Paramètres invalides.' });
        return;
      }

      const logoRaw = typeof body.logoDataUrl === 'string' ? body.logoDataUrl : '';
      if (logoRaw && !isValidImageDataUrl(logoRaw, MAX_LOGO_DATA_URL_LENGTH)) {
        res.status(400).json({
          error: 'Logo invalide ou trop volumineux (JPG, JPEG, PNG ou WEBP).',
        });
        return;
      }

      const nextSettings: StoredSettings = {
        platformName: sanitizeString(body.platformName, 60, DEFAULT_SERVER_SETTINGS.platformName) || 'M.ZAK',
        logoDataUrl: logoRaw,
        tagline: sanitizeString(body.tagline, 160, DEFAULT_SERVER_SETTINGS.tagline),
        welcomeTitle: sanitizeString(body.welcomeTitle, 100, DEFAULT_SERVER_SETTINGS.welcomeTitle),
        welcomeMessage: sanitizeString(body.welcomeMessage, 400, DEFAULT_SERVER_SETTINGS.welcomeMessage),
        phonePromptMessage: sanitizeString(
          body.phonePromptMessage,
          350,
          DEFAULT_SERVER_SETTINGS.phonePromptMessage
        ),
        paymentTitle: sanitizeString(body.paymentTitle, 120, DEFAULT_SERVER_SETTINGS.paymentTitle),
        paymentAmount: Math.max(0, Math.min(10000000, Math.round(Number(body.paymentAmount) || 0))),
        paymentCurrency: sanitizeString(body.paymentCurrency, 16, 'FCFA') || 'FCFA',
        depositNumber: sanitizeString(body.depositNumber, 25, '97512262') || '97512262',
        paymentNote: sanitizeString(body.paymentNote, 500, DEFAULT_SERVER_SETTINGS.paymentNote),
        whatsappNumber: sanitizeString(body.whatsappNumber, 25, '96522262') || '96522262',
        receiptPromptMessage: sanitizeString(
          body.receiptPromptMessage,
          350,
          DEFAULT_SERVER_SETTINGS.receiptPromptMessage
        ),
        pendingMessage: sanitizeString(
          body.pendingMessage,
          500,
          DEFAULT_SERVER_SETTINGS.pendingMessage
        ),
        availableClasses: sanitizeStringList(
          body.availableClasses,
          DEFAULT_SERVER_SETTINGS.availableClasses
        ),
        availableSeries: sanitizeStringList(
          body.availableSeries,
          DEFAULT_SERVER_SETTINGS.availableSeries
        ),
        updatedAt: new Date().toISOString(),
      };

      await storage.saveSettings(nextSettings);
      res.json(nextSettings);
    })
  );

  // Global error handler for unexpected async errors (never leak internals or DB URLs)
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled server error:', err instanceof Error ? err.message : 'unknown error');
    if (res.headersSent) return;
    res.status(500).json({ error: 'Une erreur serveur est survenue. Veuillez réessayer.' });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(
      express.static(DIST_DIR, {
        index: false,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.webmanifest')) {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      const indexFile = path.resolve(DIST_DIR, 'index.html');
      if (indexFile.startsWith(DIST_DIR + path.sep) && fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    const modeLabel =
      storage.mode === 'postgres'
        ? 'PostgreSQL (persistant)'
        : 'local .data/ (ajoutez DATABASE_URL pour persister après redéploiement)';
    console.log(`M.ZAK server listening on http://localhost:${PORT} — stockage : ${modeLabel}`);
  });
}

void startServer();
