import { FormEvent, MouseEvent, RefObject, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  Heart,
  MessageSquare,
  Share2,
  Star,
  Trash2,
} from 'lucide-react';
import {
  EventRatingSummary,
  EventReview,
  Registration,
  VALIDATION_LIMITS,
} from '../types';
import {
  formatFrenchDateShort,
  formatPublicAuthorName,
} from '../utils/dateAndValidation';

interface EventLikeButtonProps {
  count: number;
  liked: boolean;
  loading?: boolean;
  disabled?: boolean;
  compact?: boolean;
  eventTitle?: string;
  onClick: (e: MouseEvent<HTMLButtonElement>) => void;
}

export function EventLikeButton({
  count,
  liked,
  loading = false,
  disabled = false,
  compact = false,
  eventTitle,
  onClick,
}: EventLikeButtonProps) {
  const safeCount = Math.max(0, Math.round(count));
  const actionLabel = liked
    ? `Retirer mon j’aime${eventTitle ? ` pour ${eventTitle}` : ''} (${safeCount})`
    : `Aimer cette séance${eventTitle ? ` : ${eventTitle}` : ''} (${safeCount})`;

  return (
    <button
      type="button"
      disabled={disabled || loading}
      aria-pressed={liked}
      aria-label={actionLabel}
      title={liked ? 'Retirer mon j’aime' : 'Aimer cette séance'}
      onClick={(e) => {
        e.stopPropagation();
        onClick(e);
      }}
      className={`inline-flex items-center justify-center gap-1.5 rounded-[12px] border font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-60 ${
        compact
          ? 'min-h-[36px] px-2.5 py-1 text-[12px]'
          : 'min-h-[40px] px-3 py-1.5 text-[13px]'
      } ${
        liked
          ? 'border-[#FF3B30]/30 bg-[#FF3B30]/10 text-[#FF3B30] hover:bg-[#FF3B30]/15 dark:border-[#FF453A]/35 dark:bg-[#FF453A]/15 dark:text-[#FF453A] dark:hover:bg-[#FF453A]/25'
          : 'border-[var(--ios-separator)] bg-[#F2F2F7] text-[rgba(60,60,67,0.75)] hover:border-[#FF3B30]/30 hover:text-[#FF3B30] dark:bg-[#2C2C2E] dark:text-[rgba(235,235,245,0.75)] dark:hover:border-[#FF453A]/35 dark:hover:text-[#FF453A]'
      }`}
    >
      <Heart
        className={`h-3.5 w-3.5 shrink-0 transition-transform ${
          liked ? 'fill-current scale-105' : ''
        }`}
        aria-hidden="true"
      />
      {!compact && <span>{liked ? 'Aimé' : 'J’aime'}</span>}
      <span className="font-semibold tabular-nums">{safeCount}</span>
    </button>
  );
}

interface EventShareButtonProps {
  compact?: boolean;
  eventTitle?: string;
  onClick: (e: MouseEvent<HTMLButtonElement>) => void;
}

export function EventShareButton({
  compact = false,
  eventTitle,
  onClick,
}: EventShareButtonProps) {
  const label = eventTitle
    ? `Partager l’événement ${eventTitle} sur les réseaux sociaux`
    : 'Partager cet événement sur les réseaux sociaux';

  return (
    <button
      type="button"
      aria-label={label}
      title="Partager sur les réseaux sociaux"
      onClick={(e) => {
        e.stopPropagation();
        onClick(e);
      }}
      className={`inline-flex items-center justify-center gap-1.5 rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] font-medium text-[rgba(60,60,67,0.75)] transition-colors hover:border-[#007AFF]/35 hover:bg-[#007AFF]/10 hover:text-[#007AFF] dark:bg-[#2C2C2E] dark:text-[rgba(235,235,245,0.75)] dark:hover:border-[#0A84FF]/40 dark:hover:bg-[#0A84FF]/15 dark:hover:text-[#0A84FF] whitespace-nowrap shrink-0 cursor-pointer ${
        compact ? 'h-[36px] w-[36px]' : 'min-h-[40px] px-3 py-1.5 text-[13px]'
      }`}
    >
      <Share2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      {!compact && <span className="hidden sm:inline">Partager</span>}
    </button>
  );
}

