import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  CalendarDays,
  Check,
  ChevronDown,
  ClipboardList,
  Dumbbell,
  KeyRound,
  LogOut,
  MessageSquare,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
  Sunrise,
  UserCheck,
  Users,
} from 'lucide-react';
import { AppSection } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

function MobileNavIcon({
  id,
  outlineIcon: OutlineIcon,
  active,
}: {
  id: AppSection;
  outlineIcon: typeof CalendarDays;
  active: boolean;
}) {
  if (!active) {
    return (
      <OutlineIcon
        className="h-[25px] w-[25px]"
        strokeWidth={1.75}
        aria-hidden="true"
      />
    );
  }

  switch (id) {
    case 'calendar':
      return (
        <svg
          viewBox="0 0 24 24"
          className="h-[25px] w-[25px]"
          fill="currentColor"
          aria-hidden="true"
        >
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M8 2a1 1 0 0 1 1 1v1h6V3a1 1 0 1 1 2 0v1h1a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3h1V3a1 1 0 0 1 1-1Zm-3 8v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9H5Zm3.25 3a1 1 0 1 0 0 2h.01a1 1 0 1 0 0-2h-.01Zm3.75 0a1 1 0 1 0 0 2h.01a1 1 0 1 0 0-2H12Zm3.75 0a1 1 0 1 0 0 2h.01a1 1 0 1 0 0-2h-.01Zm-7.5 3.5a1 1 0 1 0 0 2h.01a1 1 0 1 0 0-2h-.01Zm3.75 0a1 1 0 1 0 0 2h.01a1 1 0 1 0 0-2H12Z"
          />
        </svg>
      );
    case 'sessions':
      return (
        <svg
          viewBox="0 0 24 24"
          className="h-[25px] w-[25px]"
          fill="currentColor"
          aria-hidden="true"
        >
          <g transform="rotate(-45 12 12)">
            <rect x="8.5" y="10.75" width="7" height="2.5" rx="1" />
            <rect x="5.75" y="7" width="3" height="10" rx="1.25" />
            <rect x="2.75" y="8.5" width="2.35" height="7" rx="1.1" />
            <rect x="1.1" y="10.75" width="1.3" height="2.5" rx="0.65" />
            <rect x="15.25" y="7" width="3" height="10" rx="1.25" />
            <rect x="18.9" y="8.5" width="2.35" height="7" rx="1.1" />
            <rect x="21.6" y="10.75" width="1.3" height="2.5" rx="0.65" />
          </g>
        </svg>
      );
    case 'members':
      return (
        <svg
          viewBox="0 0 24 24"
          className="h-[25px] w-[25px]"
          fill="currentColor"
          aria-hidden="true"
        >
          <circle cx="9" cy="7.5" r="3.5" />
          <path d="M2.5 19.5a6.5 6.5 0 0 1 13 0v.5a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-.5Z" />
          <circle cx="16.5" cy="8.5" r="2.75" />
          <path d="M16.5 13c2.8 0 5 1.9 5 4.75V19a1 1 0 0 1-1 1h-3.2a7.7 7.7 0 0 0-1.6-4.7 4.7 4.7 0 0 1 .8-2.3Z" />
        </svg>
      );
    case 'messages':
      return (
        <svg
          viewBox="0 0 24 24"
          className="h-[25px] w-[25px]"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M4 3h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H8.4L3.7 21.7A1 1 0 0 1 2 20.9V5a2 2 0 0 1 2-2Z" />
        </svg>
      );
    case 'manage':
      return (
        <svg
          viewBox="0 0 24 24"
          className="h-[25px] w-[25px]"
          fill="currentColor"
          aria-hidden="true"
        >
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M9 2a1 1 0 0 0-1 1v1H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2V3a1 1 0 0 0-1-1H9Zm1 2h4v1h-4V4Zm-1.75 5.25a1 1 0 1 0 0 2h.01a1 1 0 1 0 0-2h-.01Zm3.75.25a1 1 0 0 0 0 2h4a1 1 0 1 0 0-2h-4Zm-3.75 3.75a1 1 0 1 0 0 2h.01a1 1 0 1 0 0-2h-.01Zm3.75.25a1 1 0 0 0 0 2h4a1 1 0 1 0 0-2h-4Z"
          />
        </svg>
      );
    case 'coaches':
      return (
        <svg
          viewBox="0 0 24 24"
          className="h-[25px] w-[25px]"
          fill="currentColor"
          aria-hidden="true"
        >
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M12 2.2a1 1 0 0 1 .45.11l7 3.5a1 1 0 0 1 .55.89v4.8c0 5.14-3.36 8.98-7.68 10.42a1 1 0 0 1-.64 0C7.36 20.48 4 16.64 4 11.5V6.7a1 1 0 0 1 .55-.89l7-3.5a1 1 0 0 1 .45-.11Zm3.7 7.1a1 1 0 0 0-1.4-1.42L11 11.17l-1.3-1.29a1 1 0 0 0-1.4 1.42l2 2a1 1 0 0 0 1.4 0l4-4Z"
          />
        </svg>
      );
    case 'member-profile':
      return (
        <svg
          viewBox="0 0 24 24"
          className="h-[25px] w-[25px]"
          fill="currentColor"
          aria-hidden="true"
        >
          <circle cx="9.5" cy="7.5" r="3.75" />
          <path d="M2.5 19.5a7 7 0 0 1 14 0v.5a1 1 0 0 1-1 1h-12a1 1 0 0 1-1-1v-.5Z" />
          <path d="m16.2 12.2 1.8 1.8 3.6-3.6a1 1 0 1 1 1.4 1.4l-4.3 4.3a1 1 0 0 1-1.4 0l-2.5-2.5a1 1 0 1 1 1.4-1.4Z" />
        </svg>
      );
    default:
      return (
        <OutlineIcon
          className="h-[25px] w-[25px]"
          strokeWidth={1.75}
          aria-hidden="true"
        />
      );
  }
}

