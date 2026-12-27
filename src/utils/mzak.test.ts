import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAdminToStudentMessage,
  buildRegistrationInviteUrl,
  buildStudentConfirmationMessage,
  buildStudentInviteMessage,
  buildTrackingUrl,
  buildWhatsAppLink,
  canDownloadOfficialReceipt,
  computeDashboardStats,
  filterRegistrations,
  generateTrackingCode,
  isValidPhone,
  isValidTrackingCode,
  parseRouteFromLocation,
  validateDraftStep,
  validateReceiptFile,
} from './mzak';
import type { RegistrationDraft, RegistrationRecord } from '../types';

test('generateTrackingCode produces valid unique MZ-YYYY-XXXXXXXX codes', () => {
  const set = new Set<string>();
  for (let i = 0; i < 50; i++) {
    const code = generateTrackingCode(2026);
    assert.equal(isValidTrackingCode(code), true, `Invalid code: ${code}`);
    assert.equal(code.startsWith('MZ-2026-'), true);
    assert.equal(code.length, 16);
    set.add(code);
  }
  assert.equal(set.size, 50);
});

test('isValidPhone validates local and international formats accurately', () => {
  assert.equal(isValidPhone('96522262'), true);
  assert.equal(isValidPhone('+227 96 52 22 62'), true);
  assert.equal(isValidPhone('96-52-22-62'), true);
  assert.equal(isValidPhone('0022796522262'), true);
  assert.equal(isValidPhone('12345'), false);
  assert.equal(isValidPhone('abc96522262'), false);
  assert.equal(isValidPhone(''), false);
});

test('buildWhatsAppLink and messages encode cleanly', () => {
  const url = buildWhatsAppLink(
    '96522262',
    buildStudentConfirmationMessage({
      platformName: 'M.ZAK',
      firstName: 'Amina',
      lastName: 'Moussa',
      trackingCode: 'MZ-2026-ABCD2345',
      className: 'Terminale',
      series: 'C',
    })
  );
  assert.equal(url.startsWith('https://wa.me/22796522262?text='), true);
  assert.equal(decodeURIComponent(url.split('?text=')[1]).includes('MZ-2026-ABCD2345'), true);

  const adminMsg = buildAdminToStudentMessage({
    platformName: 'M.ZAK',
    firstName: 'Ibrahim',
    lastName: 'Sani',
    trackingCode: 'MZ-2026-EFGH6789',
    status: 'rejected',
    rejectionReason: 'Photo du reçu floue',
    trackingUrl: 'https://mzak.example/?suivi=MZ-2026-EFGH6789',
  });
  assert.equal(adminMsg.includes('Photo du reçu floue'), true);
});

test('validateReceiptFile allows JPG, JPEG, PNG, WEBP and rejects SVG/PDF/oversized', () => {
  assert.equal(validateReceiptFile({ type: 'image/jpeg', size: 120000 }).ok, true);
  assert.equal(validateReceiptFile({ type: 'image/png', size: 450000 }).ok, true);
  assert.equal(validateReceiptFile({ type: 'image/webp', size: 80000 }).ok, true);
  assert.equal(validateReceiptFile({ type: 'image/svg+xml', size: 1200 }).ok, false);
  assert.equal(validateReceiptFile({ type: 'application/pdf', size: 12000 }).ok, false);
  assert.equal(validateReceiptFile({ type: 'image/jpeg', size: 12 * 1024 * 1024 }).ok, false);
  assert.equal(validateReceiptFile({ type: 'image/jpeg', size: 0 }).ok, false);
});

test('validateDraftStep blocks incomplete steps strictly', () => {
  const empty: RegistrationDraft = {
    lastName: '',
    firstName: '',
    phone: '',
    className: '',
    series: '',
    receiptDataUrl: '',
    receiptFileName: '',
    receiptMimeType: '',
    receiptSizeBytes: 0,
  };
  assert.equal(validateDraftStep(2, empty).ok, false);
  assert.equal(validateDraftStep(2, { ...empty, lastName: 'Diallo', firstName: 'Omar' }).ok, true);
  assert.equal(validateDraftStep(3, empty).ok, false);
  assert.equal(validateDraftStep(3, { ...empty, phone: '96522262' }).ok, true);
  assert.equal(validateDraftStep(4, { ...empty, className: '3ème' }).ok, false);
  assert.equal(validateDraftStep(4, { ...empty, className: '3ème', series: 'Général (Collège)' }).ok, true);
  assert.equal(validateDraftStep(6, empty).ok, false);
  assert.equal(
    validateDraftStep(6, {
      ...empty,
      receiptDataUrl: 'data:image/jpeg;base64,AAAA',
      receiptMimeType: 'image/jpeg',
      receiptFileName: 'recu.jpg',
      receiptSizeBytes: 5000,
    }).ok,
    true
  );
});

test('canDownloadOfficialReceipt only allows confirmed status', () => {
  assert.equal(canDownloadOfficialReceipt('pending'), false);
  assert.equal(canDownloadOfficialReceipt('rejected'), false);
  assert.equal(canDownloadOfficialReceipt('confirmed'), true);
});

