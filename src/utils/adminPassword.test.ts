import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateAdminPasswordInput,
  validateDoublePasswordPair,
} from './adminPassword';

test('validateAdminPasswordInput enforces length and confirmation match', () => {
  assert.equal(validateAdminPasswordInput('').ok, false);
  assert.equal(validateAdminPasswordInput('1234567').ok, false);
  assert.equal(validateAdminPasswordInput('MonMotDePasse2026').ok, true);
  assert.equal(
    validateAdminPasswordInput('MonMotDePasse2026', 'AutreMotDePasse').ok,
    false
  );
  assert.equal(
    validateAdminPasswordInput('MonMotDePasse2026', 'MonMotDePasse2026').ok,
    true
  );
  assert.equal(validateAdminPasswordInput('a'.repeat(130)).ok, false);
});

test('validateDoublePasswordPair enforces distinct valid passwords', () => {
  assert.equal(
    validateDoublePasswordPair({
      password1: 'PremierSecret2026',
      confirmPassword1: 'PremierSecret2026',
      password2: 'PremierSecret2026',
      confirmPassword2: 'PremierSecret2026',
    }).ok,
    false
  );
  assert.equal(
    validateDoublePasswordPair({
      password1: 'PremierSecret2026',
      confirmPassword1: 'Mismatch2026',
      password2: 'SecondSecret2026',
      confirmPassword2: 'SecondSecret2026',
    }).ok,
    false
  );
  assert.equal(
    validateDoublePasswordPair({
      password1: 'PremierSecret2026',
      confirmPassword1: 'PremierSecret2026',
      password2: 'court',
      confirmPassword2: 'court',
    }).ok,
    false
  );
  assert.equal(
    validateDoublePasswordPair({
      password1: 'PremierSecret2026',
      confirmPassword1: 'PremierSecret2026',
      password2: 'SecondSecret2026',
      confirmPassword2: 'SecondSecret2026',
    }).ok,
    true
  );
});
