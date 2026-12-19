import { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  Copy,
  ExternalLink,
  Mail,
  MapPin,
  Maximize2,
  Share2,
  X,
} from 'lucide-react';
import { DisciplineItem, SportEvent } from '../types';
import { getDisciplineStyle } from '../utils/disciplineColors';
import { DisciplineIcon } from './DisciplineIcon';
import {
  formatEventPrice,
  formatFrenchDateShort,
  formatTimeRange,
  getSafeEventCoverImageSrc,
  isPermanentGeneralEvent,
  normalizeCoverImagePosition,
} from '../utils/dateAndValidation';
import {
  buildEventShareContent,
  buildSocialShareTargets,
  copyTextToClipboard,
  SocialShareTarget,
} from '../utils/shareHelpers';
import { EventImageLightbox } from './EventImageLightbox';

interface EventShareModalProps {
  event: SportEvent;
  disciplines?: DisciplineItem[];
  onClose: () => void;
}

function SocialNetworkIcon({ id }: { id: SocialShareTarget['id'] }) {
  switch (id) {
    case 'facebook':
      return (
        <svg
          className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0"
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M13.5 22v-8h2.7l.4-3h-3.1V9.1c0-.9.3-1.5 1.6-1.5h1.6V4.9c-.3 0-1.3-.1-2.4-.1-2.4 0-4 1.4-4 4.1V11H7.7v3h2.6v8h3.2z" />
        </svg>
      );
    case 'instagram':
      return (
        <svg
          className="h-4 w-4 text-pink-600 dark:text-pink-400 shrink-0"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
          <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
          <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
        </svg>
      );
    case 'whatsapp':
      return (
        <svg
          className="h-4 w-4 text-[#34C759] dark:text-[#30D158] shrink-0"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
        </svg>
      );
    case 'email':
      return (
        <Mail
          className="h-4 w-4 text-[var(--ios-label-secondary)] shrink-0"
          aria-hidden="true"
        />
      );
  }
}