interface EventRatingInlineProps {
  summary?: EventRatingSummary | null;
  className?: string;
}

export function EventRatingInline({
  summary,
  className = '',
}: EventRatingInlineProps) {
  if (!summary || summary.count <= 0) {
    return null;
  }

  return (
    <span
      className={`inline-flex items-center gap-1 text-[12px] text-[rgba(60,60,67,0.7)] dark:text-[rgba(235,235,245,0.7)] whitespace-nowrap shrink-0 ${className}`}
    >
      <Star
        className="h-3.5 w-3.5 shrink-0 fill-[#FF9500] text-[#FF9500] dark:fill-[#FF9F0A] dark:text-[#FF9F0A]"
        aria-hidden="true"
      />
      <span className="font-semibold text-black dark:text-white tabular-nums">
        {summary.averageRating.toFixed(1)}
      </span>
      <span className="text-[11px] text-[rgba(60,60,67,0.6)] dark:text-[rgba(235,235,245,0.6)] tabular-nums">
        ({summary.count} avis)
      </span>
    </span>
  );
}

export function StarRatingDisplay({
  rating,
  size = 'sm',
}: {
  rating: number;
  size?: 'sm' | 'md';
}) {
  const iconClass = size === 'md' ? 'h-4 w-4' : 'h-3.5 w-3.5';
  const clamped = Math.max(1, Math.min(5, Math.round(rating)));

  return (
    <div
      className="inline-flex items-center gap-0.5"
      aria-label={`Note : ${clamped} sur 5`}
    >
      {[1, 2, 3, 4, 5].map((value) => (
        <Star
          key={value}
          className={`${iconClass} ${
            value <= clamped
              ? 'fill-[#FF9500] text-[#FF9500] dark:fill-[#FF9F0A] dark:text-[#FF9F0A]'
              : 'text-black/15 dark:text-white/20'
          }`}
          aria-hidden="true"
        />
      ))}
    </div>
  );
}

interface EventReviewComposerProps {
  initialRating?: number;
  initialComment?: string;
  isEditing?: boolean;
  submitting?: boolean;
  errorMsg?: string | null;
  requireGuestIdentity?: boolean;
  initialFirstName?: string;
  initialLastName?: string;
  resetOnSuccess?: boolean;
  onSubmit: (
    rating: number,
    comment: string,
    guestIdentity?: { firstName: string; lastName: string }
  ) => Promise<void>;
  onCancel?: () => void;
}

