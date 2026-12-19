import { FormEvent, useEffect, useState } from 'react';
import { Heart, MessageSquare, Pencil, Star, Trash2 } from 'lucide-react';
import { EventReview, VALIDATION_LIMITS } from '../types';

export function computeAverageRating(reviews: EventReview[]): number | null {
  if (reviews.length === 0) return null;
  const total = reviews.reduce((sum, r) => sum + (Number(r.rating) || 0), 0);
  return Math.round((total / reviews.length) * 10) / 10;
}

interface EventLikeButtonProps {
  likesCount: number;
  isLiked: boolean;
  busy?: boolean;
  compact?: boolean;
  onToggle: () => void;
}

export function EventLikeButton({
  likesCount,
  isLiked,
  busy = false,
  compact = false,
  onToggle,
}: EventLikeButtonProps) {
  return (
    <button
      type="button"
      disabled={busy}
      aria-pressed={isLiked}
      aria-label={
        isLiked
          ? `Retirer mon J'aime (${likesCount})`
          : `Aimer cet événement (${likesCount})`
      }
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      className={`inline-flex items-center gap-1.5 rounded-[12px] border transition-colors cursor-pointer disabled:opacity-60 ${
        compact
          ? 'min-h-[34px] px-2.5 py-1 text-[12px] font-medium'
          : 'min-h-[40px] px-3 py-1.5 text-[13px] font-semibold'
      } ${
        isLiked
          ? 'border-[#FF3B30]/30 bg-[#FF3B30]/10 text-[#FF3B30] hover:bg-[#FF3B30]/15 dark:border-[#FF453A]/35 dark:bg-[#FF453A]/15 dark:text-[#FF453A] dark:hover:bg-[#FF453A]/25'
          : 'border-[var(--ios-separator)] bg-[#F2F2F7] text-[rgba(60,60,67,0.75)] hover:border-[#FF3B30]/30 hover:text-[#FF3B30] dark:bg-[#2C2C2E] dark:text-[rgba(235,235,245,0.75)] dark:hover:border-[#FF453A]/35 dark:hover:text-[#FF453A]'
      }`}
    >
      <Heart
        className={`h-3.5 w-3.5 shrink-0 ${
          isLiked ? 'fill-[#FF3B30] text-[#FF3B30] dark:fill-[#FF453A] dark:text-[#FF453A]' : ''
        }`}
        aria-hidden="true"
      />
      {!compact && <span>{isLiked ? 'Aimé' : 'J’aime'}</span>}
      <span className="tabular-nums">{likesCount}</span>
    </button>
  );
}