test('computeDashboardStats and filterRegistrations compute accurately', () => {
  const records: RegistrationRecord[] = [
    {
      id: 'MZ-2026-AAAA2222',
      trackingCode: 'MZ-2026-AAAA2222',
      lastName: 'Adamou',
      firstName: 'Fatima',
      fullNameLower: 'adamou fatima',
      phone: '96000001',
      className: 'Terminale',
      series: 'D',
      amount: 500,
      currency: 'FCFA',
      depositNumber: '96522262',
      status: 'confirmed',
      rejectionReason: '',
      receiptFileName: 'r1.jpg',
      receiptMimeType: 'image/jpeg',
      receiptSizeBytes: 40000,
      createdAt: new Date('2026-03-01T10:00:00Z'),
      updatedAt: new Date('2026-03-01T11:00:00Z'),
      confirmedAt: new Date('2026-03-01T11:00:00Z'),
      rejectedAt: null,
    },
    {
      id: 'MZ-2026-BBBB3333',
      trackingCode: 'MZ-2026-BBBB3333',
      lastName: 'Issa',
      firstName: 'Moussa',
      fullNameLower: 'issa moussa',
      phone: '96000002',
      className: 'Terminale',
      series: 'C',
      amount: 500,
      currency: 'FCFA',
      depositNumber: '96522262',
      status: 'pending',
      rejectionReason: '',
      receiptFileName: 'r2.jpg',
      receiptMimeType: 'image/jpeg',
      receiptSizeBytes: 50000,
      createdAt: new Date('2026-03-02T10:00:00Z'),
      updatedAt: new Date('2026-03-02T10:00:00Z'),
      confirmedAt: null,
      rejectedAt: null,
    },
    {
      id: 'MZ-2026-CCCC4444',
      trackingCode: 'MZ-2026-CCCC4444',
      lastName: 'Kader',
      firstName: 'Salma',
      fullNameLower: 'kader salma',
      phone: '96000003',
      className: '3ème',
      series: 'Général (Collège)',
      amount: 500,
      currency: 'FCFA',
      depositNumber: '96522262',
      status: 'rejected',
      rejectionReason: 'Montant insuffisant',
      receiptFileName: 'r3.jpg',
      receiptMimeType: 'image/jpeg',
      receiptSizeBytes: 30000,
      createdAt: new Date('2026-03-03T10:00:00Z'),
      updatedAt: new Date('2026-03-03T12:00:00Z'),
      confirmedAt: null,
      rejectedAt: new Date('2026-03-03T12:00:00Z'),
    },
  ];

  const stats = computeDashboardStats(records);
  assert.equal(stats.total, 3);
  assert.equal(stats.pending, 1);
  assert.equal(stats.confirmed, 1);
  assert.equal(stats.rejected, 1);
  assert.equal(stats.totalDeclaredAmount, 1500);
  assert.equal(stats.confirmedAmount, 500);
  assert.equal(stats.byClass[0].name, 'Terminale');
  assert.equal(stats.byClass[0].count, 2);

  assert.equal(filterRegistrations(records, 'fatima', 'all').length, 1);
  assert.equal(filterRegistrations(records, 'CCCC4444', 'all').length, 1);
  assert.equal(filterRegistrations(records, '', 'pending').length, 1);
  assert.equal(filterRegistrations(records, 'issa', 'confirmed').length, 0);
});

test('parseRouteFromLocation and buildTrackingUrl work cleanly', () => {
  assert.deepEqual(parseRouteFromLocation('/', ''), { view: 'register', code: '' });
  assert.deepEqual(parseRouteFromLocation('/admin', ''), { view: 'admin', code: '' });
  assert.deepEqual(parseRouteFromLocation('/suivi', ''), { view: 'track', code: '' });
  assert.deepEqual(parseRouteFromLocation('/', '?suivi=mz-2026-abcd2345'), {
    view: 'track',
    code: 'MZ-2026-ABCD2345',
  });
  assert.equal(
    buildTrackingUrl('https://mzak.app/', 'MZ-2026-ABCD2345'),
    'https://mzak.app/?suivi=MZ-2026-ABCD2345'
  );
  assert.equal(buildRegistrationInviteUrl('https://mzak.app///'), 'https://mzak.app/');
});

test('buildStudentInviteMessage builds clean WhatsApp invite link without admin URL', () => {
  const msg = buildStudentInviteMessage({
    platformName: 'M.ZAK',
    studentName: 'Aminata',
    amount: 500,
    currency: 'FCFA',
    depositNumber: '97512262',
    registrationUrl: 'https://mzak.app/',
  });
  assert.equal(msg.includes('Bonjour Aminata,'), true);
  assert.equal(msg.includes('https://mzak.app/'), true);
  assert.equal(msg.includes('97512262'), true);
  assert.equal(msg.includes('/admin'), false);

  const waUrl = buildWhatsAppLink('97512262', msg);
  assert.equal(waUrl.startsWith('https://wa.me/22797512262?text='), true);
  assert.equal(decodeURIComponent(waUrl.split('?text=')[1]).includes('97512262'), true);
});

