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
    <section className="border-b border-black/[0.06] bg-[#F5F5F7] dark:border-white/[0.06] dark:bg-[#0A0A0B]">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-10">
        <div className="flex flex-col justify-between">
          <div>
            <h1 className="max-w-3xl ios-large-title text-[#0A0A0B] dark:text-white">
              Réservez vos séances et suivez votre progression
            </h1>
            <p className="mt-3 max-w-2xl ios-body text-[#5F5F68] dark:text-[#9A9AA2] sm:mt-4">
              Consultez le calendrier, localisez les séances à proximité, réservez votre place en quelques secondes et progressez avec votre coach.
            </p>
          </div>

          <div className="mt-5 flex flex-col gap-3 sm:mt-6 sm:flex-row sm:flex-wrap sm:items-center">
            <button
              type="button"
              onClick={onExploreCalendar}
              className="inline-flex min-h-[48px] min-w-[44px] w-full items-center justify-center gap-2 rounded-full bg-[#D84A2F] px-6 py-2.5 ios-headline text-white transition-colors duration-150 hover:bg-[#BE3D24] active:scale-[0.98] dark:bg-[#F06848] dark:text-[#0A0A0B] dark:hover:bg-[#E86040] whitespace-nowrap shrink-0 cursor-pointer sm:w-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D84A2F] focus-visible:ring-offset-2 dark:focus-visible:ring-[#F06848] dark:focus-visible:ring-offset-[#0A0A0B]"
            >
              Calendrier des événements
              <ArrowDownRight className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
            </button>
            {onExploreNearby && (
              <button
                type="button"
                onClick={onExploreNearby}
                className="inline-flex min-h-[48px] min-w-[44px] w-full items-center justify-center gap-2 rounded-full bg-[#D84A2F]/12 px-5 py-2.5 ios-headline text-[#BE3D24] transition-colors duration-150 hover:bg-[#D84A2F]/20 dark:bg-[#F06848]/14 dark:text-[#F06848] dark:hover:bg-[#F06848]/22 whitespace-nowrap shrink-0 cursor-pointer sm:w-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D84A2F] focus-visible:ring-offset-2 dark:focus-visible:ring-[#F06848] dark:focus-visible:ring-offset-[#0A0A0B]"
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
              className="ios-glass-chip inline-flex min-h-[48px] min-w-[44px] w-full items-center justify-center rounded-full px-5 py-2.5 ios-headline text-[#0A0A0B] transition-colors duration-150 hover:bg-black/[0.08] dark:text-white dark:hover:bg-white/[0.14] whitespace-nowrap shrink-0 cursor-pointer sm:w-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D84A2F] focus-visible:ring-offset-2 dark:focus-visible:ring-[#F06848] dark:focus-visible:ring-offset-[#0A0A0B]"
            >
              {isCoach ? 'Ouvrir le suivi adhérents' : 'Mon profil'}
            </button>
            {isCoach && onOpenMemberProfile && (
              <button
                type="button"
                onClick={onOpenMemberProfile}
                className="ios-glass-chip inline-flex min-h-[48px] min-w-[44px] w-full items-center justify-center rounded-full px-5 py-2.5 ios-headline text-[#0A0A0B] transition-colors duration-150 hover:bg-black/[0.08] dark:text-white dark:hover:bg-white/[0.14] whitespace-nowrap shrink-0 cursor-pointer sm:w-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D84A2F] focus-visible:ring-offset-2 dark:focus-visible:ring-[#F06848] dark:focus-visible:ring-offset-[#0A0A0B]"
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
