import { FormEvent, useEffect, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Clock,
  MailCheck,
  RefreshCw,
  Send,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { sendEmailVerification, User } from 'firebase/auth';
import { BOOTSTRAPPED_COACH_EMAIL } from '../firebase';
import { CoachAccessRequest, CoachAccessResolution, VALIDATION_LIMITS } from '../types';
import { submitCoachAccessRequest } from '../services/firestoreService';
import { formatFrenchDateShort } from '../utils/dateAndValidation';
import { EmailPasswordAuthForm } from './EmailPasswordAuthForm';

interface CoachAuthGateProps {
  user: User | null;
  authLoading: boolean;
  isCoach: boolean;
  coachStatus: CoachAccessResolution;
  myAccessRequest: CoachAccessRequest | null;
  authError: string | null;
  onEmailAuthSuccess: (user: User) => void;
  onSignOut: () => void;
  onBackToCalendar: () => void;
}

export function CoachAuthGate({
  user,
  authLoading,
  isCoach,
  coachStatus,
  myAccessRequest,
  authError,
  onEmailAuthSuccess,
  onSignOut,
  onBackToCalendar,
}: CoachAuthGateProps) {
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [verificationSent, setVerificationSent] = useState(false);
  const [verificationActionBusy, setVerificationActionBusy] = useState(false);
  const [verificationError, setVerificationError] = useState<string | null>(null);

  useEffect(() => {
    if (myAccessRequest?.displayName) {
      setDisplayName(myAccessRequest.displayName);
      setMessage(myAccessRequest.message || '');
    } else if (user?.displayName) {
      setDisplayName(user.displayName);
    }
  }, [user?.displayName, myAccessRequest?.displayName, myAccessRequest?.message]);

  if (authLoading) {
    return (
      <section className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-[var(--ios-separator)] border-t-[#007AFF] dark:border-t-[#0A84FF]" />
        <p className="mt-3 text-[15px] text-[var(--ios-label-secondary)]">
          Vérification de votre session coach...
        </p>
      </section>
    );
  }

  if (user && coachStatus === 'disabled') {
    return (
      <section className="mx-auto max-w-lg px-4 py-10 sm:py-14">
        <div className="rounded-[24px] border border-[#FF3B30]/30 bg-white p-6 text-center shadow-sm dark:border-[#FF453A]/35 dark:bg-[#1C1C1E] sm:p-8">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-[14px] bg-[#FF3B30]/10 text-[#FF3B30] dark:bg-[#FF453A]/15 dark:text-[#FF453A]">
            <Ban className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="ios-title-3 mt-3 font-semibold text-black dark:text-white">
            Compte coach désactivé
          </h2>
          <p className="mt-2 text-[15px] text-[var(--ios-label-secondary)]">
            Vous êtes connecté avec <strong className="text-black dark:text-white">{user.email}</strong>, mais votre accès coach a été désactivé par un coach administrateur.
          </p>
          <p className="mt-2 text-[13px] text-[var(--ios-label-secondary)]">
            Contactez un coach administrateur actif pour réactiver votre compte.
          </p>
          <div className="mt-6 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
            <button
              type="button"
              onClick={onSignOut}
              className="min-h-[44px] rounded-[12px] bg-[#007AFF] px-4 py-2 text-[15px] font-semibold text-white transition-opacity hover:opacity-90 dark:bg-[#0A84FF] cursor-pointer"
            >
              Changer d’identifiants
            </button>
            <button
              type="button"
              onClick={onBackToCalendar}
              className="min-h-[44px] rounded-[12px] bg-[#F2F2F7] px-4 py-2 text-[15px] font-medium text-black transition-colors hover:bg-black/10 dark:bg-[#2C2C2E] dark:text-white dark:hover:bg-[#3A3A3C] cursor-pointer"
            >
              Retour à l’accueil
            </button>
          </div>
        </div>
      </section>
    );
  }

  if (user && !isCoach) {
    const isUnverifiedBootstrapped =
      Boolean(user.email) &&
      !user.emailVerified &&
      user.email!.trim().toLowerCase() === BOOTSTRAPPED_COACH_EMAIL.toLowerCase();

    if (isUnverifiedBootstrapped) {
      const handleSendVerification = async () => {
        setVerificationError(null);
        setVerificationSent(false);
        setVerificationActionBusy(true);
        try {
          await sendEmailVerification(user);
          setVerificationSent(true);
        } catch (err) {
          setVerificationError(
            err instanceof Error
              ? err.message
              : 'Impossible d’envoyer l’email de vérification.'
          );
        } finally {
          setVerificationActionBusy(false);
        }
      };

      const handleRefreshVerification = async () => {
        setVerificationError(null);
        setVerificationActionBusy(true);
        try {
          await user.reload();
          if (user.emailVerified) {
            onEmailAuthSuccess(user);
          } else {
            setVerificationError(
              'Votre adresse email n’est pas encore marquée comme vérifiée. Cliquez sur le lien reçu par email puis actualisez.'
            );
          }
        } catch (err) {
          setVerificationError(
            err instanceof Error
              ? err.message
              : 'Impossible de vérifier le statut du compte.'
          );
        } finally {
          setVerificationActionBusy(false);
        }
      };

      return (
        <section className="mx-auto max-w-lg px-4 py-10 sm:py-14">
          <div className="rounded-[24px] border border-[#FF9500]/30 bg-white p-6 text-center shadow-sm dark:border-[#FF9F0A]/35 dark:bg-[#1C1C1E] sm:p-8">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-[14px] bg-[#FF9500]/12 text-[#FF9500] dark:bg-[#FF9F0A]/15 dark:text-[#FF9F0A]">
              <MailCheck className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="ios-title-3 mt-3 font-semibold text-black dark:text-white">
              Vérification d’email requise
            </h2>
            <p className="mt-2 text-[15px] text-[var(--ios-label-secondary)]">
              Vous êtes connecté avec l’email administrateur <strong className="text-black dark:text-white">{user.email}</strong>, mais votre adresse email n’est pas encore vérifiée. Validez votre email via le lien reçu pour activer vos droits administrateur.
            </p>
            {verificationSent && (
              <div className="mt-4 flex items-start gap-2.5 rounded-[12px] border border-[#34C759]/25 bg-[#34C759]/10 p-3 text-left text-[13px] text-[#248A3D] dark:border-[#30D158]/30 dark:bg-[#30D158]/15 dark:text-[#30D158]">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#34C759] dark:text-[#30D158]" aria-hidden="true" />
                <span>
                  Email de vérification envoyé à <strong>{user.email}</strong>. Ouvrez le lien reçu puis cliquez sur « Actualiser ».
                </span>
              </div>
            )}
            {verificationError && (
              <div className="mt-4 flex items-start gap-2.5 rounded-[12px] border border-[#FF3B30]/25 bg-[#FF3B30]/10 p-3 text-left text-[13px] text-[#D70015] dark:border-[#FF453A]/30 dark:bg-[#FF453A]/15 dark:text-[#FF6961]">
                <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF3B30] dark:text-[#FF453A]" aria-hidden="true" />
                <span>{verificationError}</span>
              </div>
            )}
            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                disabled={verificationActionBusy}
                onClick={() => void handleSendVerification()}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[12px] bg-[#007AFF] px-4 py-2 text-[15px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60 dark:bg-[#0A84FF] cursor-pointer"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                Renvoyer l’email de vérification
              </button>
              <button
                type="button"
                disabled={verificationActionBusy}
                onClick={() => void handleRefreshVerification()}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[12px] bg-[#F2F2F7] px-4 py-2 text-[13px] font-semibold text-black transition-colors hover:bg-black/10 disabled:opacity-60 dark:bg-[#2C2C2E] dark:text-white dark:hover:bg-[#3A3A3C] cursor-pointer"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                J’ai validé mon email — actualiser
              </button>
              <button
                type="button"
                disabled={verificationActionBusy}
                onClick={onSignOut}
                className="min-h-[44px] rounded-[12px] px-4 py-2 text-[13px] font-medium text-[var(--ios-label-secondary)] hover:text-black dark:hover:text-white cursor-pointer"
              >
                Se déconnecter
              </button>
            </div>
          </div>
        </section>
      );
    }

    if (myAccessRequest?.status === 'pending') {
      return (
        <section className="mx-auto max-w-lg px-4 py-10 sm:py-14">
          <div className="rounded-[24px] border border-[#FF9500]/30 bg-white p-6 text-center shadow-sm dark:border-[#FF9F0A]/35 dark:bg-[#1C1C1E] sm:p-8">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-[14px] bg-[#FF9500]/12 text-[#FF9500] dark:bg-[#FF9F0A]/15 dark:text-[#FF9F0A]">
              <Clock className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="ios-title-3 mt-3 font-semibold text-black dark:text-white">
              Demande d’accès envoyée
            </h2>
            <p className="mt-2 text-[15px] text-[var(--ios-label-secondary)]">
              Votre demande d’accès coach pour{' '}
              <strong className="text-black dark:text-white">{user.email}</strong> a bien été transmise aux coachs administrateurs.
            </p>
            <div className="mt-4 space-y-1.5 rounded-[16px] border border-[var(--ios-separator)] bg-[#F2F2F7] p-4 text-left text-[13px] text-[var(--ios-label-secondary)] dark:bg-[#2C2C2E]">
              <p>
                <span className="font-semibold text-black dark:text-white">Nom :</span>{' '}
                {myAccessRequest.displayName}
              </p>
              {myAccessRequest.createdAt && (
                <p>
                  <span className="font-semibold text-black dark:text-white">Envoyée le :</span>{' '}
                  {formatFrenchDateShort(myAccessRequest.createdAt.toDate())}
                </p>
              )}
              {myAccessRequest.message && (
                <p>
                  <span className="font-semibold text-black dark:text-white">Message :</span>{' '}
                  {myAccessRequest.message}
                </p>
              )}
            </div>
            <p className="mt-4 text-[13px] text-[var(--ios-label-secondary)]">
              Dès qu’un coach administrateur validera votre demande, votre espace de gestion s’ouvrira automatiquement.
            </p>
            <div className="mt-6 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
              <button
                type="button"
                onClick={onSignOut}
                className="min-h-[44px] rounded-[12px] bg-[#F2F2F7] px-4 py-2 text-[15px] font-medium text-black transition-colors hover:bg-black/10 dark:bg-[#2C2C2E] dark:text-white dark:hover:bg-[#3A3A3C] cursor-pointer"
              >
                Changer d’identifiants
              </button>
              <button
                type="button"
                onClick={onBackToCalendar}
                className="min-h-[44px] rounded-[12px] bg-[#007AFF] px-4 py-2 text-[15px] font-semibold text-white transition-opacity hover:opacity-90 dark:bg-[#0A84FF] cursor-pointer"
              >
                Retour au calendrier
              </button>
            </div>
          </div>
        </section>
      );
    }

    const isRejected = myAccessRequest?.status === 'rejected';

    const handleSubmitRequest = async (e: FormEvent) => {
      e.preventDefault();
      setSubmitError(null);
      setSubmitting(true);
      try {
        await submitCoachAccessRequest({
          user,
          displayName,
          message,
          isResubmission: isRejected,
        });
      } catch (err) {
        setSubmitError(
          err instanceof Error
            ? err.message
            : 'Impossible d’envoyer la demande d’accès.'
        );
      } finally {
        setSubmitting(false);
      }
    };

    return (
      <section className="mx-auto max-w-lg px-4 py-10 sm:py-14">
        <div className="rounded-[24px] border border-[var(--ios-separator)] bg-white p-6 shadow-sm dark:bg-[#1C1C1E] sm:p-8">
          <div className="text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-[14px] bg-[#007AFF]/10 text-[#007AFF] dark:bg-[#0A84FF]/15 dark:text-[#0A84FF]">
              <ShieldCheck className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="ios-title-3 mt-3 font-semibold text-black dark:text-white">
              Demander un accès coach
            </h2>
            <p className="mt-2 text-[15px] text-[var(--ios-label-secondary)]">
              Connecté avec <strong className="text-black dark:text-white">{user.email}</strong>. Envoyez une demande d’accès aux coachs administrateurs pour gérer les séances et le suivi des adhérents.
            </p>
          </div>

          {isRejected && (
            <div className="mt-4 flex items-start gap-2.5 rounded-[12px] border border-[#FF3B30]/25 bg-[#FF3B30]/10 p-3 text-[13px] text-[#D70015] dark:border-[#FF453A]/30 dark:bg-[#FF453A]/15 dark:text-[#FF6961]">
              <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF3B30] dark:text-[#FF453A]" aria-hidden="true" />
              <span>
                Votre précédente demande n’a pas été acceptée. Vous pouvez modifier votre message et soumettre une nouvelle demande.
              </span>
            </div>
          )}

          <form onSubmit={handleSubmitRequest} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="req-display-name"
                className="block text-[13px] font-medium text-[var(--ios-label-secondary)]"
              >
                Nom complet *
              </label>
              <input
                id="req-display-name"
                type="text"
                required
                minLength={VALIDATION_LIMITS.DISPLAY_NAME_MIN}
                maxLength={VALIDATION_LIMITS.DISPLAY_NAME_MAX}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Ex. Camille Laurent"
                className="mt-1.5 min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3.5 text-[15px] text-black placeholder:text-[var(--ios-label-tertiary)] focus:border-[#007AFF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#2C2C2E] dark:text-white dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E]"
              />
            </div>

            <div>
              <label
                htmlFor="req-message"
                className="block text-[13px] font-medium text-[var(--ios-label-secondary)]"
              >
                Motif ou spécialité (optionnel)
              </label>
              <textarea
                id="req-message"
                rows={3}
                maxLength={VALIDATION_LIMITS.REQUEST_MESSAGE_MAX}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Ex. Coach CrossFit & HIIT sur Lyon, demande d’accès pour planifier les séances hebdomadaires."
                className="mt-1.5 w-full rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] p-3.5 text-[15px] text-black placeholder:text-[var(--ios-label-tertiary)] focus:border-[#007AFF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#2C2C2E] dark:text-white dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E]"
              />
            </div>

            {submitError && (
              <p className="rounded-[12px] border border-[#FF3B30]/25 bg-[#FF3B30]/10 p-3 text-[13px] text-[#D70015] dark:border-[#FF453A]/30 dark:bg-[#FF453A]/15 dark:text-[#FF6961]">
                {submitError}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[12px] bg-[#007AFF] px-4 py-2.5 text-[15px] font-semibold text-white transition-opacity hover:opacity-90 dark:bg-[#0A84FF] disabled:opacity-60 cursor-pointer"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              {submitting
                ? 'Envoi en cours...'
                : 'Envoyer la demande aux coachs administrateurs'}
            </button>
          </form>

          <div className="mt-5 flex flex-col items-stretch justify-between gap-2.5 border-t border-[var(--ios-separator)] pt-4 sm:flex-row sm:items-center">
            <button
              type="button"
              onClick={onSignOut}
              className="min-h-[44px] rounded-[12px] bg-[#F2F2F7] px-3.5 py-2 text-[13px] font-medium text-black transition-colors hover:bg-black/10 dark:bg-[#2C2C2E] dark:text-white dark:hover:bg-[#3A3A3C] cursor-pointer"
            >
              Changer d’identifiants
            </button>
            <button
              type="button"
              onClick={onBackToCalendar}
              className="min-h-[44px] rounded-[12px] bg-[#F2F2F7] px-3.5 py-2 text-[13px] font-medium text-[#007AFF] transition-colors hover:bg-black/10 dark:bg-[#2C2C2E] dark:text-[#0A84FF] dark:hover:bg-[#3A3A3C] cursor-pointer"
            >
              Retour au calendrier
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-lg px-4 py-10 sm:py-14">
      <div className="rounded-[24px] border border-[var(--ios-separator)] bg-white p-6 shadow-sm dark:bg-[#1C1C1E] sm:p-8">
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-[14px] bg-[#007AFF]/10 text-[#007AFF] dark:bg-[#0A84FF]/15 dark:text-[#0A84FF]">
            <ShieldCheck className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="ios-title-3 mt-3 font-semibold text-black dark:text-white">
            Espace Coach
          </h2>
          <p className="mt-2 text-[15px] text-[var(--ios-label-secondary)]">
            Connectez-vous avec votre adresse email et votre mot de passe pour accéder à l’espace coach.
          </p>
        </div>

        <div className="mt-6">
          <EmailPasswordAuthForm
            audience="coach"
            externalError={authError}
            onSuccess={onEmailAuthSuccess}
          />
        </div>

        <div className="mt-5 border-t border-[var(--ios-separator)] pt-4 text-center">
          <button
            type="button"
            onClick={onBackToCalendar}
            className="min-h-[44px] rounded-[12px] bg-[#F2F2F7] px-4 py-2 text-[13px] font-medium text-black transition-colors hover:bg-black/10 dark:bg-[#2C2C2E] dark:text-white dark:hover:bg-[#3A3A3C] cursor-pointer"
          >
            Retour à l’accueil
          </button>
        </div>
      </div>
    </section>
  );
}
