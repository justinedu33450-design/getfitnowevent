import { ArrowDownRight, LocateFixed } from 'lucide-react';
import { SportEvent } from '../types';

interface HeroSectionProps {
  events: SportEvent[];
  nowMs: number;
  isCoach: boolean;
  coachPhotoUrl?: string | null;
  coachName?: string | null;
  onExploreCalendar: () => void;
  onExploreNearby?: () => void;
  onOpenCoachSpace: () => void;
  onOpenMemberProfile?: () => void;
}

export function HeroSection({
  isCoach,
  onExploreCalendar,
  onExploreNearby,
  onOpenCoachSpace,
  onOpenMemberProfile,
}: HeroSectionProps) {
  return (
    <section className="border-b border-[var(--ios-separator)] bg-white dark:bg-black">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-10">
        <div className="flex flex-col justify-between">
          <div>
            <h1
              className="ios-large-title max-w-3xl text-black dark:text-white"
              style={{ textWrap: 'balance' }}
            >
              Réservez vos séances sportives et suivez votre progression
            </h1>
            <p className="ios-body mt-3 max-w-2xl text-[var(--ios-label-secondary)] sm:mt-4">
              Consultez le calendrier, localisez les événements à proximité sur la carte, réservez votre place en quelques clics et rencontrez de nouveaux partenaires d’entraînement.
            </p>
          </div>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <button
              type="button"
              onClick={onExploreCalendar}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[12px] bg-[#007AFF] px-5 py-2.5 text-[17px] font-semibold text-white transition-colors duration-150 hover:bg-[#0066D6] dark:bg-[#0A84FF] dark:hover:bg-[#0070E0] whitespace-nowrap shrink-0 cursor-pointer sm:w-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF]"
            >
              Calendrier des événements
              <ArrowDownRight className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            </button>
            {onExploreNearby && (
              <button
                type="button"
                onClick={onExploreNearby}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[12px] bg-[#F2F2F7] px-5 py-2.5 text-[17px] font-semibold text-[#007AFF] transition-colors duration-150 hover:bg-[#E5E5EA] dark:bg-[#1C1C1E] dark:text-[#0A84FF] dark:hover:bg-[#2C2C2E] whitespace-nowrap shrink-0 cursor-pointer sm:w-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF]"
              >
                <LocateFixed className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                Événements autour de moi
              </button>
            )}
            <button
              type="button"
              onClick={
                isCoach
                  ? onOpenCoachSpace
                  : onOpenMemberProfile || onOpenCoachSpace
              }
              className="inline-flex min-h-[44px] w-full items-center justify-center rounded-[12px] bg-[#F2F2F7] px-5 py-2.5 text-[17px] font-medium text-black transition-colors duration-150 hover:bg-[#E5E5EA] dark:bg-[#1C1C1E] dark:text-white dark:hover:bg-[#2C2C2E] whitespace-nowrap shrink-0 cursor-pointer sm:w-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF]"
            >
              {isCoach ? 'Ouvrir le suivi adhérents' : 'Mon profil'}
            </button>
            {isCoach && onOpenMemberProfile && (
              <button
                type="button"
                onClick={onOpenMemberProfile}
                className="inline-flex min-h-[44px] w-full items-center justify-center rounded-[12px] bg-[#F2F2F7] px-5 py-2.5 text-[17px] font-medium text-black transition-colors duration-150 hover:bg-[#E5E5EA] dark:bg-[#1C1C1E] dark:text-white dark:hover:bg-[#2C2C2E] whitespace-nowrap shrink-0 cursor-pointer sm:w-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF]"
              >
                Mon suivi perso
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