export function EventRatingSummaryBadge({
  reviews,
  compact = false,
}: {
  reviews: EventReview[];
  compact?: boolean;
}) {
  const avg = computeAverageRating(reviews);
  if (avg === null) return null;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-[8px] border border-[#FF9500]/30 bg-[#FF9500]/12 font-medium text-[#C93400] dark:border-[#FF9F0A]/35 dark:bg-[#FF9F0A]/15 dark:text-[#FF9F0A] ${
        compact ? 'px-1.5 py-0.5 text-[11px]' : 'px-2 py-0.5 text-[12px]'
      }`}
      title={`Note moyenne ${avg.toFixed(1)}/5 sur ${reviews.length} avis`}
    >
      <Star
        className="h-3 w-3 fill-[#FF9500] text-[#FF9500] dark:fill-[#FF9F0A] dark:text-[#FF9F0A] shrink-0"
        aria-hidden="true"
      />
      <span className="font-semibold tabular-nums">
        {avg.toFixed(1)}
      </span>
      <span className="opacity-80 tabular-nums">
        ({reviews.length})
      </span>
    </span>
  );
}

interface EventReviewFormProps {
  existingReview?: EventReview | null;
  submitting: boolean;
  deleting?: boolean;
  onSubmit: (rating: number, comment: string) => Promise<void>;
  onDelete?: () => Promise<void>;
  onCancel?: () => void;
}

export function EventReviewForm({
  existingReview,
  submitting,
  deleting = false,
  onSubmit,
  onDelete,
  onCancel,
}: EventReviewFormProps) {
  const [rating, setRating] = useState<number>(existingReview?.rating ?? 5);
  const [comment, setComment] = useState<string>(existingReview?.comment ?? '');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setRating(existingReview?.rating ?? 5);
    setComment(existingReview?.comment ?? '');
    setErrorMsg(null);
    setConfirmDelete(false);
  }, [existingReview?.id, existingReview?.rating, existingReview?.comment]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const trimmed = comment.trim();
    if (rating < 1 || rating > 5) {
      setErrorMsg('Veuillez choisir une note de 1 à 5 étoiles.');
      return;
    }
    if (trimmed.length < VALIDATION_LIMITS.REVIEW_COMMENT_MIN) {
      setErrorMsg(
        `Votre commentaire doit contenir au moins ${VALIDATION_LIMITS.REVIEW_COMMENT_MIN} caractères.`
      );
      return;
    }
    try {
      await onSubmit(rating, trimmed);
    } catch (err) {
      let msg = 'Impossible d’enregistrer votre avis pour le moment.';
      if (err instanceof Error) {
        if (err.message.trim().startsWith('{')) {
          try {
            const parsed = JSON.parse(err.message) as { error?: string };
            if (parsed.error?.toLowerCase().includes('permission')) {
              msg =
                'Autorisation refusée. Vérifiez que la séance est bien terminée et que vous y êtes inscrit.';
            } else if (parsed.error) {
              msg = parsed.error;
            }
          } catch {
            msg = err.message;
          }
        } else {
          msg = err.message;
        }
      }
      setErrorMsg(msg);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-3 rounded-[16px] border border-[var(--ios-separator)] bg-[#F2F2F7] p-4 dark:bg-[#2C2C2E]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[13px] font-semibold text-black dark:text-white">
          {existingReview ? 'Modifier mon avis' : 'Donner mon avis sur la séance'}
        </span>
        <div className="flex items-center gap-1" role="group" aria-label="Note de la séance">
          {[1, 2, 3, 4, 5].map((star) => {
            const active = star <= rating;
            return (
              <button
                key={star}
                type="button"
                onClick={() => setRating(star)}
                aria-label={`${star} étoile${star > 1 ? 's' : ''}`}
                aria-pressed={rating === star}
                className="flex h-9 w-9 items-center justify-center rounded-[10px] hover:bg-[#FF9500]/15 cursor-pointer"
              >
                <Star
                  className={`h-4 w-4 ${
                    active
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

      <div>
        <textarea
          rows={3}
          required
          minLength={VALIDATION_LIMITS.REVIEW_COMMENT_MIN}
          maxLength={VALIDATION_LIMITS.REVIEW_COMMENT_MAX}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Partagez votre ressenti sur l’ambiance, l’intensité, l’organisation ou le coach..."
          aria-label="Votre commentaire sur l’événement"
          className="w-full rounded-[12px] border border-[var(--ios-separator)] bg-white px-3.5 py-2.5 text-[14px] text-black placeholder:text-[rgba(60,60,67,0.4)] focus:border-[#007AFF] focus:outline-none dark:bg-[#1C1C1E] dark:text-white dark:placeholder:text-[rgba(235,235,245,0.4)] dark:focus:border-[#0A84FF]"
        />
        <div className="mt-1 flex items-center justify-between text-[12px] text-[rgba(60,60,67,0.6)] dark:text-[rgba(235,235,245,0.6)]">
          <span>Minimum {VALIDATION_LIMITS.REVIEW_COMMENT_MIN} caractères</span>
          <span className="tabular-nums">
            {comment.length}/{VALIDATION_LIMITS.REVIEW_COMMENT_MAX}
          </span>
        </div>
      </div>

      {errorMsg && (
        <p role="alert" className="text-[13px] font-medium text-[#D70015] dark:text-[#FF6961]">
          {errorMsg}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {existingReview && onDelete && !confirmDelete && (
            <button
              type="button"
              disabled={submitting || deleting}
              onClick={() => setConfirmDelete(true)}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-[10px] border border-[#FF3B30]/30 bg-[#FF3B30]/10 px-2.5 py-1 text-[12px] font-medium text-[#D70015] hover:bg-[#FF3B30]/15 dark:border-[#FF453A]/35 dark:bg-[#FF453A]/15 dark:text-[#FF6961] cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Supprimer
            </button>
          )}
          {existingReview && onDelete && confirmDelete && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={deleting}
                onClick={() => void onDelete()}
                className="min-h-[36px] rounded-[10px] bg-[#FF3B30] px-2.5 py-1 text-[12px] font-semibold text-white hover:bg-[#D70015] dark:bg-[#FF453A] disabled:opacity-60 cursor-pointer"
              >
                {deleting ? 'Suppression...' : 'Confirmer'}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDelete(false)}
                className="min-h-[36px] rounded-[10px] border border-[var(--ios-separator)] bg-white px-2.5 py-1 text-[12px] text-black dark:bg-[#1C1C1E] dark:text-white cursor-pointer"
              >
                Non
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {onCancel && (
            <button
              type="button"
              disabled={submitting || deleting}
              onClick={onCancel}
              className="min-h-[38px] rounded-[12px] border border-[var(--ios-separator)] bg-white px-3.5 py-1.5 text-[13px] font-medium text-black hover:opacity-85 dark:bg-[#1C1C1E] dark:text-white cursor-pointer"
            >
              Annuler
            </button>
          )}
          <button
            type="submit"
            disabled={submitting || deleting}
            className="min-h-[38px] rounded-[12px] bg-[#007AFF] px-4 py-1.5 text-[13px] font-semibold text-white hover:bg-[#0066D6] disabled:opacity-60 dark:bg-[#0A84FF] dark:hover:bg-[#0070E0] cursor-pointer"
          >
            {submitting
              ? 'Enregistrement...'
              : existingReview
                ? 'Mettre à jour'
                : 'Publier mon avis'}
          </button>
        </div>
      </div>
    </form>
  );
}

interface EventReviewsSectionProps {
  reviews: EventReview[];
  currentUserUid?: string | null;
  canModerate?: boolean;
  canWriteReview: boolean;
  myReview?: EventReview | null;
  onSubmitReview?: (rating: number, comment: string) => Promise<void>;
  onDeleteReview?: (reviewId: string) => Promise<void>;
}

export function EventReviewsSection({
  reviews,
  currentUserUid,
  canModerate = false,
  canWriteReview,
  myReview,
  onSubmitReview,
  onDeleteReview,
}: EventReviewsSectionProps) {
  const [editing, setEditing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const avg = computeAverageRating(reviews);

  const handleSave = async (rating: number, comment: string) => {
    if (!onSubmitReview) return;
    setSubmitting(true);
    try {
      await onSubmitReview(rating, comment);
      setEditing(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (reviewId: string) => {
    if (!onDeleteReview) return;
    setDeletingId(reviewId);
    try {
      await onDeleteReview(reviewId);
      setConfirmDeleteId(null);
      setEditing(false);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-3 border-t border-[var(--ios-separator)] pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-[rgba(60,60,67,0.6)] dark:text-[rgba(235,235,245,0.6)]" aria-hidden="true" />
          <h3 className="text-[13px] font-semibold text-black dark:text-white tabular-nums">
            Avis &amp; commentaires des participants ({reviews.length})
          </h3>
        </div>
        {avg !== null && <EventRatingSummaryBadge reviews={reviews} />}
      </div>

      {canWriteReview && onSubmitReview && (!myReview || editing) && (
        <EventReviewForm
          existingReview={myReview}
          submitting={submitting}
          deleting={Boolean(myReview && deletingId === myReview.id)}
          onSubmit={handleSave}
          onDelete={
            myReview && onDeleteReview
              ? () => handleDelete(myReview.id)
              : undefined
          }
          onCancel={myReview ? () => setEditing(false) : undefined}
        />
      )}

      {canWriteReview && myReview && !editing && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[#007AFF]/25 bg-[#007AFF]/10 px-3.5 py-2.5 text-[13px] dark:border-[#0A84FF]/30 dark:bg-[#0A84FF]/15">
          <span className="font-medium text-black dark:text-white">
            Vous avez déjà laissé un avis sur cette séance.
          </span>
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="inline-flex items-center gap-1 font-semibold text-[#007AFF] underline underline-offset-2 hover:opacity-80 dark:text-[#0A84FF] cursor-pointer"
          >
            <Pencil className="h-3 w-3" aria-hidden="true" />
            Modifier mon avis
          </button>
        </div>
      )}

      {reviews.length === 0 ? (
        <p className="rounded-[12px] border border-dashed border-[var(--ios-separator)] bg-[#F2F2F7] px-3.5 py-3 text-[13px] text-[rgba(60,60,67,0.6)] dark:bg-[#2C2C2E] dark:text-[rgba(235,235,245,0.6)]">
          {canWriteReview
            ? 'Aucun avis pour le moment. Soyez le premier participant à partager votre ressenti !'
            : 'Aucun avis publié pour cette séance pour le moment.'}
        </p>
      ) : (
        <ul className="space-y-2.5">
          {reviews.map((rev) => {
            const isMine = Boolean(currentUserUid && rev.authorUid === currentUserUid);
            const canRemove = Boolean(onDeleteReview && (isMine || canModerate));
            const dateObj = rev.updatedAt?.toDate?.() ?? rev.createdAt?.toDate?.();
            return (
              <li
                key={rev.id}
                className="rounded-[14px] border border-[var(--ios-separator)] bg-[#F2F2F7] p-3.5 dark:bg-[#2C2C2E]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="text-[13px] font-semibold text-black dark:text-white">
                      {rev.authorName}
                    </span>
                    {isMine && (
                      <span className="rounded-[6px] bg-[#007AFF]/12 px-1.5 py-0.5 text-[11px] font-semibold text-[#007AFF] dark:bg-[#0A84FF]/20 dark:text-[#0A84FF]">
                        Votre avis
                      </span>
                    )}
                    <div
                      className="flex items-center gap-0.5"
                      aria-label={`Note ${rev.rating} sur 5`}
                    >
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={`h-3 w-3 ${
                            s <= rev.rating
                              ? 'fill-[#FF9500] text-[#FF9500] dark:fill-[#FF9F0A] dark:text-[#FF9F0A]'
                              : 'text-black/15 dark:text-white/20'
                          }`}
                          aria-hidden="true"
                        />
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {dateObj && (
                      <span className="text-[12px] text-[rgba(60,60,67,0.6)] dark:text-[rgba(235,235,245,0.6)] tabular-nums">
                        {new Intl.DateTimeFormat('fr-FR', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        }).format(dateObj)}
                      </span>
                    )}
                    {canRemove && confirmDeleteId !== rev.id && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(rev.id)}
                        aria-label={`Supprimer l’avis de ${rev.authorName}`}
                        className="text-[rgba(60,60,67,0.5)] hover:text-[#FF3B30] dark:text-[rgba(235,235,245,0.5)] dark:hover:text-[#FF453A] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
                <p className="mt-1.5 whitespace-pre-line text-[13px] leading-relaxed text-[rgba(60,60,67,0.8)] dark:text-[rgba(235,235,245,0.8)]">
                  {rev.comment}
                </p>
                {canRemove && confirmDeleteId === rev.id && (
                  <div className="mt-2 flex items-center justify-end gap-1.5 border-t border-[var(--ios-separator)] pt-2">
                    <span className="text-[12px] text-[rgba(60,60,67,0.75)] dark:text-[rgba(235,235,245,0.75)]">
                      Supprimer cet avis ?
                    </span>
                    <button
                      type="button"
                      disabled={deletingId === rev.id}
                      onClick={() => void handleDelete(rev.id)}
                      className="min-h-[30px] rounded-[8px] bg-[#FF3B30] px-2.5 py-0.5 text-[12px] font-semibold text-white hover:bg-[#D70015] dark:bg-[#FF453A] disabled:opacity-60 cursor-pointer"
                    >
                      {deletingId === rev.id ? '...' : 'Oui'}
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === rev.id}
                      onClick={() => setConfirmDeleteId(null)}
                      className="min-h-[30px] rounded-[8px] border border-[var(--ios-separator)] bg-white px-2.5 py-0.5 text-[12px] text-black dark:bg-[#1C1C1E] dark:text-white cursor-pointer"
                    >
                      Non
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
