import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  createStorage,
  DEFAULT_SERVER_SETTINGS,
  mapRowToReceipt,
  mapRowToRegistration,
  mergeSettings,
  parseAuthBundle,
} from './storage.ts';

test('file storage persists settings, registrations, receipts, status updates, and deletes', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mzak-storage-test-'));
  try {
    const store = createStorage(tmpDir);
    assert.equal(store.mode, 'file');
    await store.init();

    const initialSettings = await store.getSettings();
    assert.equal(initialSettings.depositNumber, '97512262');

    await store.saveSettings({
      ...initialSettings,
      platformName: 'M.ZAK TEST',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
    assert.equal((await store.getSettings()).platformName, 'M.ZAK TEST');

    const now = '2026-01-01T10:00:00.000Z';
    const reg = {
      id: 'MZ-2026-ABCD2345',
      trackingCode: 'MZ-2026-ABCD2345',
      lastName: 'Diallo',
      firstName: 'Amina',
      fullNameLower: 'diallo amina',
      phone: '97112233',
      className: 'Terminale',
      series: 'D',
      amount: 500,
      currency: 'FCFA',
      depositNumber: '97512262',
      status: 'pending' as const,
      rejectionReason: '',
      receiptFileName: 'recu.png',
      receiptMimeType: 'image/png' as const,
      receiptSizeBytes: 70,
      createdAt: now,
      updatedAt: now,
      confirmedAt: null,
      rejectedAt: null,
    };
    const receipt = {
      registrationId: reg.id,
      dataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      fileName: 'recu.png',
      mimeType: 'image/png' as const,
      sizeBytes: 70,
      uploadedAt: now,
    };

    await store.createRegistration(reg, receipt);

    // Simulate a fresh server instance / restart pointing at the same storage
    const restartedStore = createStorage(tmpDir);
    await restartedStore.init();
    assert.equal((await restartedStore.listRegistrations()).length, 1);
    assert.equal((await restartedStore.getRegistrationByCode(reg.id))?.firstName, 'Amina');
    assert.equal((await restartedStore.getReceiptByCode(reg.id))?.fileName, 'recu.png');

    const confirmed = await restartedStore.updateRegistrationStatus(
      reg.id,
      'confirmed',
      '',
      '2026-01-01T12:00:00.000Z'
    );
    assert.equal(confirmed?.status, 'confirmed');
    assert.equal(confirmed?.confirmedAt, '2026-01-01T12:00:00.000Z');

    assert.equal(await restartedStore.deleteRegistration(reg.id), true);
    assert.equal(await restartedStore.getRegistrationByCode(reg.id), null);
    assert.equal(await restartedStore.getReceiptByCode(reg.id), null);
    assert.equal(await restartedStore.deleteRegistration(reg.id), false);

    // createOnly auth protection
    await store.saveAuthBundle(
      {
        version: 2,
        primary: { algorithm: 'scrypt', salt: 'aa', hash: 'bb', updatedAt: now },
        secondary: null,
      },
      true
    );
    assert.equal(await store.hasStoredAuthBundle(), true);
    await assert.rejects(
      () =>
        store.saveAuthBundle(
          {
            version: 2,
            primary: { algorithm: 'scrypt', salt: 'cc', hash: 'dd', updatedAt: now },
            secondary: null,
          },
          true
        ),
      (err: unknown) => (err as { code?: string })?.code === 'EEXIST'
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('row mapping and bundle parsing preserve schema invariants', () => {
  const mappedReg = mapRowToRegistration({
    id: 'MZ-2026-WXYZ2345',
    tracking_code: 'MZ-2026-WXYZ2345',
    last_name: 'Konate',
    first_name: 'Moussa',
    full_name_lower: 'konate moussa',
    phone: '97554433',
    class_name: 'Première',
    series: 'C',
    amount: 500,
    currency: 'FCFA',
    deposit_number: '97512262',
    status: 'confirmed',
    rejection_reason: '',
    receipt_file_name: 'proof.jpg',
    receipt_mime_type: 'image/jpeg',
    receipt_size_bytes: 1200,
    created_at: new Date('2026-01-02T00:00:00.000Z'),
    updated_at: new Date('2026-01-02T01:00:00.000Z'),
    confirmed_at: new Date('2026-01-02T01:00:00.000Z'),
    rejected_at: null,
  });
  assert.equal(mappedReg.trackingCode, 'MZ-2026-WXYZ2345');
  assert.equal(mappedReg.status, 'confirmed');
  assert.equal(mappedReg.depositNumber, '97512262');
  assert.equal(mappedReg.rejectedAt, null);

  const mappedReceipt = mapRowToReceipt({
    registration_id: 'MZ-2026-WXYZ2345',
    data_url: 'data:image/jpeg;base64,AAAA',
    file_name: 'proof.jpg',
    mime_type: 'image/jpeg',
    size_bytes: 1200,
    uploaded_at: new Date('2026-01-02T00:00:00.000Z'),
  });
  assert.equal(mappedReceipt.registrationId, 'MZ-2026-WXYZ2345');
  assert.equal(mappedReceipt.mimeType, 'image/jpeg');

  const merged = mergeSettings({ paymentAmount: 1000 });
  assert.equal(merged.paymentAmount, 1000);
  assert.equal(merged.depositNumber, DEFAULT_SERVER_SETTINGS.depositNumber);

  const legacyAuth = parseAuthBundle({
    algorithm: 'scrypt',
    salt: '11',
    hash: '22',
    updatedAt: '2026-01-01T00:00:00.000Z',
  });
  assert.equal(legacyAuth.version, 2);
  assert.equal(legacyAuth.primary?.salt, '11');
  assert.equal(legacyAuth.secondary, null);
});