export function EventShareModal({
  event,
  disciplines = [],
  onClose,
}: EventShareModalProps) {
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedText, setCopiedText] = useState(false);
  const [instagramCopied, setInstagramCopied] = useState(false);
  const [nativeError, setNativeError] = useState<string | null>(null);
  const [imageLightboxOpen, setImageLightboxOpen] = useState(false);

  const shareContent = useMemo(() => buildEventShareContent(event), [event]);
  const targets = useMemo(() => buildSocialShareTargets(event), [event]);
  const discStyle = getDisciplineStyle(event.discipline, disciplines);
  const isPermanent = isPermanentGeneralEvent(event);
  const startDate = event.startAt.toDate();

  const canUseNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleCopyLink = async () => {
    const ok = await copyTextToClipboard(shareContent.url);
    if (ok) {
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  const handleCopyFullMessage = async () => {
    const ok = await copyTextToClipboard(
      `${shareContent.fullMessage}\n${shareContent.url}`
    );
    if (ok) {
      setCopiedText(true);
      window.setTimeout(() => setCopiedText(false), 2500);
    }
  };

  const handleInstagramShare = async () => {
    const ok = await copyTextToClipboard(
      `${shareContent.fullMessage}\n${shareContent.url}`
    );
    if (ok) {
      setInstagramCopied(true);
      window.setTimeout(() => setInstagramCopied(false), 4500);
    }
  };

  const handleNativeShare = async () => {
    if (!canUseNativeShare) return;
    setNativeError(null);
    try {
      await navigator.share({
        title: shareContent.title,
        text: shareContent.summary,
        url: shareContent.url,
      });
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return;
      }
      setNativeError(
        'Le partage système n’est pas disponible dans cette fenêtre. Utilisez un réseau ci-dessous ou copiez le lien.'
      );
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-share-modal-title"
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 p-0 backdrop-blur-md dark:bg-black/70 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[92dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-[24px] border border-[var(--ios-separator)] bg-white shadow-2xl dark:bg-[#1C1C1E] sm:rounded-[24px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mt-2.5 h-1 w-9 rounded-full bg-black/15 dark:bg-white/20 sm:hidden" />

        <div className="flex items-start justify-between gap-3 border-b border-[var(--ios-separator)] p-4 sm:p-5">
          <div className="flex items-start gap-3 min-w-0">
            <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#007AFF]/10 text-[#007AFF] dark:bg-[#0A84FF]/15 dark:text-[#0A84FF]">
              <Share2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="event-share-modal-title"
                className="ios-headline text-black dark:text-white"
              >
                Partager cette séance
              </h2>
              <p className="mt-0.5 text-[13px] text-[var(--ios-label-secondary)]">
                Invitez vos amis ou votre communauté sur les réseaux sociaux.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fenêtre de partage"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-[#F2F2F7] text-[var(--ios-label-secondary)] transition-colors hover:bg-black/10 hover:text-black dark:bg-[#2C2C2E] dark:hover:bg-[#3A3A3C] dark:hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-5">
          {/* Event Preview Card */}
          <div className="overflow-hidden rounded-[16px] border border-[var(--ios-separator)] bg-[#F2F2F7] dark:bg-[#2C2C2E]">
            {(() => {
              const coverSrc = getSafeEventCoverImageSrc(event.coverImageUrl);
              if (!coverSrc) return null;
              return (
                <button
                  type="button"
                  onClick={() => setImageLightboxOpen(true)}
                  aria-label={`Agrandir le visuel de ${event.title}`}
                  className="group relative block aspect-[16/7] w-full overflow-hidden border-b border-[var(--ios-separator)] bg-black cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#007AFF]"
                >
                  <img
                    src={coverSrc}
                    alt={event.title}
                    className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                    style={{
                      objectPosition: normalizeCoverImagePosition(
                        event.coverImagePosition
                      ),
                    }}
                  />
                  <span className="pointer-events-none absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-[8px] bg-black/65 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-md transition-colors group-hover:bg-black/85">
                    <Maximize2 className="h-3 w-3" aria-hidden="true" />
                    Agrandir
                  </span>
                </button>
              );
            })()}
            <div className="p-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-[8px] border px-2 py-0.5 text-[11px] font-semibold ${discStyle.softBg} ${discStyle.border} ${discStyle.text}`}
                >
                  <DisciplineIcon
                    disciplineName={event.discipline}
                    catalog={disciplines}
                    className="h-3 w-3 shrink-0"
                  />
                  {event.discipline}
                </span>
                <span className="text-[12px] font-semibold text-[var(--ios-label-secondary)] tabular-nums">
                  {formatEventPrice(event)}
                </span>
              </div>
              <h3 className="mt-1.5 text-[15px] font-semibold text-black dark:text-white">
                {event.title}
              </h3>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[var(--ios-label-secondary)]">
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {isPermanent ? (
                    'Accès permanent · Sans date'
                  ) : (
                    <span className="capitalize">
                      {formatFrenchDateShort(startDate)} ·{' '}
                      {formatTimeRange(startDate, event.durationMinutes)}
                    </span>
                  )}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {isPermanent ? 'Accessible partout' : event.city}
                </span>
              </div>
            </div>
          </div>

          {canUseNativeShare && (
            <button
              type="button"
              onClick={() => void handleNativeShare()}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[12px] bg-[#007AFF] px-4 py-2 text-[15px] font-semibold text-white transition-opacity hover:opacity-90 dark:bg-[#0A84FF] cursor-pointer"
            >
              <Share2 className="h-4 w-4" aria-hidden="true" />
              Partager via mon appareil…
            </button>
          )}

          {nativeError && (
            <p className="text-[13px] text-[#C93400] dark:text-[#FF9F0A]">
              {nativeError}
            </p>
          )}

          {/* Social Network Links (rendered as anchors, never window.open) */}
          <div>
            <p className="mb-2 text-[13px] font-semibold text-[var(--ios-label-secondary)]">
              Réseaux sociaux & messageries
            </p>
            <div className="grid grid-cols-2 gap-2">
              {targets.map((target) => (
                <a
                  key={target.id}
                  href={target.href}
                  target={target.external ? '_blank' : undefined}
                  rel={target.external ? 'noopener noreferrer' : undefined}
                  onClick={
                    target.id === 'instagram'
                      ? () => void handleInstagramShare()
                      : undefined
                  }
                  className="inline-flex min-h-[44px] items-center justify-between gap-2 rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 py-2 text-[13px] font-semibold text-black transition-colors hover:bg-black/5 dark:bg-[#2C2C2E] dark:text-white dark:hover:bg-[#3A3A3C]"
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <SocialNetworkIcon id={target.id} />
                    <span className="truncate">{target.label}</span>
                  </span>
                  {target.external && (
                    <ExternalLink
                      className="h-3.5 w-3.5 shrink-0 text-[var(--ios-label-secondary)]"
                      aria-hidden="true"
                    />
                  )}
                </a>
              ))}
            </div>
            {instagramCopied && (
              <p className="mt-2 rounded-[12px] border border-pink-200 bg-pink-50 px-3 py-2 text-[12px] font-medium text-pink-900 dark:border-pink-800/60 dark:bg-pink-950/40 dark:text-pink-200">
                Message et lien copiés ! Collez-les directement dans votre story, publication ou message Instagram.
              </p>
            )}
          </div>

          {/* Direct Link + Invitation Text Copy */}
          <div className="space-y-2.5 border-t border-[var(--ios-separator)] pt-3.5">
            <div>
              <label
                htmlFor="event-share-link-input"
                className="block text-[13px] font-medium text-[var(--ios-label-secondary)]"
              >
                Lien direct de l’événement
              </label>
              <div className="mt-1.5 flex items-center gap-2">
                <input
                  id="event-share-link-input"
                  type="text"
                  readOnly
                  value={shareContent.url}
                  onFocus={(e) => e.currentTarget.select()}
                  className="min-h-[44px] flex-1 rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 text-[13px] text-black focus:border-[#007AFF] focus:outline-none dark:bg-[#2C2C2E] dark:text-white dark:focus:border-[#0A84FF]"
                />
                <button
                  type="button"
                  onClick={() => void handleCopyLink()}
                  className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-[12px] border px-3.5 py-2 text-[13px] font-semibold transition-colors cursor-pointer ${
                    copiedLink
                      ? 'border-[#34C759]/30 bg-[#34C759]/10 text-[#248A3D] dark:border-[#30D158]/40 dark:bg-[#30D158]/15 dark:text-[#30D158]'
                      : 'border-[var(--ios-separator)] bg-[#F2F2F7] text-[#007AFF] hover:bg-black/5 dark:bg-[#2C2C2E] dark:text-[#0A84FF] dark:hover:bg-[#3A3A3C]'
                  }`}
                >
                  {copiedLink ? (
                    <>
                      <Check className="h-4 w-4" aria-hidden="true" />
                      Copié
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" aria-hidden="true" />
                      Copier
                    </>
                  )}
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleCopyFullMessage()}
              className={`inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-[12px] border px-3.5 py-2 text-[13px] font-medium transition-colors cursor-pointer ${
                copiedText
                  ? 'border-[#34C759]/30 bg-[#34C759]/10 text-[#248A3D] dark:border-[#30D158]/40 dark:bg-[#30D158]/15 dark:text-[#30D158]'
                  : 'border-[var(--ios-separator)] bg-[#F2F2F7] text-black hover:bg-black/5 dark:bg-[#2C2C2E] dark:text-white dark:hover:bg-[#3A3A3C]'
              }`}
            >
              {copiedText ? (
                <>
                  <Check className="h-4 w-4" aria-hidden="true" />
                  Message d’invitation copié (prêt pour Instagram, SMS…)
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  Copier le message d’invitation complet
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {imageLightboxOpen && getSafeEventCoverImageSrc(event.coverImageUrl) && (
        <EventImageLightbox
          src={getSafeEventCoverImageSrc(event.coverImageUrl)!}
          title={event.title}
          onClose={() => setImageLightboxOpen(false)}
        />
      )}
    </div>
  );
}
