import { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';

interface AdminInstallButtonProps {
  variant?: 'card' | 'sidebar' | 'header';
}

export function AdminInstallButton({ variant = 'header' }: AdminInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Hide automatically when already running as an installed standalone app
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  const buttonNode =
    variant === 'card' ? (
      <button
        type="button"
        onClick={() => void handleClick()}
        className="w-full min-h-[42px] px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs sm:text-sm font-medium text-[#0F1E33] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
      >
        <Smartphone className="h-4 w-4 text-[#1D4ED8] shrink-0" aria-hidden="true" />
        Installer l&apos;app sur mon téléphone
      </button>
    ) : variant === 'sidebar' ? (
      <button
        type="button"
        onClick={() => void handleClick()}
        className="w-full min-h-[40px] px-3 rounded-lg bg-[#1D4ED8] hover:bg-[#1e40af] text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
      >
        <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Installer sur mon téléphone
      </button>
    ) : (
      <button
        type="button"
        onClick={() => void handleClick()}
        className="min-h-[38px] px-3 rounded-lg bg-[#0F1E33] hover:bg-[#1a2f4d] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
        aria-label="Installer M.ZAK Admin sur mon téléphone"
      >
        <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="hidden sm:inline">Installer l&apos;app</span>
      </button>
    );

  return (
    <>
      {buttonNode}

      {showGuide && (
        <div
          className="fixed inset-0 z-50 bg-[#0F1E33]/55 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setShowGuide(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-guide-title"
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white border border-slate-200 p-6 shadow-xl space-y-4 animate-step-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="h-10 w-10 rounded-xl bg-[#0F1E33] text-white flex items-center justify-center shrink-0">
                  <Smartphone className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h3
                    id="pwa-install-guide-title"
                    className="text-base font-bold text-[#0F1E33]"
                  >
                    Installer M.ZAK Admin
                  </h3>
                  <p className="text-xs text-slate-500">
                    Uniquement pour vous sur votre téléphone
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="h-8 w-8 rounded-lg hover:bg-slate-100 text-slate-500 flex items-center justify-center cursor-pointer"
                aria-label="Fermer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2.5 text-sm text-slate-700 leading-relaxed list-decimal list-inside">
                <li>
                  Ouvrez cette page <strong>/admin</strong> directement dans{' '}
                  <strong>Safari</strong> sur votre iPhone ou iPad.
                </li>
                <li>
                  Appuyez sur le bouton <strong>Partager</strong> (carré avec flèche vers le haut).
                </li>
                <li>
                  Faites défiler puis appuyez sur{' '}
                  <strong>Sur l&apos;écran d&apos;accueil</strong>.
                </li>
                <li>
                  Validez <strong>Ajouter</strong> : l&apos;icône{' '}
                  <strong>M.ZAK Admin</strong> apparaît sur votre téléphone et ouvre directement votre tableau de bord.
                </li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-sm text-slate-700 leading-relaxed list-decimal list-inside">
                <li>
                  Ouvrez cette page <strong>/admin</strong> dans{' '}
                  <strong>Google Chrome</strong> ou <strong>Microsoft Edge</strong> (hors aperçu intégré).
                </li>
                <li>
                  Appuyez sur le menu <strong>⋮</strong> en haut à droite du navigateur.
                </li>
                <li>
                  Choisissez <strong>Installer l&apos;application</strong> ou{' '}
                  <strong>Ajouter à l&apos;écran d&apos;accueil</strong>.
                </li>
                <li>
                  L&apos;icône <strong>M.ZAK Admin</strong> s&apos;installe sur votre téléphone et ouvre directement votre espace privé.
                </li>
              </ol>
            )}

            <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 leading-relaxed">
              Les élèves n&apos;ont rien à installer : envoyez-leur simplement le lien d&apos;inscription depuis l&apos;onglet <strong>Envoyer le lien</strong>.
            </p>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full min-h-[42px] rounded-xl bg-[#0F1E33] hover:bg-[#1a2f4d] text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              Compris
            </button>
          </div>
        </div>
      )}
    </>
  );
}
