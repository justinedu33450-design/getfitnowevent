import { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        aria-label="Installer l’application GetFitNow"
        title="Installer l’application"
        className="inline-flex h-11 items-center gap-1.5 rounded-full bg-[#B8ECE4] px-3.5 text-[13px] font-semibold text-[#14181A] transition-colors duration-150 hover:bg-[#C5F1EA] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B8ECE4] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#1E2225]"
      >
        <Download className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span className="hidden sm:inline">Installer</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          aria-label="Ajouter l’application sur l’écran d’accueil"
          title="Ajouter sur l’écran d’accueil"
          className="ios-glass-chip inline-flex h-11 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium text-[#14181A] transition-colors duration-150 hover:bg-[#14181A]/[0.08] dark:text-[#F2F5F5] dark:hover:bg-[#F2F5F5]/[0.14] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B8ECE4] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#1E2225]"
        >
          <Smartphone className="h-4 w-4 shrink-0 text-[#1F6E65] dark:text-[#B8ECE4]" strokeWidth={1.75} aria-hidden="true" />
          <span className="hidden sm:inline">App</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-pwa-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          >
            <div className="w-full max-w-sm rounded-[28px] border border-[#14181A]/[0.08] bg-white p-6 shadow-2xl dark:border-[#F2F5F5]/[0.1] dark:bg-[#252A2E]">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <img
                    src="/apple-touch-icon.png?v=2"
                    alt="Icône GetFitNow"
                    className="h-11 w-11 rounded-[12px] border border-[#14181A]/[0.08] dark:border-[#F2F5F5]/[0.1]"
                  />
                  <div>
                    <h3
                      id="ios-pwa-title"
                      className="font-display text-base font-semibold text-[#14181A] dark:text-[#F2F5F5]"
                    >
                      Ajouter à l’écran d’accueil
                    </h3>
                    <p className="text-[12px] font-light text-[#546062] dark:text-[#F2F5F5]/68">
                      <span className="font-medium text-[#14181A] dark:text-[#F2F5F5]">GetFitNow</span> · events &amp; running
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Fermer"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#546062] hover:bg-[#14181A]/[0.06] hover:text-[#14181A] dark:text-[#7E8A8F] dark:hover:bg-[#2C3236] dark:hover:text-[#F2F5F5] cursor-pointer"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                </button>
              </div>

              <ol className="mt-4 space-y-3 text-[14px] text-[#546062] dark:text-[#9BA4A6]">
                <li className="flex items-start gap-2.5">
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#B8ECE4] text-[12px] font-bold text-[#14181A]">
                    1
                  </span>
                  <span>
                    Touchez le bouton{' '}
                    <strong className="inline-flex items-center gap-1 text-[#14181A] dark:text-[#F2F5F5]">
                      <Share className="h-3.5 w-3.5" aria-hidden="true" />
                      Partager
                    </strong>{' '}
                    dans la barre Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#B8ECE4] text-[12px] font-bold text-[#14181A]">
                    2
                  </span>
                  <span>
                    Faites défiler puis touchez{' '}
                    <strong className="text-[#14181A] dark:text-[#F2F5F5]">
                      Sur l’écran d’accueil
                    </strong>
                    .
                  </span>
                </li>
              </ol>

              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 min-h-[44px] w-full rounded-full bg-[#B8ECE4] py-2.5 text-[15px] font-semibold text-[#14181A] hover:bg-[#C5F1EA] cursor-pointer"
              >
                Compris
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
