import {
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { EmailPasswordAuthForm } from './EmailPasswordAuthForm';
import { BrandIcon, BrandLockup } from './BrandMark';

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
  if (authLoading) {
    return (
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="h-80 animate-pulse rounded-[24px] border border-[#14181A]/[0.08] bg-white dark:border-[#F2F5F5]/[0.08] dark:bg-[#252A2E]" />
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <div className="grid grid-cols-1 overflow-hidden rounded-[24px] border border-[#14181A]/[0.08] bg-white dark:border-[#F2F5F5]/[0.08] dark:bg-[#252A2E] lg:grid-cols-12">
        {/* Left: Member Sign-in (Email/Password) */}
        <div className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-7 lg:p-10">
          <div>
            <div className="mb-3 flex justify-center">
              <BrandIcon size={52} label="GetFitNow" />
            </div>
            <h2 className="mt-3 text-center font-display text-xl font-bold text-[#14181A] dark:text-[#F2F5F5]">
              Espace Adhérent
            </h2>
            <p className="mt-2 text-center text-sm text-[#546062] dark:text-[#9BA4A6]">
              Connectez-vous avec votre adresse email et votre mot de passe pour accéder à votre espace adhérent.
            </p>

            <div className="mt-5">
              <EmailPasswordAuthForm
                audience="member"
                externalError={authError}
                onSuccess={onEmailAuthSuccess}
              />
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-3 border-t border-[#14181A]/[0.07] pt-5 dark:border-[#F2F5F5]/[0.07] sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#546062] dark:text-[#9BA4A6]">
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="h-3.5 w-3.5 text-[#1F6E65] dark:text-[#B8ECE4]" aria-hidden="true" />
                Calendrier & carte
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ClipboardCheck className="h-3.5 w-3.5 text-[#1F6E65] dark:text-[#B8ECE4]" aria-hidden="true" />
                Suivi personnel
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#1F6E65] dark:text-[#B8ECE4]" aria-hidden="true" />
                Gratuit
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {onBackToCalendar && (
                <button
                  type="button"
                  onClick={onBackToCalendar}
                  className="inline-flex min-h-[40px] items-center justify-center rounded-full border border-[#14181A]/[0.08] bg-[#F2F5F5] px-4 py-2 text-xs font-medium text-[#14181A] transition-colors hover:bg-[#E6ECEB] dark:border-[#F2F5F5]/[0.08] dark:bg-[#2C3236] dark:text-[#F2F5F5] dark:hover:bg-[#343B40] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Retour à l’accueil
                </button>
              )}
              <button
                type="button"
                onClick={onCoachAccess}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border border-[#14181A]/[0.08] bg-[#F2F5F5] px-4 py-2 text-xs font-semibold text-[#14181A] transition-colors hover:bg-[#E6ECEB] dark:border-[#F2F5F5]/[0.08] dark:bg-[#2C3236] dark:text-[#F2F5F5] dark:hover:bg-[#343B40] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-[#1F6E65] dark:text-[#B8ECE4]" aria-hidden="true" />
                Espace coach
              </button>
            </div>
          </div>
        </div>

        {/* Right: Highlights */}
        <div className="relative min-h-[240px] bg-gradient-to-br from-[#1E2225] via-[#1B2023] to-[#121517] lg:col-span-5 lg:border-l lg:border-[#F2F5F5]/[0.07]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 72% 24%, rgba(184, 236, 228, 0.12) 0%, rgba(184, 236, 228, 0.02) 38%, rgba(30, 34, 37, 0) 70%)',
            }}
          />

          <div className="absolute inset-x-0 bottom-0 space-y-2.5 p-5 text-[#F2F5F5] sm:p-6">
            <BrandLockup variant="compact" onDark className="mb-1" />
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#B8ECE4]">
              Accès adhérents
            </p>
            <p className="font-display text-lg font-semibold text-[#F2F5F5]">
              Planification, carte interactive & suivi personnel
            </p>
            <ul className="space-y-1.5 text-xs text-[#F2F5F5]/75">
              <li className="flex items-center gap-2">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-[#B8ECE4]" aria-hidden="true" />
                Recherche par ville, région et discipline
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#B8ECE4]" aria-hidden="true" />
                Inscription en ligne jusqu’au début de la séance
              </li>
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