export function EventReviewComposer({
  initialRating = 5,
  initialComment = '',
  isEditing = false,
  submitting = false,
  errorMsg,
  requireGuestIdentity = false,
  initialFirstName = '',
  initialLastName = '',
  resetOnSuccess = false,
  onSubmit,
  onCancel,
}: EventReviewComposerProps) {
  const [rating, setRating] = useState<number>(initialRating || 5);
  const [hoveredRating, setHoveredRating] = useState<number | null>(null);
  const [comment, setComment] = useState<string>(initialComment);
  const [firstName, setFirstName] = useState<string>(initialFirstName);
  const [lastName, setLastName] = useState<string>(initialLastName);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    setRating(initialRating || 5);
  }, [initialRating]);

  useEffect(() => {
    setComment(initialComment);
  }, [initialComment]);

  useEffect(() => {
    if (initialFirstName) {
      setFirstName((prev) => prev || initialFirstName);
    }
  }, [initialFirstName]);

  useEffect(() => {
    if (initialLastName) {
      setLastName((prev) => prev || initialLastName);
    }
  }, [initialLastName]);

  const activeStars = hoveredRating ?? rating;
  const displayedError = localError || errorMsg || null;
  const trimmedLength = comment.trim().length;
  const cleanFirst = firstName.trim();
  const cleanLast = lastName.trim();
  const publicPreview =
    cleanFirst && cleanLast
      ? formatPublicAuthorName(cleanFirst, cleanLast)
      : null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (requireGuestIdentity && (!cleanFirst || !cleanLast)) {
      setLocalError('Veuillez renseigner votre prénom et votre nom.');
      return;
    }
    if (
      rating < VALIDATION_LIMITS.REVIEW_RATING_MIN ||
      rating > VALIDATION_LIMITS.REVIEW_RATING_MAX
    ) {
      setLocalError('Veuillez sélectionner une note entre 1 et 5 étoiles.');
      return;
    }
    if (trimmedLength < VALIDATION_LIMITS.REVIEW_COMMENT_MIN) {
      setLocalError(
        `Votre commentaire doit contenir au moins ${VALIDATION_LIMITS.REVIEW_COMMENT_MIN} caractères.`
      );
      return;
    }
    await onSubmit(
      rating,
      comment.trim(),
      requireGuestIdentity
        ? { firstName: cleanFirst, lastName: cleanLast }
        : undefined
    );
    if (resetOnSuccess && !isEditing) {
      setComment('');
      setRating(5);
    }
  };

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="space-y-3 rounded-[16px] border border-[var(--ios-separator)] bg-[#F2F2F7] p-4 dark:bg-[#2C2C2E]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[13px] font-semibold text-black dark:text-white">
          {isEditing
            ? 'Modifier votre avis'
            : requireGuestIdentity
              ? 'Noter & laisser un avis (sans connexion)'
              : 'Votre avis sur cette séance'}
        </span>
        <div
          className="inline-flex items-center gap-1"
          role="radiogroup"
          aria-label="Attribuer une note sur 5"
        >
          {[1, 2, 3, 4, 5].map((starValue) => {
            const filled = starValue <= activeStars;
            return (
              <button
                key={starValue}
                type="button"
                role="radio"
                aria-checked={rating === starValue}
                aria-label={`${starValue} étoile${starValue > 1 ? 's' : ''} sur 5`}
                onMouseEnter={() => setHoveredRating(starValue)}
                onMouseLeave={() => setHoveredRating(null)}
                onClick={() => setRating(starValue)}
                className="flex h-9 w-9 items-center justify-center rounded-[10px] transition-transform hover:scale-105 cursor-pointer"
              >
                <Star
                  className={`h-5 w-5 ${
                    filled
                      ? 'fill-[#FF9500] text-[#FF9500] dark:fill-[#FF9F0A] dark:text-[#FF9F0A]'
                      : 'text-black/15 dark:text-white/20'
                  }`}
                  aria-hidden="true"
                />
              </button>
            );
          })}
          <span className="ml-1 text-[13px] font-semibold text-black dark:text-white tabular-nums">
            {rating}/5
          </span>
        </div>
      </div>

      {requireGuestIdentity && (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="guest-review-first-name"
              className="mb-1 block text-[12px] font-medium text-[rgba(60,60,67,0.7)] dark:text-[rgba(235,235,245,0.7)]"
            >
              Prénom *
            </label>
            <input
              id="guest-review-first-name"
              type="text"
              required
              maxLength={VALIDATION_LIMITS.FIRST_NAME_MAX}
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder="Votre prénom"
              className="min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-white px-3.5 text-[15px] text-black placeholder:text-[rgba(60,60,67,0.4)] focus:border-[#007AFF] focus:outline-none dark:bg-[#1C1C1E] dark:text-white dark:placeholder:text-[rgba(235,235,245,0.4)] dark:focus:border-[#0A84FF]"
            />
          </div>
          <div>
            <label
              htmlFor="guest-review-last-name"
              className="mb-1 block text-[12px] font-medium text-[rgba(60,60,67,0.7)] dark:text-[rgba(235,235,245,0.7)]"
            >
              Nom *
            </label>
            <input
              id="guest-review-last-name"
              type="text"
              required
              maxLength={VALIDATION_LIMITS.LAST_NAME_MAX}
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              placeholder="Votre nom"
              className="min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-white px-3.5 text-[15px] text-black placeholder:text-[rgba(60,60,67,0.4)] focus:border-[#007AFF] focus:outline-none dark:bg-[#1C1C1E] dark:text-white dark:placeholder:text-[rgba(235,235,245,0.4)] dark:focus:border-[#0A84FF]"
            />
          </div>
        </div>
      )}

      <div>
        <textarea
          rows={3}
          maxLength={VALIDATION_LIMITS.REVIEW_COMMENT_MAX}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Partagez votre ressenti sur l’intensité, le coaching, les sensations..."
          aria-label="Commentaire sur la séance"
          className="w-full rounded-[12px] border border-[var(--ios-separator)] bg-white px-3.5 py-2.5 text-[15px] text-black placeholder:text-[rgba(60,60,67,0.4)] focus:border-[#007AFF] focus:outline-none dark:bg-[#1C1C1E] dark:text-white dark:placeholder:text-[rgba(235,235,245,0.4)] dark:focus:border-[#0A84FF]"
        />
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[rgba(60,60,67,0.6)] dark:text-[rgba(235,235,245,0.6)]">
          <span>
            {publicPreview
              ? `Affiché publiquement : ${publicPreview}`
              : 'Visible publiquement (prénom et initiale uniquement).'}
          </span>
          <span className="tabular-nums">
            {comment.length}/{VALIDATION_LIMITS.REVIEW_COMMENT_MAX}
          </span>
        </div>
      </div>

      {displayedError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-[12px] border border-[#FF3B30]/30 bg-[#FF3B30]/10 p-2.5 text-[13px] text-[#D70015] dark:border-[#FF453A]/35 dark:bg-[#FF453A]/15 dark:text-[#FF6961]"
        >
          <AlertTriangle
            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FF3B30] dark:text-[#FF453A]"
            aria-hidden="true"
          />
          <span>{displayedError}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2">
        {onCancel && (
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className="min-h-[40px] rounded-[12px] border border-[var(--ios-separator)] bg-white px-4 py-1.5 text-[13px] font-medium text-black hover:opacity-85 dark:bg-[#1C1C1E] dark:text-white cursor-pointer"
          >
            Annuler
          </button>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="min-h-[40px] rounded-[12px] bg-[#007AFF] px-4 py-1.5 text-[13px] font-semibold text-white hover:bg-[#0066D6] dark:bg-[#0A84FF] dark:hover:bg-[#0070E0] disabled:opacity-60 cursor-pointer"
        >
          {submitting
            ? 'Publication...'
            : isEditing
              ? 'Mettre à jour mon avis'
              : 'Publier mon avis'}
        </button>
      </div>
    </form>
  );
}

interface EventReviewsSectionProps {
  sectionRef?: RefObject<HTMLDivElement | null>;
  reviews: EventReview[];
  summary?: EventRatingSummary | null;
  currentUserUid?: string | null;
  isCoach?: boolean;
  eligibleRegistration?: Registration | null;
  allowGuestReview?: boolean;
  initialGuestFirstName?: string;
  initialGuestLastName?: string;
  myReview?: EventReview | null;
  onSubmitReview?: (
    registration: Registration,
    rating: number,
    comment: string
  ) => Promise<void>;
  onSubmitGuestReview?: (
    rating: number,
    comment: string,
    firstName: string,
    lastName: string
  ) => Promise<void>;
  onDeleteReview?: (reviewId: string) => Promise<void>;
  emptyMessage?: string;
}

function formatReviewDateLabel(review: EventReview): {
  label: string;
  edited: boolean;
} {
  const createdMs = review.createdAt?.toMillis?.() ?? 0;
  const updatedMs = review.updatedAt?.toMillis?.() ?? createdMs;
  const edited = createdMs > 0 && updatedMs - createdMs > 5000;
  const dateObj =
    (review.updatedAt ?? review.createdAt)?.toDate?.() ?? new Date();
  return {
    label: formatFrenchDateShort(dateObj),
    edited,
  };
}

export function EventReviewsSection({
  sectionRef,
  reviews,
  summary,
  currentUserUid,
  isCoach = false,
  eligibleRegistration,
  allowGuestReview = false,
  initialGuestFirstName = '',
  initialGuestLastName = '',
  myReview,
  onSubmitReview,
  onSubmitGuestReview,
  onDeleteReview,
  emptyMessage = 'Aucun avis publié sur cette séance pour le moment.',
}: EventReviewsSectionProps) {
  const [composerOpen, setComposerOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [guestSuccessMsg, setGuestSuccessMsg] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const usesGuestIdentity = Boolean(
    allowGuestReview && onSubmitGuestReview && !eligibleRegistration
  );
  const canCompose = Boolean(
    (eligibleRegistration && onSubmitReview) || usesGuestIdentity
  );
  const showComposer = canCompose && (composerOpen || !myReview);

  const formatReviewError = (err: unknown, fallback: string): string => {
    if (err instanceof Error) {
      const trimmed = err.message.trim();
      if (trimmed.startsWith('{')) {
        try {
          const parsed = JSON.parse(trimmed) as { error?: string };
          if (parsed.error?.toLowerCase().includes('permission')) {
            return usesGuestIdentity
              ? 'Impossible de publier cet avis pour le moment (vérifiez que les règles Firestore sont à jour).'
              : 'Action non autorisée pour le moment. Vérifiez que la séance est terminée et validée.';
          }
          if (parsed.error) return parsed.error;
        } catch {
          return err.message;
        }
      }
      return err.message;
    }
    return fallback;
  };

  const handleComposerSubmit = async (
    rating: number,
    comment: string,
    guestIdentity?: { firstName: string; lastName: string }
  ) => {
    setSubmitError(null);
    setGuestSuccessMsg(null);
    setSubmitting(true);
    try {
      if (eligibleRegistration && onSubmitReview) {
        await onSubmitReview(eligibleRegistration, rating, comment);
      } else if (usesGuestIdentity && onSubmitGuestReview) {
        if (!guestIdentity) {
          throw new Error('Veuillez renseigner votre prénom et votre nom.');
        }
        await onSubmitGuestReview(
          rating,
          comment,
          guestIdentity.firstName,
          guestIdentity.lastName
        );
        setGuestSuccessMsg('Merci ! Votre note et votre avis ont bien été publiés.');
      } else {
        return;
      }
      setComposerOpen(false);
    } catch (err) {
      setSubmitError(
        formatReviewError(err, 'Impossible d’enregistrer votre avis pour le moment.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (reviewId: string) => {
    if (!onDeleteReview) return;
    setDeleteError(null);
    setDeletingId(reviewId);
    try {
      await onDeleteReview(reviewId);
      setConfirmDeleteId(null);
      setComposerOpen(false);
    } catch (err) {
      setDeleteError(
        formatReviewError(err, 'Impossible de supprimer cet avis pour le moment.')
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div
      ref={sectionRef}
      className="space-y-3 border-t border-[var(--ios-separator)] pt-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageSquare
            className="h-4 w-4 text-[rgba(60,60,67,0.6)] dark:text-[rgba(235,235,245,0.6)]"
            aria-hidden="true"
          />
          <h3 className="text-[13px] font-semibold text-black dark:text-white">
            Avis &amp; commentaires des participants
          </h3>
        </div>
        {summary && summary.count > 0 && <EventRatingInline summary={summary} />}
      </div>

      {guestSuccessMsg && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-[12px] border border-[#34C759]/30 bg-[#34C759]/10 p-2.5 text-[13px] text-[#248A3D] dark:border-[#30D158]/35 dark:bg-[#30D158]/15 dark:text-[#30D158]"
        >
          <CheckCircle2
            className="mt-0.5 h-3.5 w-3.5 shrink-0"
            aria-hidden="true"
          />
          <span>{guestSuccessMsg}</span>
        </div>
      )}

      {showComposer && (
        <EventReviewComposer
          initialRating={myReview?.rating ?? 5}
          initialComment={myReview?.comment ?? ''}
          isEditing={Boolean(myReview)}
          submitting={submitting}
          errorMsg={submitError}
          requireGuestIdentity={usesGuestIdentity}
          initialFirstName={initialGuestFirstName}
          initialLastName={initialGuestLastName}
          resetOnSuccess={usesGuestIdentity}
          onSubmit={handleComposerSubmit}
          onCancel={myReview ? () => setComposerOpen(false) : undefined}
        />
      )}

      {deleteError && (
        <div
          role="alert"
          className="rounded-[12px] border border-[#FF3B30]/30 bg-[#FF3B30]/10 p-2.5 text-[13px] text-[#D70015] dark:border-[#FF453A]/35 dark:bg-[#FF453A]/15 dark:text-[#FF6961]"
        >
          {deleteError}
        </div>
      )}

      {reviews.length === 0 ? (
        <p className="text-[13px] text-[rgba(60,60,67,0.6)] dark:text-[rgba(235,235,245,0.6)]">
          {emptyMessage}
        </p>
      ) : (
        <div className="divide-y divide-[var(--ios-separator)] rounded-[16px] border border-[var(--ios-separator)] bg-white dark:bg-[#1C1C1E]">
          {reviews.map((review) => {
            const isAuthor =
              Boolean(currentUserUid) && review.authorUid === currentUserUid;
            const canDelete = Boolean(onDeleteReview) && (isAuthor || isCoach);
            const dateMeta = formatReviewDateLabel(review);
            const isConfirmingDelete = confirmDeleteId === review.id;
            const isDeleting = deletingId === review.id;

            return (
              <div key={review.id} className="space-y-1.5 p-3.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-[13px]">
                      <span className="font-semibold text-black dark:text-white">
                        {review.authorName}
                      </span>
                      {isAuthor && (
                        <span className="text-[12px] font-medium text-[#007AFF] dark:text-[#0A84FF]">
                          · Vous
                        </span>
                      )}
                      <span className="text-[rgba(60,60,67,0.3)] dark:text-[rgba(235,235,245,0.3)]">
                        ·
                      </span>
                      <span className="text-[12px] text-[rgba(60,60,67,0.6)] dark:text-[rgba(235,235,245,0.6)] tabular-nums capitalize">
                        {dateMeta.label}
                        {dateMeta.edited ? ' (modifié)' : ''}
                      </span>
                    </div>
                    <div className="mt-1">
                      <StarRatingDisplay rating={review.rating} />
                    </div>
                  </div>

                  {(isAuthor || canDelete) && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      {isAuthor && canCompose && !composerOpen && (
                        <button
                          type="button"
                          onClick={() => {
                            setSubmitError(null);
                            setComposerOpen(true);
                          }}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-[10px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-2.5 py-1 text-[12px] font-medium text-black hover:opacity-85 dark:bg-[#2C2C2E] dark:text-white cursor-pointer"
                        >
                          <Edit3 className="h-3 w-3" aria-hidden="true" />
                          Modifier
                        </button>
                      )}
                      {canDelete && !isConfirmingDelete && (
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteError(null);
                            setConfirmDeleteId(review.id);
                          }}
                          aria-label={`Supprimer l’avis de ${review.authorName}`}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-[10px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-2.5 py-1 text-[12px] font-medium text-[rgba(60,60,67,0.75)] hover:border-[#FF3B30]/40 hover:bg-[#FF3B30]/10 hover:text-[#D70015] dark:bg-[#2C2C2E] dark:text-[rgba(235,235,245,0.75)] dark:hover:text-[#FF6961] cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                          Supprimer
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <p className="text-[14px] leading-relaxed text-[rgba(60,60,67,0.8)] dark:text-[rgba(235,235,245,0.8)] whitespace-pre-line break-words">
                  {review.comment}
                </p>

                {isConfirmingDelete && canDelete && (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#FF3B30]/30 bg-[#FF3B30]/10 px-3 py-2 text-[12px] dark:border-[#FF453A]/35 dark:bg-[#FF453A]/15">
                    <span className="text-[#D70015] dark:text-[#FF6961]">
                      Confirmer la suppression de cet avis ?
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => void handleDelete(review.id)}
                        className="min-h-[32px] rounded-[8px] bg-[#FF3B30] px-2.5 py-1 text-[12px] font-semibold text-white hover:bg-[#D70015] dark:bg-[#FF453A] disabled:opacity-60 cursor-pointer"
                      >
                        {isDeleting ? 'Suppression...' : 'Confirmer'}
                      </button>
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[32px] rounded-[8px] border border-[var(--ios-separator)] bg-white px-2.5 py-1 text-[12px] text-black dark:bg-[#2C2C2E] dark:text-white cursor-pointer"
                      >
                        Non
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
