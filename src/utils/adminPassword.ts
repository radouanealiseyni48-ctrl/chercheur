export const MIN_ADMIN_PASSWORD_LENGTH = 8;
export const MAX_ADMIN_PASSWORD_LENGTH = 128;

export function validateAdminPasswordInput(
  password: string,
  confirmPassword?: string
): { ok: true } | { ok: false; error: string } {
  if (!password) {
    return { ok: false, error: 'Veuillez saisir un mot de passe.' };
  }
  if (password.length < MIN_ADMIN_PASSWORD_LENGTH) {
    return {
      ok: false,
      error: `Le mot de passe doit contenir au moins ${MIN_ADMIN_PASSWORD_LENGTH} caractères.`,
    };
  }
  if (password.length > MAX_ADMIN_PASSWORD_LENGTH) {
    return {
      ok: false,
      error: `Le mot de passe ne doit pas dépasser ${MAX_ADMIN_PASSWORD_LENGTH} caractères.`,
    };
  }
  if (confirmPassword !== undefined && password !== confirmPassword) {
    return { ok: false, error: 'Les deux mots de passe ne correspondent pas.' };
  }
  return { ok: true };
}

export function validateDoublePasswordPair(params: {
  password1: string;
  confirmPassword1: string;
  password2: string;
  confirmPassword2: string;
}): { ok: true } | { ok: false; error: string } {
  const check1 = validateAdminPasswordInput(params.password1, params.confirmPassword1);
  if (!check1.ok) {
    return { ok: false, error: `Mot de passe n° 1 : ${check1.error}` };
  }
  const check2 = validateAdminPasswordInput(params.password2, params.confirmPassword2);
  if (!check2.ok) {
    return { ok: false, error: `Mot de passe n° 2 : ${check2.error}` };
  }
  if (params.password1 === params.password2) {
    return {
      ok: false,
      error: 'Les deux mots de passe de sécurité doivent être différents.',
    };
  }
  return { ok: true };
}