interface TopBarProps {
  theme: 'auto' | 'light' | 'dark';
  resolvedTheme: 'light' | 'dark';
  solarScheduleLabel?: string | null;
  onSelectTheme: (next: 'auto' | 'light' | 'dark') => void;
  calendarViewMode: 'month' | 'week';
  onSelectCalendarViewMode: (mode: 'month' | 'week') => void;
  activeSection: AppSection;
  onNavigate: (section: AppSection) => void;
  isSignedIn: boolean;
  isCoach: boolean;
  userDisplayName?: string | null;
  userPhotoUrl?: string | null;
  pendingCoachRequestsCount?: number;
  unreadCoachNotificationsCount?: number;
  unreadMemberNotificationsCount?: number;
  unreadMessagesCount?: number;
  memberTrackingBadgeCount?: number;
  notificationsOpen?: boolean;
  onToggleNotifications?: () => void;
  onMemberSignIn: () => void;
  onCoachLogin: () => void;
  onCreateEvent: () => void;
  onOpenProfile?: () => void;
  onOpenPersonalTracking?: () => void;
  onOpenPasswordSettings?: () => void;
  onSignOut?: () => void;
}

export function TopBar({
  theme,
  resolvedTheme,
  solarScheduleLabel,
  onSelectTheme,
  calendarViewMode,
  onSelectCalendarViewMode,
  activeSection,
  onNavigate,
  isSignedIn,
  isCoach,
  pendingCoachRequestsCount = 0,
  unreadCoachNotificationsCount = 0,
  unreadMemberNotificationsCount = 0,
  unreadMessagesCount = 0,
  memberTrackingBadgeCount = 0,
  notificationsOpen = false,
  onToggleNotifications,
  onOpenProfile,
  onOpenPersonalTracking,
  onOpenPasswordSettings,
  onSignOut,
}: TopBarProps) {
  const [settingsMenuOpen, setSettingsMenuOpen] = useState(false);
  const [openSettingsSection, setOpenSettingsSection] = useState<
    'calendar' | 'themes' | null
  >(null);
  const settingsButtonRef = useRef<HTMLButtonElement | null>(null);
  const settingsDropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!settingsMenuOpen) return;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (
        settingsButtonRef.current?.contains(target) ||
        settingsDropdownRef.current?.contains(target)
      ) {
        return;
      }
      setSettingsMenuOpen(false);
      setOpenSettingsSection(null);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSettingsMenuOpen(false);
        setOpenSettingsSection(null);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [settingsMenuOpen]);

  const navItems: {
    id: AppSection;
    label: string;
    mobileLabel: string;
    icon: typeof CalendarDays;
    badge?: number;
  }[] = !isSignedIn
    ? [
        {
          id: 'calendar',
          label: 'Calendrier',
          mobileLabel: 'Calendrier',
          icon: CalendarDays,
        },
        {
          id: 'sessions',
          label: 'Séances',
          mobileLabel: 'Séances',
          icon: Dumbbell,
        },
      ]
    : isCoach
      ? [
          {
            id: 'calendar',
            label: 'Calendrier',
            mobileLabel: 'Calendrier',
            icon: CalendarDays,
          },
          {
            id: 'sessions',
            label: 'Séances',
            mobileLabel: 'Séances',
            icon: Dumbbell,
          },
          {
            id: 'members',
            label: 'Adhérents',
            mobileLabel: 'Adhérents',
            icon: Users,
          },
          {
            id: 'messages',
            label: 'Messagerie',
            mobileLabel: 'Messages',
            icon: MessageSquare,
            badge:
              unreadMessagesCount > 0 ? unreadMessagesCount : undefined,
          },
          {
            id: 'manage',
            label: 'Gestion',
            mobileLabel: 'Gestion',
            icon: ClipboardList,
          },
          {
            id: 'coaches',
            label: 'Coachs',
            mobileLabel: 'Coachs',
            icon: ShieldCheck,
            badge:
              pendingCoachRequestsCount > 0
                ? pendingCoachRequestsCount
                : undefined,
          },
        ]
      : [
          {
            id: 'calendar',
            label: 'Calendrier',
            mobileLabel: 'Calendrier',
            icon: CalendarDays,
          },
          {
            id: 'sessions',
            label: 'Séances',
            mobileLabel: 'Séances',
            icon: Dumbbell,
          },
          {
            id: 'messages',
            label: 'Messagerie',
            mobileLabel: 'Messages',
            icon: MessageSquare,
            badge:
              unreadMessagesCount > 0 ? unreadMessagesCount : undefined,
          },
          {
            id: 'member-profile',
            label: 'Mon suivi',
            mobileLabel: 'Mon suivi',
            icon: UserCheck,
            badge:
              memberTrackingBadgeCount > 0
                ? memberTrackingBadgeCount
                : undefined,
          },
        ];

  const mobileTabItems = navItems.slice(0, 5);

  const settingsButton = (
    <button
      ref={settingsButtonRef}
      type="button"
      onClick={() => {
        setSettingsMenuOpen((prev) => {
          const next = !prev;
          if (!next) {
            setOpenSettingsSection(null);
          }
          return next;
        });
      }}
      aria-label="Paramètres"
      aria-expanded={settingsMenuOpen}
      aria-haspopup="menu"
      title="Paramètres"
      className={`inline-flex h-11 w-11 items-center justify-center rounded-[12px] transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF] ${
        settingsMenuOpen
          ? 'bg-[#007AFF]/12 text-[#007AFF] dark:bg-[#0A84FF]/20 dark:text-[#0A84FF]'
          : 'text-[#007AFF] hover:bg-black/5 dark:text-[#0A84FF] dark:hover:bg-white/10'
      }`}
    >
      <Settings className="h-[22px] w-[22px] shrink-0" strokeWidth={1.75} aria-hidden="true" />
    </button>
  );

  return (
    <>
      <header className="ios-material sticky top-0 z-30 border-b border-[var(--ios-separator)] pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-[44px] max-w-7xl items-center justify-between gap-3 px-4 sm:h-14 sm:gap-8 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => onNavigate('calendar')}
            className="inline-flex min-h-[44px] min-w-0 items-center text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF] rounded-[12px]"
          >
            <span className="ios-headline text-black dark:text-white whitespace-nowrap">
              GetFitNow Event
            </span>
          </button>

          {navItems.length > 0 && (
            <nav
              aria-label="Navigation principale"
              className="hidden md:flex items-center gap-5 lg:gap-7 text-[15px]"
            >
              {navItems.map((item) => {
                const isActive = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigate(item.id)}
                    className={`relative inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF] rounded-[12px] ${
                      isActive
                        ? 'text-[#007AFF] font-semibold dark:text-[#0A84FF]'
                        : 'text-[var(--ios-label-secondary)] font-normal hover:text-black dark:hover:text-white'
                    }`}
                  >
                    <span>{item.label}</span>
                    {item.badge !== undefined && (
                      <span
                        aria-label={`${item.badge} notification(s)`}
                        className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#FF3B30] px-1.5 text-[11px] font-semibold text-white tabular-nums dark:bg-[#FF453A]"
                      >
                        {item.badge}
                      </span>
                    )}
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#007AFF] dark:bg-[#0A84FF]"
                      />
                    )}
                  </button>
                );
              })}
            </nav>
          )}

          <div className="relative flex items-center gap-1 shrink-0">
            <PWAInstallButton />

            {isSignedIn &&
              (isCoach ? (
                <div className="flex items-center gap-1 shrink-0">
                  {onToggleNotifications && (
                    <button
                      type="button"
                      onClick={onToggleNotifications}
                      aria-expanded={notificationsOpen}
                      aria-label={
                        notificationsOpen
                          ? 'Fermer les notifications'
                          : unreadCoachNotificationsCount > 0
                            ? `${unreadCoachNotificationsCount} notification(s) d’activité adhérent non lue(s)`
                            : 'Ouvrir les notifications d’activité adhérent'
                      }
                      title={
                        notificationsOpen
                          ? 'Fermer les notifications'
                          : 'Ouvrir les notifications'
                      }
                      className={`relative flex h-11 w-11 items-center justify-center rounded-[12px] transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF] ${
                        notificationsOpen
                          ? 'bg-[#007AFF]/12 text-[#007AFF] dark:bg-[#0A84FF]/20 dark:text-[#0A84FF]'
                          : 'text-[#007AFF] hover:bg-black/5 dark:text-[#0A84FF] dark:hover:bg-white/10'
                      }`}
                    >
                      <Bell className="h-[22px] w-[22px]" strokeWidth={1.75} aria-hidden="true" />
                      {unreadCoachNotificationsCount > 0 && (
                        <span className="absolute right-1.5 top-1.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#FF3B30] px-1 text-[11px] font-semibold leading-none text-white tabular-nums dark:bg-[#FF453A]">
                          {unreadCoachNotificationsCount}
                        </span>
                      )}
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-1 shrink-0">
                  {onToggleNotifications && (
                    <button
                      type="button"
                      onClick={onToggleNotifications}
                      aria-expanded={notificationsOpen}
                      aria-label={
                        notificationsOpen
                          ? 'Fermer les notifications'
                          : unreadMemberNotificationsCount > 0
                            ? `${unreadMemberNotificationsCount} notification(s) en attente`
                            : 'Ouvrir les notifications'
                      }
                      title={
                        notificationsOpen
                          ? 'Fermer les notifications'
                          : 'Ouvrir les notifications'
                      }
                      className={`relative flex h-11 w-11 items-center justify-center rounded-[12px] transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF] ${
                        notificationsOpen
                          ? 'bg-[#007AFF]/12 text-[#007AFF] dark:bg-[#0A84FF]/20 dark:text-[#0A84FF]'
                          : 'text-[#007AFF] hover:bg-black/5 dark:text-[#0A84FF] dark:hover:bg-white/10'
                      }`}
                    >
                      <Bell className="h-[22px] w-[22px]" strokeWidth={1.75} aria-hidden="true" />
                      {unreadMemberNotificationsCount > 0 && (
                        <span className="absolute right-1.5 top-1.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#FF3B30] px-1 text-[11px] font-semibold leading-none text-white tabular-nums dark:bg-[#FF453A]">
                          {unreadMemberNotificationsCount}
                        </span>
                      )}
                    </button>
                  )}
                </div>
              ))}

            {settingsButton}

            {settingsMenuOpen && (
              <div
                ref={settingsDropdownRef}
                role="menu"
                aria-label="Menu des paramètres"
                className="ios-material absolute right-0 top-full z-50 mt-2 w-64 rounded-[16px] border border-[var(--ios-separator)] p-1.5 shadow-xl"
              >
                {isSignedIn &&
                  (onOpenProfile ||
                    onOpenPersonalTracking ||
                    onOpenPasswordSettings ||
                    isCoach) && (
                    <div className="mb-1 space-y-0.5 border-b border-[var(--ios-separator)] pb-1">
                      {onOpenProfile && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setSettingsMenuOpen(false);
                            setOpenSettingsSection(null);
                            onOpenProfile();
                          }}
                          className={`flex min-h-[44px] w-full items-center gap-3 rounded-[12px] px-3 text-[15px] font-medium transition-colors cursor-pointer ${
                            (isCoach && activeSection === 'coaches') ||
                            (!isCoach && activeSection === 'member-profile')
                              ? 'bg-[#007AFF]/12 text-[#007AFF] dark:bg-[#0A84FF]/20 dark:text-[#0A84FF]'
                              : 'text-black hover:bg-black/5 dark:text-white dark:hover:bg-white/10'
                          }`}
                        >
                          <UserCheck
                            className="h-5 w-5 shrink-0 text-[#007AFF] dark:text-[#0A84FF]"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          <span>Mon profil</span>
                        </button>
                      )}

                      {isCoach && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setSettingsMenuOpen(false);
                            setOpenSettingsSection(null);
                            onNavigate('coaches');
                          }}
                          className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-[12px] px-3 text-[15px] font-medium transition-colors cursor-pointer md:hidden ${
                            activeSection === 'coaches'
                              ? 'bg-[#007AFF]/12 text-[#007AFF] dark:bg-[#0A84FF]/20 dark:text-[#0A84FF]'
                              : 'text-black hover:bg-black/5 dark:text-white dark:hover:bg-white/10'
                          }`}
                        >
                          <span className="inline-flex items-center gap-3">
                            <ShieldCheck
                              className="h-5 w-5 shrink-0 text-[#007AFF] dark:text-[#0A84FF]"
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                            <span>Espace coachs</span>
                          </span>
                          {pendingCoachRequestsCount > 0 && (
                            <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#FF3B30] px-1.5 text-[11px] font-semibold text-white tabular-nums dark:bg-[#FF453A]">
                              {pendingCoachRequestsCount}
                            </span>
                          )}
                        </button>
                      )}

                      {isCoach && onOpenPersonalTracking && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setSettingsMenuOpen(false);
                            setOpenSettingsSection(null);
                            onOpenPersonalTracking();
                          }}
                          className={`flex min-h-[44px] w-full items-center gap-3 rounded-[12px] px-3 text-[15px] font-medium transition-colors cursor-pointer ${
                            activeSection === 'member-profile'
                              ? 'bg-[#007AFF]/12 text-[#007AFF] dark:bg-[#0A84FF]/20 dark:text-[#0A84FF]'
                              : 'text-black hover:bg-black/5 dark:text-white dark:hover:bg-white/10'
                          }`}
                        >
                          <ClipboardList
                            className="h-5 w-5 shrink-0 text-[#007AFF] dark:text-[#0A84FF]"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          <span>Mon suivi perso</span>
                        </button>
                      )}

                      {onOpenPasswordSettings && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setSettingsMenuOpen(false);
                            setOpenSettingsSection(null);
                            onOpenPasswordSettings();
                          }}
                          className="flex min-h-[44px] w-full items-center gap-3 rounded-[12px] px-3 text-[15px] font-medium text-black transition-colors hover:bg-black/5 dark:text-white dark:hover:bg-white/10 cursor-pointer"
                        >
                          <KeyRound
                            className="h-5 w-5 shrink-0 text-[var(--ios-label-secondary)]"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          <span>Modifier mot de passe</span>
                        </button>
                      )}
                    </div>
                  )}

                <div>
                  <button
                    type="button"
                    onClick={() =>
                      setOpenSettingsSection((prev) =>
                        prev === 'calendar' ? null : 'calendar'
                      )
                    }
                    aria-expanded={openSettingsSection === 'calendar'}
                    className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-[12px] px-3 text-[15px] font-medium text-black transition-colors hover:bg-black/5 dark:text-white dark:hover:bg-white/10 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-3">
                      <CalendarDays
                        className="h-5 w-5 shrink-0 text-[#007AFF] dark:text-[#0A84FF]"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <span>Calendrier</span>
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[var(--ios-label-secondary)] transition-transform duration-150 ${
                        openSettingsSection === 'calendar' ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  {openSettingsSection === 'calendar' && (
                    <div className="mt-1 space-y-0.5 border-t border-[var(--ios-separator)] pt-1 pl-2">
                      <button
                        type="button"
                        role="menuitemradio"
                        aria-checked={calendarViewMode === 'month'}
                        onClick={() => onSelectCalendarViewMode('month')}
                        className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-[12px] px-3 text-[15px] transition-colors cursor-pointer ${
                          calendarViewMode === 'month'
                            ? 'bg-[#007AFF]/12 font-semibold text-[#007AFF] dark:bg-[#0A84FF]/20 dark:text-[#0A84FF]'
                            : 'text-[var(--ios-label-secondary)] hover:bg-black/5 hover:text-black dark:hover:bg-white/10 dark:hover:text-white'
                        }`}
                      >
                        <span>Mois</span>
                        {calendarViewMode === 'month' && (
                          <Check
                            className="h-4 w-4 shrink-0 text-[#007AFF] dark:text-[#0A84FF]"
                            aria-hidden="true"
                          />
                        )}
                      </button>

                      <button
                        type="button"
                        role="menuitemradio"
                        aria-checked={calendarViewMode === 'week'}
                        onClick={() => onSelectCalendarViewMode('week')}
                        className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-[12px] px-3 text-[15px] transition-colors cursor-pointer ${
                          calendarViewMode === 'week'
                            ? 'bg-[#007AFF]/12 font-semibold text-[#007AFF] dark:bg-[#0A84FF]/20 dark:text-[#0A84FF]'
                            : 'text-[var(--ios-label-secondary)] hover:bg-black/5 hover:text-black dark:hover:bg-white/10 dark:hover:text-white'
                        }`}
                      >
                        <span>Semaine</span>
                        {calendarViewMode === 'week' && (
                          <Check
                            className="h-4 w-4 shrink-0 text-[#007AFF] dark:text-[#0A84FF]"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    </div>
                  )}
                </div>

                <div className="mt-1 border-t border-[var(--ios-separator)] pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      setOpenSettingsSection((prev) =>
                        prev === 'themes' ? null : 'themes'
                      )
                    }
                    aria-expanded={openSettingsSection === 'themes'}
                    className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-[12px] px-3 text-[15px] font-medium text-black transition-colors hover:bg-black/5 dark:text-white dark:hover:bg-white/10 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-3">
                      {theme === 'auto' ? (
                        <Sunrise
                          className="h-5 w-5 shrink-0 text-[#FF9500] dark:text-[#FF9F0A]"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      ) : resolvedTheme === 'dark' ? (
                        <Moon
                          className="h-5 w-5 shrink-0 text-[#007AFF] dark:text-[#0A84FF]"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      ) : (
                        <Sun
                          className="h-5 w-5 shrink-0 text-[#FF9500] dark:text-[#FF9F0A]"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      )}
                      <span>Thèmes</span>
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[var(--ios-label-secondary)] transition-transform duration-150 ${
                        openSettingsSection === 'themes' ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  {openSettingsSection === 'themes' && (
                    <div className="mt-1 space-y-0.5 border-t border-[var(--ios-separator)] pt-1 pl-2">
                      <button
                        type="button"
                        role="menuitemradio"
                        aria-checked={theme === 'auto'}
                        onClick={() => onSelectTheme('auto')}
                        className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-[12px] px-3 py-1.5 text-[15px] transition-colors cursor-pointer ${
                          theme === 'auto'
                            ? 'bg-[#007AFF]/12 font-semibold text-[#007AFF] dark:bg-[#0A84FF]/20 dark:text-[#0A84FF]'
                            : 'text-[var(--ios-label-secondary)] hover:bg-black/5 hover:text-black dark:hover:bg-white/10 dark:hover:text-white'
                        }`}
                      >
                        <span className="inline-flex min-w-0 items-center gap-3 text-left">
                          <Sunrise
                            className="h-5 w-5 shrink-0 text-[#FF9500] dark:text-[#FF9F0A]"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          <span className="min-w-0">
                            <span className="block truncate">Automatique</span>
                            <span className="block truncate text-[11px] leading-[13px] text-[var(--ios-label-secondary)]">
                              {solarScheduleLabel
                                ? `Soleil · ${solarScheduleLabel}`
                                : 'Lever & coucher du soleil'}
                            </span>
                          </span>
                        </span>
                        {theme === 'auto' && (
                          <Check
                            className="h-4 w-4 shrink-0 text-[#007AFF] dark:text-[#0A84FF]"
                            aria-hidden="true"
                          />
                        )}
                      </button>

                      <button
                        type="button"
                        role="menuitemradio"
                        aria-checked={theme === 'light'}
                        onClick={() => onSelectTheme('light')}
                        className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-[12px] px-3 text-[15px] transition-colors cursor-pointer ${
                          theme === 'light'
                            ? 'bg-[#007AFF]/12 font-semibold text-[#007AFF] dark:bg-[#0A84FF]/20 dark:text-[#0A84FF]'
                            : 'text-[var(--ios-label-secondary)] hover:bg-black/5 hover:text-black dark:hover:bg-white/10 dark:hover:text-white'
                        }`}
                      >
                        <span className="inline-flex items-center gap-3">
                          <Sun
                            className="h-5 w-5 shrink-0 text-[#FF9500] dark:text-[#FF9F0A]"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          <span>Clair</span>
                        </span>
                        {theme === 'light' && (
                          <Check
                            className="h-4 w-4 shrink-0 text-[#007AFF] dark:text-[#0A84FF]"
                            aria-hidden="true"
                          />
                        )}
                      </button>

                      <button
                        type="button"
                        role="menuitemradio"
                        aria-checked={theme === 'dark'}
                        onClick={() => onSelectTheme('dark')}
                        className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-[12px] px-3 text-[15px] transition-colors cursor-pointer ${
                          theme === 'dark'
                            ? 'bg-[#007AFF]/12 font-semibold text-[#007AFF] dark:bg-[#0A84FF]/20 dark:text-[#0A84FF]'
                            : 'text-[var(--ios-label-secondary)] hover:bg-black/5 hover:text-black dark:hover:bg-white/10 dark:hover:text-white'
                        }`}
                      >
                        <span className="inline-flex items-center gap-3">
                          <Moon
                            className="h-5 w-5 shrink-0 text-[#007AFF] dark:text-[#0A84FF]"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          <span>Sombre</span>
                        </span>
                        {theme === 'dark' && (
                          <Check
                            className="h-4 w-4 shrink-0 text-[#007AFF] dark:text-[#0A84FF]"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    </div>
                  )}
                </div>

                {isSignedIn && onSignOut && (
                  <div className="mt-1 border-t border-[var(--ios-separator)] pt-1">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setSettingsMenuOpen(false);
                        setOpenSettingsSection(null);
                        onSignOut();
                      }}
                      className="flex min-h-[44px] w-full items-center gap-3 rounded-[12px] px-3 text-[15px] font-medium text-[#FF3B30] transition-colors hover:bg-[#FF3B30]/10 dark:text-[#FF453A] dark:hover:bg-[#FF453A]/15 cursor-pointer"
                    >
                      <LogOut className="h-5 w-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                      <span>Déconnexion</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {mobileTabItems.length > 0 && (
        <nav
          aria-label="Navigation mobile"
          className="ios-material fixed bottom-0 inset-x-0 z-40 border-t border-[var(--ios-separator)] pb-[env(safe-area-inset-bottom)] md:hidden"
        >
          <div className="mx-auto flex h-[49px] max-w-lg items-center justify-around px-2">
            {mobileTabItems.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  aria-label={item.label}
                  className={`relative flex min-h-[44px] min-w-[44px] flex-1 flex-col items-center justify-center gap-0.5 rounded-[12px] transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF] ${
                    isActive
                      ? 'text-[#007AFF] dark:text-[#0A84FF]'
                      : 'text-[var(--ios-label-secondary)] hover:text-black dark:hover:text-white'
                  }`}
                >
                  <div className="relative flex items-center justify-center">
                    <MobileNavIcon
                      id={item.id}
                      outlineIcon={item.icon}
                      active={isActive}
                    />
                    {item.badge !== undefined && (
                      <span className="absolute -right-2.5 -top-1 inline-flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-[#FF3B30] px-1 text-[11px] font-semibold leading-none text-white tabular-nums dark:bg-[#FF453A]">
                        {item.badge}
                      </span>
                    )}
                  </div>
                  <span className="ios-caption-2 max-w-full truncate font-medium">
                    {item.mobileLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </>
  );
}
