import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Plus,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { savePlatformSettings } from '../../lib/mzakService';
import type { PlatformSettings } from '../../types';
import { compressLogoImage } from '../../utils/image';
import { BrandMark } from '../BrandMark';

interface AdminSettingsProps {
  adminToken: string;
  settings: PlatformSettings;
  onSaved: (updated: PlatformSettings) => void;
}

export function AdminSettings({ adminToken, settings, onSaved }: AdminSettingsProps) {
  const [form, setForm] = useState<PlatformSettings>(settings);
  const [newClass, setNewClass] = useState('');
  const [newSeries, setNewSeries] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const logoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const update = <K extends keyof PlatformSettings>(key: K, value: PlatformSettings[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (error) setError('');
    if (success) setSuccess('');
  };

  const handleLogoFile = async (file: File | undefined) => {
    if (!file) return;
    setUploadingLogo(true);
    setError('');
    try {
      const compressed = await compressLogoImage(file);
      update('logoDataUrl', compressed.dataUrl);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de charger ce logo.'
      );
    } finally {
      setUploadingLogo(false);
      if (logoInputRef.current) logoInputRef.current.value = '';
    }
  };

  const addClass = () => {
    const val = newClass.trim();
    if (!val) return;
    if (form.availableClasses.includes(val)) {
      setNewClass('');
      return;
    }
    if (form.availableClasses.length >= 25) {
      setError('Maximum 25 classes autorisées.');
      return;
    }
    update('availableClasses', [...form.availableClasses, val]);
    setNewClass('');
  };

  const removeClass = (target: string) => {
    if (form.availableClasses.length <= 1) {
      setError('Vous devez conserver au moins une classe.');
      return;
    }
    update(
      'availableClasses',
      form.availableClasses.filter((c) => c !== target)
    );
  };

  const addSeries = () => {
    const val = newSeries.trim();
    if (!val) return;
    if (form.availableSeries.includes(val)) {
      setNewSeries('');
      return;
    }
    if (form.availableSeries.length >= 25) {
      setError('Maximum 25 séries autorisées.');
      return;
    }
    update('availableSeries', [...form.availableSeries, val]);
    setNewSeries('');
  };

  const removeSeries = (target: string) => {
    if (form.availableSeries.length <= 1) {
      setError('Vous devez conserver au moins une série.');
      return;
    }
    update(
      'availableSeries',
      form.availableSeries.filter((s) => s !== target)
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const saved = await savePlatformSettings(form, adminToken);
      onSaved(saved);
      setSuccess('Paramètres enregistrés et appliqués immédiatement.');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Impossible d'enregistrer les paramètres."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-4xl animate-step-in">
      {error && (
        <div
          className="flex items-start gap-2.5 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-800"
          role="alert"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="flex items-start gap-2.5 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{success}</span>
        </div>
      )}

      {/* Identity & Logo */}
      <section className="rounded-xl bg-white border border-slate-200 p-5 sm:p-6 space-y-5">
        <h2 className="text-base font-semibold text-[#0F1E33]">
          Identité et présentation
        </h2>

        <div className="flex flex-wrap items-center gap-4">
          <BrandMark
            logoDataUrl={form.logoDataUrl}
            platformName={form.platformName}
            size="lg"
          />
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={logoInputRef}
              type="file"
              accept="image/jpeg,image/jpg,image/png,image/webp"
              className="hidden"
              onChange={(e) => void handleLogoFile(e.target.files?.[0])}
            />
            <button
              type="button"
              disabled={uploadingLogo}
              onClick={() => logoInputRef.current?.click()}
              className="min-h-[40px] px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0F1E33] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              {uploadingLogo ? 'Chargement...' : 'Importer un logo'}
            </button>
            {form.logoDataUrl && (
              <button
                type="button"
                onClick={() => update('logoDataUrl', '')}
                className="min-h-[40px] px-3 rounded-lg border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Retirer
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="set-name" className="block text-xs font-medium text-slate-600 mb-1.5">
              Nom de la plateforme
            </label>
            <input
              id="set-name"
              type="text"
              maxLength={60}
              value={form.platformName}
              onChange={(e) => update('platformName', e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3.5 text-sm text-[#0F1E33] focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="set-tagline" className="block text-xs font-medium text-slate-600 mb-1.5">
              Sous-titre / présentation courte
            </label>
            <input
              id="set-tagline"
              type="text"
              maxLength={160}
              value={form.tagline}
              onChange={(e) => update('tagline', e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3.5 text-sm text-[#0F1E33] focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* Payment & WhatsApp */}
      <section className="rounded-xl bg-white border border-slate-200 p-5 sm:p-6 space-y-5">
        <h2 className="text-base font-semibold text-[#0F1E33]">
          Paiement et contact WhatsApp
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label htmlFor="set-amount" className="block text-xs font-medium text-slate-600 mb-1.5">
              Montant du dépôt
            </label>
            <input
              id="set-amount"
              type="number"
              min={0}
              max={10000000}
              value={form.paymentAmount}
              onChange={(e) => update('paymentAmount', Number(e.target.value))}
              className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3.5 font-mono text-sm text-[#0F1E33] tabular-nums focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="set-currency" className="block text-xs font-medium text-slate-600 mb-1.5">
              Devise
            </label>
            <input
              id="set-currency"
              type="text"
              maxLength={16}
              value={form.paymentCurrency}
              onChange={(e) => update('paymentCurrency', e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3.5 text-sm text-[#0F1E33] focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="set-deposit" className="block text-xs font-medium text-slate-600 mb-1.5">
              Numéro de dépôt
            </label>
            <input
              id="set-deposit"
              type="text"
              maxLength={25}
              value={form.depositNumber}
              onChange={(e) => update('depositNumber', e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3.5 font-mono text-sm text-[#0F1E33] tabular-nums focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="set-whatsapp" className="block text-xs font-medium text-slate-600 mb-1.5">
              Numéro WhatsApp contact
            </label>
            <input
              id="set-whatsapp"
              type="text"
              maxLength={25}
              value={form.whatsappNumber}
              onChange={(e) => update('whatsappNumber', e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3.5 font-mono text-sm text-[#0F1E33] tabular-nums focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* Classes & Series */}
      <section className="rounded-xl bg-white border border-slate-200 p-5 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <h2 className="text-base font-semibold text-[#0F1E33] mb-3">
            Classes disponibles
          </h2>
          <div className="flex gap-2 mb-3">
            <input
              type="text"
              value={newClass}
              onChange={(e) => setNewClass(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addClass();
                }
              }}
              placeholder="Ajouter une classe (ex : Terminale)"
              maxLength={50}
              className="flex-1 min-h-[42px] rounded-lg border border-slate-300 px-3 text-sm text-[#0F1E33] focus:border-[#1D4ED8] focus:outline-none"
            />
            <button
              type="button"
              onClick={addClass}
              className="min-h-[42px] px-3.5 rounded-lg bg-[#0F1E33] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Ajouter
            </button>
          </div>
          <ul className="space-y-1.5">
            {form.availableClasses.map((cls) => (
              <li
                key={cls}
                className="flex items-center justify-between px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-sm text-[#0F1E33]"
              >
                <span>{cls}</span>
                <button
                  type="button"
                  onClick={() => removeClass(cls)}
                  className="text-slate-400 hover:text-red-700 p-1 cursor-pointer"
                  aria-label={`Supprimer la classe ${cls}`}
                >
                  <X className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h2 className="text-base font-semibold text-[#0F1E33] mb-3">
            Séries disponibles
          </h2>
          <div className="flex gap-2 mb-3">
            <input
              type="text"
              value={newSeries}
              onChange={(e) => setNewSeries(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addSeries();
                }
              }}
              placeholder="Ajouter une série (ex : C, D, A4)"
              maxLength={50}
              className="flex-1 min-h-[42px] rounded-lg border border-slate-300 px-3 text-sm text-[#0F1E33] focus:border-[#1D4ED8] focus:outline-none"
            />
            <button
              type="button"
              onClick={addSeries}
              className="min-h-[42px] px-3.5 rounded-lg bg-[#0F1E33] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Ajouter
            </button>
          </div>
          <ul className="space-y-1.5">
            {form.availableSeries.map((ser) => (
              <li
                key={ser}
                className="flex items-center justify-between px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-sm text-[#0F1E33]"
              >
                <span>{ser}</span>
                <button
                  type="button"
                  onClick={() => removeSeries(ser)}
                  className="text-slate-400 hover:text-red-700 p-1 cursor-pointer"
                  aria-label={`Supprimer la série ${ser}`}
                >
                  <X className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Messages displayed during registration */}
      <section className="rounded-xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
        <h2 className="text-base font-semibold text-[#0F1E33]">
          Messages affichés pendant l&apos;inscription
        </h2>
        <div className="space-y-4">
          <div>
            <label htmlFor="set-welcome-title" className="block text-xs font-medium text-slate-600 mb-1.5">
              Titre d&apos;accueil (Étape 1)
            </label>
            <input
              id="set-welcome-title"
              type="text"
              maxLength={100}
              value={form.welcomeTitle}
              onChange={(e) => update('welcomeTitle', e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3.5 text-sm text-[#0F1E33] focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="set-welcome-msg" className="block text-xs font-medium text-slate-600 mb-1.5">
              Message de bienvenue (Étape 1)
            </label>
            <textarea
              id="set-welcome-msg"
              rows={2}
              maxLength={400}
              value={form.welcomeMessage}
              onChange={(e) => update('welcomeMessage', e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#0F1E33] focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="set-phone-msg" className="block text-xs font-medium text-slate-600 mb-1.5">
              Consigne téléphone (Étape 3)
            </label>
            <textarea
              id="set-phone-msg"
              rows={2}
              maxLength={350}
              value={form.phonePromptMessage}
              onChange={(e) => update('phonePromptMessage', e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#0F1E33] focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="set-pay-title" className="block text-xs font-medium text-slate-600 mb-1.5">
              Titre paiement (Étape 5)
            </label>
            <input
              id="set-pay-title"
              type="text"
              maxLength={120}
              value={form.paymentTitle}
              onChange={(e) => update('paymentTitle', e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3.5 text-sm text-[#0F1E33] focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="set-pay-note" className="block text-xs font-medium text-slate-600 mb-1.5">
              Rappel sur le reçu (Étape 5)
            </label>
            <textarea
              id="set-pay-note"
              rows={2}
              maxLength={500}
              value={form.paymentNote}
              onChange={(e) => update('paymentNote', e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#0F1E33] focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="set-receipt-msg" className="block text-xs font-medium text-slate-600 mb-1.5">
              Consigne justificatif (Étape 6)
            </label>
            <textarea
              id="set-receipt-msg"
              rows={2}
              maxLength={350}
              value={form.receiptPromptMessage}
              onChange={(e) => update('receiptPromptMessage', e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#0F1E33] focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="set-pending-msg" className="block text-xs font-medium text-slate-600 mb-1.5">
              Message récapitulatif après envoi
            </label>
            <textarea
              id="set-pending-msg"
              rows={3}
              maxLength={500}
              value={form.pendingMessage}
              onChange={(e) => update('pendingMessage', e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#0F1E33] focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>
        </div>
      </section>

      <div className="flex justify-end pb-4">
        <button
          type="submit"
          disabled={saving}
          className="min-h-[48px] px-7 rounded-xl bg-[#0F1E33] hover:bg-[#1a2f4d] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
        >
          {saving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Enregistrement...
            </>
          ) : (
            <>
              <Save className="h-4 w-4" aria-hidden="true" />
              Enregistrer les paramètres
            </>
          )}
        </button>
      </div>
    </form>
  );
}
