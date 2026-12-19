import { useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { EmailPasswordAuthForm } from './EmailPasswordAuthForm';

interface MemberAuthGateProps {
  authLoading: boolean;
  authError: string | null;
  onEmailAuthSuccess: (user: User) => void;
  onCoachAccess: () => void;
  onBackToCalendar?: () => void;
}

export function MemberAuthGate({
  authLoading,
  authError,
  onEmailAuthSuccess,
  onCoachAccess,
  onBackToCalendar,
}: MemberAuthGateProps) {
  const [imgError, setImgError] = useState(false);

  if (authLoading) {
    return (
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="h-80 animate-pulse rounded-[20px] border border-[var(--ios-separator)] bg-white dark:bg-[#1C1C1E]" />
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <div className="grid grid-cols-1 overflow-hidden rounded-[24px] border border-[var(--ios-separator)] bg-white shadow-sm dark:bg-[#1C1C1E] lg:grid-cols-12">
        {/* Left: Member Sign-in (Email/Password) */}
        <div className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-7 lg:p-10">
          <div>
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-[14px] bg-[#007AFF]/10 text-[#007AFF] dark:bg-[#0A84FF]/15 dark:text-[#0A84FF]">
              <ShieldCheck className="h-6 w-6" aria-hidden="true" />
            </div>
            <p className="text-center text-[12px] font-semibold uppercase tracking-wide text-[#007AFF] dark:text-[#0A84FF]">
              Espace Adhérent
            </p>
            <h1
              className="ios-title-2 mt-2 font-bold text-black dark:text-white sm:text-[26px] sm:leading-[32px]"
              style={{ textWrap: 'balance' }}
            >
              Connectez-vous à votre profil adhérent pour vos inscriptions et votre suivi
            </h1>
            <p className="mt-2.5 text-[15px] leading-relaxed text-[var(--ios-label-secondary)]">
              Connectez-vous avec votre adresse email et votre mot de passe personnel, ou créez un compte en quelques secondes.
            </p>

            <div className="mt-5">
              <EmailPasswordAuthForm
                audience="member"
                externalError={authError}
                onSuccess={onEmailAuthSuccess}
              />
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-3 border-t border-[var(--ios-separator)] pt-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-[var(--ios-label-secondary)]">
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="h-3.5 w-3.5 text-[#007AFF] dark:text-[#0A84FF]" aria-hidden="true" />
                Calendrier & carte
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ClipboardCheck className="h-3.5 w-3.5 text-[#007AFF] dark:text-[#0A84FF]" aria-hidden="true" />
                Suivi personnel
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#34C759] dark:text-[#30D158]" aria-hidden="true" />
                Gratuit
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {onBackToCalendar && (
                <button
                  type="button"
                  onClick={onBackToCalendar}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-[12px] bg-[#F2F2F7] px-3.5 py-2 text-[13px] font-medium text-black transition-colors hover:bg-black/10 dark:bg-[#2C2C2E] dark:text-white dark:hover:bg-[#3A3A3C] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Retour à l’accueil
                </button>
              )}
              <button
                type="button"
                onClick={onCoachAccess}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[12px] border border-[var(--ios-separator)] bg-white px-3.5 py-2 text-[13px] font-semibold text-[#007AFF] transition-colors hover:bg-[#007AFF]/5 dark:bg-[#2C2C2E] dark:text-[#0A84FF] dark:hover:bg-[#3A3A3C] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                Espace coach
              </button>
            </div>
          </div>
        </div>

        {/* Right: Studio Visual & Highlights */}
        <div className="relative min-h-[240px] bg-black lg:col-span-5">
          {!imgError ? (
            <img
              src="/src/assets/images/studio_athletic_space_1794517510594.jpg"
              alt="Studio sportif GetFitNow Event"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="h-full w-full object-cover lg:absolute lg:inset-0"
            />
          ) : (
            <div className="flex h-full min-h-[240px] flex-col items-center justify-center bg-gradient-to-br from-[#1C1C1E] to-black p-6 text-white/80">
              <CalendarDays className="h-10 w-10 text-[#0A84FF]" aria-hidden="true" />
              <span className="ios-title-3 mt-2 font-semibold text-white">
                GetFitNow Event
              </span>
            </div>
          )}

          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-transparent"
          />

          <div className="absolute inset-x-0 bottom-0 space-y-2.5 p-5 text-white sm:p-6">
            <p className="text-[12px] font-semibold uppercase tracking-wider text-[#30D158]">
              Accès adhérents
            </p>
            <p className="ios-title-3 font-semibold text-white">
              Planification, carte interactive & suivi personnel
            </p>
            <ul className="space-y-1.5 text-[13px] text-white/85">
              <li className="flex items-center gap-2">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-[#30D158]" aria-hidden="true" />
                Recherche par ville, région et discipline
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#30D158]" aria-hidden="true" />
                Inscription en ligne jusqu’au début de la séance
              </li>
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
