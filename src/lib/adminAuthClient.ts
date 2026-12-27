export type AdminPasswordSource = 'env' | 'claimed' | 'none';

export interface AdminAuthStatus {
  configured: boolean;
  primaryConfigured: boolean;
  secondaryConfigured: boolean;
  primarySource: AdminPasswordSource;
  secondarySource: AdminPasswordSource;
}

export interface AdminStep1Result {
  step: 'second_password';
  pendingToken: string;
  pendingExpiresAt: number;
  secondaryConfigured: boolean;
  primarySource: AdminPasswordSource;
  secondarySource: AdminPasswordSource;
}

export interface AdminSessionResult {
  token: string;
  expiresAt: number;
  primarySource: AdminPasswordSource;
  secondarySource: AdminPasswordSource;
}

function normalizeSource(value: unknown): AdminPasswordSource {
  return value === 'env' || value === 'claimed' ? value : 'none';
}

async function parseJsonSafe<T>(res: Response): Promise<T> {
  try {
    return (await res.json()) as T;
  } catch {
    return {} as T;
  }
}

export async function fetchAdminAuthStatus(): Promise<AdminAuthStatus> {
  const res = await fetch('/api/admin/status', {
    method: 'GET',
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error('Impossible de vérifier la configuration de sécurité.');
  }
  const data = await parseJsonSafe<Partial<AdminAuthStatus>>(res);
  const primarySource = normalizeSource(data.primarySource);
  const secondarySource = normalizeSource(data.secondarySource);
  const primaryConfigured = Boolean(data.primaryConfigured ?? primarySource !== 'none');
  const secondaryConfigured = Boolean(data.secondaryConfigured ?? secondarySource !== 'none');
  return {
    configured: primaryConfigured && secondaryConfigured,
    primaryConfigured,
    secondaryConfigured,
    primarySource,
    secondarySource,
  };
}

export async function setupAdminPasswords(params: {
  password1: string;
  confirmPassword1: string;
  password2: string;
  confirmPassword2: string;
}): Promise<AdminSessionResult> {
  const res = await fetch('/api/admin/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await parseJsonSafe<Partial<AdminSessionResult> & { error?: string }>(res);
  if (!res.ok || !data.token) {
    throw new Error(data.error || "Impossible d'enregistrer vos mots de passe.");
  }
  return {
    token: data.token,
    expiresAt: Number(data.expiresAt || 0),
    primarySource: normalizeSource(data.primarySource),
    secondarySource: normalizeSource(data.secondarySource),
  };
}

export async function loginAdminStep1(password: string): Promise<AdminStep1Result> {
  const res = await fetch('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ password }),
  });
  const data = await parseJsonSafe<
    Partial<AdminStep1Result> & { error?: string; needsSetup?: boolean }
  >(res);
  if (!res.ok || !data.pendingToken) {
    const err = new Error(data.error || 'Premier mot de passe incorrect.') as Error & {
      needsSetup?: boolean;
    };
    err.needsSetup = data.needsSetup;
    throw err;
  }
  return {
    step: 'second_password',
    pendingToken: data.pendingToken,
    pendingExpiresAt: Number(data.pendingExpiresAt || 0),
    secondaryConfigured: Boolean(data.secondaryConfigured),
    primarySource: normalizeSource(data.primarySource),
    secondarySource: normalizeSource(data.secondarySource),
  };
}

export async function loginAdminStep2(
  pendingToken: string,
  password2: string
): Promise<AdminSessionResult> {
  const res = await fetch('/api/admin/login/step2', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${pendingToken}`,
    },
    body: JSON.stringify({ password2 }),
  });
  const data = await parseJsonSafe<
    Partial<AdminSessionResult> & {
      error?: string;
      restartStep1?: boolean;
      needsSecondarySetup?: boolean;
    }
  >(res);
  if (!res.ok || !data.token) {
    const err = new Error(data.error || 'Second mot de passe incorrect.') as Error & {
      restartStep1?: boolean;
      needsSecondarySetup?: boolean;
    };
    err.restartStep1 = data.restartStep1;
    err.needsSecondarySetup = data.needsSecondarySetup;
    throw err;
  }
  return {
    token: data.token,
    expiresAt: Number(data.expiresAt || 0),
    primarySource: normalizeSource(data.primarySource),
    secondarySource: normalizeSource(data.secondarySource),
  };
}

export async function setupAdminSecondaryPassword(params: {
  pendingToken: string;
  password2: string;
  confirmPassword2: string;
}): Promise<AdminSessionResult> {
  const res = await fetch('/api/admin/setup-step2', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${params.pendingToken}`,
    },
    body: JSON.stringify({
      password2: params.password2,
      confirmPassword2: params.confirmPassword2,
    }),
  });
  const data = await parseJsonSafe<
    Partial<AdminSessionResult> & { error?: string; restartStep1?: boolean }
  >(res);
  if (!res.ok || !data.token) {
    const err = new Error(
      data.error || "Impossible d'enregistrer le second mot de passe."
    ) as Error & { restartStep1?: boolean };
    err.restartStep1 = data.restartStep1;
    throw err;
  }
  return {
    token: data.token,
    expiresAt: Number(data.expiresAt || 0),
    primarySource: normalizeSource(data.primarySource),
    secondarySource: normalizeSource(data.secondarySource),
  };
}

export async function changeAdminPassword(params: {
  token: string;
  slot: 1 | 2;
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<AdminSessionResult> {
  const res = await fetch('/api/admin/change-password', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${params.token}`,
    },
    body: JSON.stringify({
      slot: params.slot,
      currentPassword: params.currentPassword,
      newPassword: params.newPassword,
      confirmPassword: params.confirmPassword,
    }),
  });
  const data = await parseJsonSafe<Partial<AdminSessionResult> & { error?: string }>(res);
  if (!res.ok || !data.token) {
    throw new Error(data.error || 'Impossible de modifier le mot de passe.');
  }
  return {
    token: data.token,
    expiresAt: Number(data.expiresAt || 0),
    primarySource: normalizeSource(data.primarySource),
    secondarySource: normalizeSource(data.secondarySource),
  };
}

export async function logoutAdminPasswordSession(token: string): Promise<void> {
  if (!token) return;
  try {
    await fetch('/api/admin/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    // Best-effort revocation; local React state token is always cleared
  }
}
