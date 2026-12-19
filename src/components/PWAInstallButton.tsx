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
        aria-label="Installer l’application GetFitNow Event"
        title="Installer l’application"
        className="inline-flex h-11 items-center gap-1.5 rounded-[12px] bg-[#007AFF] px-3.5 text-[13px] font-semibold text-white transition-colors duration-150 hover:bg-[#0066D6] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF] dark:bg-[#0A84FF] dark:hover:bg-[#0070E0]"
      >
        <Download className="h-5 w-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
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
          className="inline-flex h-11 items-center gap-1.5 rounded-[12px] px-3 text-[13px] font-medium text-[#007AFF] transition-colors duration-150 hover:bg-black/5 dark:text-[#0A84FF] dark:hover:bg-white/10 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF]"
        >
          <Smartphone className="h-5 w-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span className="hidden sm:inline">App</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-pwa-title"
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 backdrop-blur-md dark:bg-black/70 sm:items-center sm:p-4"
          >
            <div className="w-full rounded-t-[24px] border border-[var(--ios-separator)] bg-white p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-2xl dark:bg-[#1C1C1E] sm:max-w-sm sm:rounded-[24px] sm:pb-6">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <img
                    src="/apple-touch-icon.png"
                    alt="Icône GetFitNow Event"
                    className="h-11 w-11 rounded-[12px] border border-[var(--ios-separator)]"
                  />
                  <div>
                    <h3
                      id="ios-pwa-title"
                      className="ios-headline text-black dark:text-white"
                    >
                      Ajouter à l’écran d’accueil
                    </h3>
                    <p className="ios-footnote text-[var(--ios-label-secondary)]">
                      GetFitNow Event sur iPhone / iPad
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Fermer"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-[12px] bg-[#F2F2F7] text-[var(--ios-label-secondary)] hover:text-black dark:bg-[#2C2C2E] dark:hover:text-white cursor-pointer"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>

              <ol className="mt-4 space-y-3 text-[15px] leading-[20px] text-[var(--ios-label-secondary)]">
                <li className="flex items-start gap-2.5">
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#007AFF]/12 text-[13px] font-semibold text-[#007AFF] dark:bg-[#0A84FF]/20 dark:text-[#0A84FF]">
                    1
                  </span>
                  <span>
                    Touchez le bouton{' '}
                    <strong className="inline-flex items-center gap-1 font-semibold text-black dark:text-white">
                      <Share className="h-4 w-4 text-[#007AFF] dark:text-[#0A84FF]" aria-hidden="true" />
                      Partager
                    </strong>{' '}
                    dans la barre Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#007AFF]/12 text-[13px] font-semibold text-[#007AFF] dark:bg-[#0A84FF]/20 dark:text-[#0A84FF]">
                    2
                  </span>
                  <span>
                    Faites défiler puis touchez{' '}
                    <strong className="font-semibold text-black dark:text-white">
                      Sur l’écran d’accueil
                    </strong>
                    .
                  </span>
                </li>
              </ol>

              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-6 min-h-[44px] w-full rounded-[12px] bg-[#007AFF] py-2.5 text-[17px] font-semibold text-white hover:bg-[#0066D6] dark:bg-[#0A84FF] dark:hover:bg-[#0070E0] cursor-pointer"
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
