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
        <div className="h-80 animate-pulse rounded-[16px] border border-slate-200 bg-white dark:border-[#2C3236] dark:bg-[#252A2E]" />
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <div className="grid grid-cols-1 overflow-hidden rounded-[16px] border border-slate-200 bg-white dark:border-[#2C3236] dark:bg-[#252A2E] lg:grid-cols-12">
        {/* Left: Member Sign-in (Email/Password) */}
        <div className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-7 lg:p-10">
          <div>
            <div className="mb-3 flex justify-center">
              <BrandIcon size={48} label="GetFitNow" />
            </div>
            <p className="text-center text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-[#B8ECE4]">
              Espace Adhérent
            </p>
            <h1
              className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F2F5F5] sm:text-3xl"
              style={{ textWrap: 'balance' }}
            >
              Connectez-vous à votre profil adhérent pour vos inscriptions et votre suivi
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-[#9BA4A6]">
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

          <div className="mt-6 flex flex-col gap-3 border-t border-slate-100 pt-5 dark:border-[#2C3236] sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500 dark:text-[#7E8A8F]">
              <span className="inline-flex items-center gap-1">
                <CalendarDays className="h-3.5 w-3.5 text-emerald-700 dark:text-[#B8ECE4]" aria-hidden="true" />
                Calendrier & carte
              </span>
              <span className="inline-flex items-center gap-1">
                <ClipboardCheck className="h-3.5 w-3.5 text-emerald-700 dark:text-[#B8ECE4]" aria-hidden="true" />
                Suivi personnel
              </span>
              <span className="inline-flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700 dark:text-[#B8ECE4]" aria-hidden="true" />
                Gratuit
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {onBackToCalendar && (
                <button
                  type="button"
                  onClick={onBackToCalendar}
                  className="inline-flex min-h-[40px] items-center justify-center rounded-[10px] border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 dark:border-[#2C3236] dark:bg-[#2C3236] dark:text-[#F2F5F5] dark:hover:bg-[#2C3236] dark:hover:text-[#E5E5E5] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Retour à l’accueil
                </button>
              )}
              <button
                type="button"
                onClick={onCoachAccess}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-[10px] border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:border-[#2C3236] dark:bg-[#2C3236] dark:text-[#F2F5F5] dark:hover:bg-[#2C3236] dark:hover:text-[#E5E5E5] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-slate-500 dark:text-[#7E8A8F]" aria-hidden="true" />
                Espace coach
              </button>
            </div>
          </div>
        </div>

        {/* Right: Highlights */}
        <div className="relative min-h-[240px] bg-gradient-to-br from-slate-800 to-slate-950 lg:col-span-5">

          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent"
          />

          <div className="absolute inset-x-0 bottom-0 space-y-2.5 p-5 text-white sm:p-6">
            <BrandLockup variant="compact" onDark className="mb-1" />
            <p className="text-xs font-semibold uppercase tracking-wider text-[#B8ECE4]">
              Accès adhérents
            </p>
            <p className="font-display text-lg font-bold">
              Planification, carte interactive & suivi personnel
            </p>
            <ul className="space-y-1.5 text-xs text-slate-200">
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
