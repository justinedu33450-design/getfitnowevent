import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  CalendarDays,
  Check,
  ChevronDown,
  ClipboardList,
  Dumbbell,
  Home,
  KeyRound,
  LogOut,
  MessageSquare,
  Moon,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Sunrise,
  User,
  UserCheck,
  Users,
  Zap,
} from 'lucide-react';
import { AppSection } from '../types';
import { PWAInstallButton } from './PWAInstallButton';
import { BrandLockup } from './BrandMark';

/** Minimalist 3 thin slanted horizontal lines menu icon */
function SlantedMenuIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      aria-hidden="true"
      className={className}
    >
      <line x1="4" y1="8.2" x2="20" y2="5.8" />
      <line x1="4" y1="13.2" x2="17" y2="11.2" />
      <line x1="4" y1="18.2" x2="14" y2="16.7" />
    </svg>
  );
}

function getInitials(name?: string | null): string {
  if (!name) return '';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function HeaderAvatar({
  photoUrl,
  displayName,
  isSignedIn,
}: {
  photoUrl?: string | null;
  displayName?: string | null;
  isSignedIn: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const src = typeof photoUrl === 'string' && photoUrl.trim() ? photoUrl.trim() : '';

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (isSignedIn && src && !failed) {
    return (
      <img
        src={src}
        alt={displayName || 'Profil'}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="h-9 w-9 rounded-full object-cover ring-1 ring-[#14181A]/10 dark:ring-[#F2F5F5]/12"
      />
    );
  }

  const initials = isSignedIn ? getInitials(displayName) : '';
  if (initials) {
    return (
      <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#B8ECE4] text-[12px] font-bold text-[#14181A] select-none">
        {initials}
      </span>
    );
  }

  return (
    <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#14181A]/[0.07] text-[#14181A] dark:bg-[#252A2E] dark:text-[#F2F5F5]">
      <User className="h-[18px] w-[18px]" strokeWidth={1.65} aria-hidden="true" />
    </span>
  );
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
  splashEnabled?: boolean;
  onToggleSplashEnabled?: () => void;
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
  userDisplayName,
  userPhotoUrl,
  pendingCoachRequestsCount = 0,
  unreadCoachNotificationsCount = 0,
  unreadMemberNotificationsCount = 0,
  unreadMessagesCount = 0,
  memberTrackingBadgeCount = 0,
  notificationsOpen = false,
  onToggleNotifications,
  onMemberSignIn,
  onCoachLogin,
  onOpenProfile,
  onOpenPersonalTracking,
  onOpenPasswordSettings,
  onSignOut,
  splashEnabled = true,
  onToggleSplashEnabled,
}: TopBarProps) {
  const [settingsMenuOpen, setSettingsMenuOpen] = useState(false);
  const [openSettingsSection, setOpenSettingsSection] = useState<
    'calendar' | 'themes' | null
  >(null);
  const mobileMenuButtonRef = useRef<HTMLButtonElement | null>(null);
  const desktopMenuButtonRef = useRef<HTMLButtonElement | null>(null);
  const mobileDropdownRef = useRef<HTMLDivElement | null>(null);
  const desktopDropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!settingsMenuOpen) return;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (
        mobileMenuButtonRef.current?.contains(target) ||
        desktopMenuButtonRef.current?.contains(target) ||
        mobileDropdownRef.current?.contains(target) ||
        desktopDropdownRef.current?.contains(target)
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
    icon: typeof CalendarDays;
    badge?: number;
  }[] = !isSignedIn
    ? [
        {
          id: 'calendar',
          label: 'Événements',
          icon: CalendarDays,
        },
        {
          id: 'sessions',
          label: 'Séances',
          icon: Dumbbell,
        },
      ]
    : isCoach
      ? [
          {
            id: 'calendar',
            label: 'Événements',
            icon: CalendarDays,
          },
          {
            id: 'sessions',
            label: 'Séances',
            icon: Dumbbell,
          },
          {
            id: 'members',
            label: 'Adhérents',
            icon: Users,
          },
          {
            id: 'messages',
            label: 'Messagerie',
            icon: MessageSquare,
            badge:
              unreadMessagesCount > 0 ? unreadMessagesCount : undefined,
          },
          {
            id: 'manage',
            label: 'Gestion',
            icon: ClipboardList,
          },
          {
            id: 'coaches',
            label: 'Coachs',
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
            label: 'Événements',
            icon: CalendarDays,
          },
          {
            id: 'sessions',
            label: 'Séances',
            icon: Dumbbell,
          },
          {
            id: 'messages',
            label: 'Messagerie',
            icon: MessageSquare,
            badge:
              unreadMessagesCount > 0 ? unreadMessagesCount : undefined,
          },
          {
            id: 'member-profile',
            label: 'Mon suivi',
            icon: UserCheck,
            badge:
              memberTrackingBadgeCount > 0
                ? memberTrackingBadgeCount
                : undefined,
          },
        ];

  const closeMenu = () => {
    setSettingsMenuOpen(false);
    setOpenSettingsSection(null);
  };

  const toggleMenu = () => {
    setSettingsMenuOpen((prev) => {
      const next = !prev;
      if (!next) setOpenSettingsSection(null);
      return next;
    });
  };

  const handleAvatarClick = () => {
    if (isSignedIn) {
      if (onOpenProfile) {
        onOpenProfile();
      } else {
        onNavigate(isCoach ? 'coaches' : 'member-profile');
      }
    } else {
      onMemberSignIn();
    }
  };

  const renderDropdownContent = (align: 'left' | 'right') => (
    <div
      ref={align === 'left' ? mobileDropdownRef : desktopDropdownRef}
      role="menu"
      aria-label="Menu principal et paramètres"
      className={`absolute ${align === 'left' ? 'left-0' : 'right-0'} top-full z-50 mt-2 w-64 overflow-hidden rounded-2xl border border-[#14181A]/[0.08] bg-white shadow-lg shadow-black/[0.08] dark:border-[#F2F5F5]/[0.08] dark:bg-[#252A2E] dark:shadow-black/30`}
    >
      {/* Mobile quick routes that aren't on the 4-icon bottom bar */}
      {isSignedIn && isCoach && (
        <div className="divide-y divide-[#14181A]/[0.06] border-b border-[#14181A]/[0.07] dark:divide-[#F2F5F5]/[0.06] dark:border-[#F2F5F5]/[0.07] md:hidden">
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              closeMenu();
              onNavigate('manage');
            }}
            className={`flex min-h-[48px] w-full items-center gap-3 px-4 py-3 text-[14px] font-medium transition-colors cursor-pointer ${
              activeSection === 'manage'
                ? 'bg-[#B8ECE4]/25 text-[#14181A] dark:bg-[#B8ECE4]/14 dark:text-[#B8ECE4]'
                : 'text-[#14181A] hover:bg-[#14181A]/[0.04] dark:text-[#F2F5F5] dark:hover:bg-[#F2F5F5]/[0.05]'
            }`}
          >
            <ClipboardList
              className="h-[18px] w-[18px] shrink-0 text-[#1F6E65] dark:text-[#B8ECE4]"
              strokeWidth={1.7}
              aria-hidden="true"
            />
            <span>Gestion événements</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              closeMenu();
              onNavigate('messages');
            }}
            className={`flex min-h-[48px] w-full items-center justify-between gap-3 px-4 py-3 text-[14px] font-medium transition-colors cursor-pointer ${
              activeSection === 'messages'
                ? 'bg-[#B8ECE4]/25 text-[#14181A] dark:bg-[#B8ECE4]/14 dark:text-[#B8ECE4]'
                : 'text-[#14181A] hover:bg-[#14181A]/[0.04] dark:text-[#F2F5F5] dark:hover:bg-[#F2F5F5]/[0.05]'
            }`}
          >
            <span className="inline-flex items-center gap-3">
              <MessageSquare
                className="h-[18px] w-[18px] shrink-0 text-[#1F6E65] dark:text-[#B8ECE4]"
                strokeWidth={1.7}
                aria-hidden="true"
              />
              <span>Messagerie</span>
            </span>
            {unreadMessagesCount > 0 && (
              <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#B8ECE4] px-1.5 text-[11px] font-bold text-[#14181A] tabular-nums">
                {unreadMessagesCount}
              </span>
            )}
          </button>
        </div>
      )}

      {!isSignedIn && (
        <div className="divide-y divide-[#14181A]/[0.06] border-b border-[#14181A]/[0.07] dark:divide-[#F2F5F5]/[0.06] dark:border-[#F2F5F5]/[0.07]">
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              closeMenu();
              onMemberSignIn();
            }}
            className="flex min-h-[48px] w-full items-center gap-3 px-4 py-3 text-[14px] font-medium text-[#14181A] transition-colors hover:bg-[#14181A]/[0.04] dark:text-[#F2F5F5] dark:hover:bg-[#F2F5F5]/[0.05] cursor-pointer"
          >
            <UserCheck
              className="h-[18px] w-[18px] shrink-0 text-[#1F6E65] dark:text-[#B8ECE4]"
              strokeWidth={1.7}
              aria-hidden="true"
            />
            <span>Espace adhérent</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              closeMenu();
              onCoachLogin();
            }}
            className="flex min-h-[48px] w-full items-center gap-3 px-4 py-3 text-[14px] font-medium text-[#14181A] transition-colors hover:bg-[#14181A]/[0.04] dark:text-[#F2F5F5] dark:hover:bg-[#F2F5F5]/[0.05] cursor-pointer"
          >
            <ShieldCheck
              className="h-[18px] w-[18px] shrink-0 text-[#1F6E65] dark:text-[#B8ECE4]"
              strokeWidth={1.7}
              aria-hidden="true"
            />
            <span>Espace coach</span>
          </button>
        </div>
      )}

      {isSignedIn &&
        (onOpenProfile || onOpenPersonalTracking || onOpenPasswordSettings || isCoach) && (
          <div className="divide-y divide-[#14181A]/[0.06] border-b border-[#14181A]/[0.07] dark:divide-[#F2F5F5]/[0.06] dark:border-[#F2F5F5]/[0.07]">
            {onOpenProfile && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  closeMenu();
                  onOpenProfile();
                }}
                className={`flex min-h-[48px] w-full items-center gap-3 px-4 py-3 text-[14px] font-medium transition-colors cursor-pointer ${
                  (isCoach && activeSection === 'coaches') ||
                  (!isCoach && activeSection === 'member-profile')
                    ? 'bg-[#B8ECE4]/25 text-[#14181A] dark:bg-[#B8ECE4]/14 dark:text-[#B8ECE4]'
                    : 'text-[#14181A] hover:bg-[#14181A]/[0.04] dark:text-[#F2F5F5] dark:hover:bg-[#F2F5F5]/[0.05]'
                }`}
              >
                <UserCheck
                  className="h-[18px] w-[18px] shrink-0 text-[#1F6E65] dark:text-[#B8ECE4]"
                  strokeWidth={1.7}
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
                  closeMenu();
                  onNavigate('coaches');
                }}
                className={`flex min-h-[48px] w-full items-center justify-between gap-3 px-4 py-3 text-[14px] font-medium transition-colors cursor-pointer ${
                  activeSection === 'coaches'
                    ? 'bg-[#B8ECE4]/25 text-[#14181A] dark:bg-[#B8ECE4]/14 dark:text-[#B8ECE4]'
                    : 'text-[#14181A] hover:bg-[#14181A]/[0.04] dark:text-[#F2F5F5] dark:hover:bg-[#F2F5F5]/[0.05]'
                }`}
              >
                <span className="inline-flex items-center gap-3">
                  <ShieldCheck
                    className="h-[18px] w-[18px] shrink-0 text-[#1F6E65] dark:text-[#B8ECE4]"
                    strokeWidth={1.7}
                    aria-hidden="true"
                  />
                  <span>Équipe Coachs</span>
                </span>
                {pendingCoachRequestsCount > 0 && (
                  <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#B8ECE4] px-1.5 text-[11px] font-bold text-[#14181A] tabular-nums">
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
                  closeMenu();
                  onOpenPersonalTracking();
                }}
                className={`flex min-h-[48px] w-full items-center gap-3 px-4 py-3 text-[14px] font-medium transition-colors cursor-pointer ${
                  activeSection === 'member-profile'
                    ? 'bg-[#B8ECE4]/25 text-[#14181A] dark:bg-[#B8ECE4]/14 dark:text-[#B8ECE4]'
                    : 'text-[#14181A] hover:bg-[#14181A]/[0.04] dark:text-[#F2F5F5] dark:hover:bg-[#F2F5F5]/[0.05]'
                }`}
              >
                <ClipboardList
                  className="h-[18px] w-[18px] shrink-0 text-[#1F6E65] dark:text-[#B8ECE4]"
                  strokeWidth={1.7}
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
                  closeMenu();
                  onOpenPasswordSettings();
                }}
                className="flex min-h-[48px] w-full items-center gap-3 px-4 py-3 text-[14px] font-medium text-[#14181A] transition-colors hover:bg-[#14181A]/[0.04] dark:text-[#F2F5F5] dark:hover:bg-[#F2F5F5]/[0.05] cursor-pointer"
              >
                <KeyRound
                  className="h-[18px] w-[18px] shrink-0 text-[#546062] dark:text-[#7E8A8F]"
                  strokeWidth={1.7}
                  aria-hidden="true"
                />
                <span>Mot de passe</span>
              </button>
            )}
          </div>
        )}

      <div className="border-b border-[#14181A]/[0.07] dark:border-[#F2F5F5]/[0.07]">
        <button
          type="button"
          onClick={() =>
            setOpenSettingsSection((prev) =>
              prev === 'calendar' ? null : 'calendar'
            )
          }
          aria-expanded={openSettingsSection === 'calendar'}
          className="flex min-h-[48px] w-full items-center justify-between gap-2 px-4 py-3 text-[14px] font-medium text-[#14181A] transition-colors hover:bg-[#14181A]/[0.04] dark:text-[#F2F5F5] dark:hover:bg-[#F2F5F5]/[0.05] cursor-pointer"
        >
          <span className="inline-flex items-center gap-3">
            <CalendarDays
              className="h-[18px] w-[18px] shrink-0 text-[#1F6E65] dark:text-[#B8ECE4]"
              strokeWidth={1.7}
              aria-hidden="true"
            />
            <span>Calendrier</span>
          </span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-[#546062] transition-transform duration-150 dark:text-[#7E8A8F] ${
              openSettingsSection === 'calendar' ? 'rotate-180' : ''
            }`}
            strokeWidth={1.7}
            aria-hidden="true"
          />
        </button>

        {openSettingsSection === 'calendar' && (
          <div className="divide-y divide-[#14181A]/[0.06] border-t border-[#14181A]/[0.07] bg-[#F2F5F5]/70 dark:divide-[#F2F5F5]/[0.06] dark:border-[#F2F5F5]/[0.07] dark:bg-[#1E2225]">
            <button
              type="button"
              role="menuitemradio"
              aria-checked={calendarViewMode === 'month'}
              onClick={() => {
                onSelectCalendarViewMode('month');
                onNavigate('calendar');
                closeMenu();
              }}
              className={`flex min-h-[44px] w-full items-center justify-between gap-2 px-5 py-2.5 text-[14px] font-medium transition-colors cursor-pointer ${
                calendarViewMode === 'month'
                  ? 'text-[#1F6E65] dark:text-[#B8ECE4]'
                  : 'text-[#546062] hover:text-[#14181A] dark:text-[#7E8A8F] dark:hover:text-[#F2F5F5]'
              }`}
            >
              <span>Vue Mois</span>
              {calendarViewMode === 'month' && (
                <Check
                  className="h-4 w-4 shrink-0 text-[#1F6E65] dark:text-[#B8ECE4]"
                  strokeWidth={2}
                  aria-hidden="true"
                />
              )}
            </button>

            <button
              type="button"
              role="menuitemradio"
              aria-checked={calendarViewMode === 'week'}
              onClick={() => {
                onSelectCalendarViewMode('week');
                onNavigate('calendar');
                closeMenu();
              }}
              className={`flex min-h-[44px] w-full items-center justify-between gap-2 px-5 py-2.5 text-[14px] font-medium transition-colors cursor-pointer ${
                calendarViewMode === 'week'
                  ? 'text-[#1F6E65] dark:text-[#B8ECE4]'
                  : 'text-[#546062] hover:text-[#14181A] dark:text-[#7E8A8F] dark:hover:text-[#F2F5F5]'
              }`}
            >
              <span>Vue Semaine</span>
              {calendarViewMode === 'week' && (
                <Check
                  className="h-4 w-4 shrink-0 text-[#1F6E65] dark:text-[#B8ECE4]"
                  strokeWidth={2}
                  aria-hidden="true"
                />
              )}
            </button>
          </div>
        )}
      </div>

      <div className="border-b border-[#14181A]/[0.07] dark:border-[#F2F5F5]/[0.07]">
        <button
          type="button"
          onClick={() =>
            setOpenSettingsSection((prev) =>
              prev === 'themes' ? null : 'themes'
            )
          }
          aria-expanded={openSettingsSection === 'themes'}
          className="flex min-h-[48px] w-full items-center justify-between gap-2 px-4 py-3 text-[14px] font-medium text-[#14181A] transition-colors hover:bg-[#14181A]/[0.04] dark:text-[#F2F5F5] dark:hover:bg-[#F2F5F5]/[0.05] cursor-pointer"
        >
          <span className="inline-flex items-center gap-3">
            {theme === 'auto' ? (
              <Sunrise
                className="h-[18px] w-[18px] shrink-0 text-[#B86A00] dark:text-[#F5B951]"
                strokeWidth={1.7}
                aria-hidden="true"
              />
            ) : resolvedTheme === 'dark' ? (
              <Moon
                className="h-[18px] w-[18px] shrink-0 text-[#1F6E65] dark:text-[#B8ECE4]"
                strokeWidth={1.7}
                aria-hidden="true"
              />
            ) : (
              <Sun
                className="h-[18px] w-[18px] shrink-0 text-[#B86A00] dark:text-[#F5B951]"
                strokeWidth={1.7}
                aria-hidden="true"
              />
            )}
            <span>Apparence</span>
          </span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-[#546062] transition-transform duration-150 dark:text-[#7E8A8F] ${
              openSettingsSection === 'themes' ? 'rotate-180' : ''
            }`}
            strokeWidth={1.7}
            aria-hidden="true"
          />
        </button>

        {openSettingsSection === 'themes' && (
          <div className="divide-y divide-[#14181A]/[0.06] border-t border-[#14181A]/[0.07] bg-[#F2F5F5]/70 dark:divide-[#F2F5F5]/[0.06] dark:border-[#F2F5F5]/[0.07] dark:bg-[#1E2225]">
            <button
              type="button"
              role="menuitemradio"
              aria-checked={theme === 'auto'}
              onClick={() => onSelectTheme('auto')}
              className={`flex min-h-[44px] w-full items-center justify-between gap-2 px-5 py-2.5 text-[14px] font-medium transition-colors cursor-pointer ${
                theme === 'auto'
                  ? 'text-[#1F6E65] dark:text-[#B8ECE4]'
                  : 'text-[#546062] hover:text-[#14181A] dark:text-[#7E8A8F] dark:hover:text-[#F2F5F5]'
              }`}
            >
              <span className="inline-flex min-w-0 items-center gap-2.5 text-left">
                <Sunrise
                  className="h-4 w-4 shrink-0 text-[#B86A00] dark:text-[#F5B951]"
                  strokeWidth={1.7}
                  aria-hidden="true"
                />
                <span className="min-w-0">
                  <span className="block truncate">Automatique</span>
                  <span className="block truncate text-[11px] leading-[15px] text-[#546062] dark:text-[#7E8A8F]">
                    {solarScheduleLabel
                      ? `Soleil · ${solarScheduleLabel}`
                      : 'Lever & coucher du soleil'}
                  </span>
                </span>
              </span>
              {theme === 'auto' && (
                <Check
                  className="h-4 w-4 shrink-0 text-[#1F6E65] dark:text-[#B8ECE4]"
                  strokeWidth={2}
                  aria-hidden="true"
                />
              )}
            </button>

            <button
              type="button"
              role="menuitemradio"
              aria-checked={theme === 'light'}
              onClick={() => onSelectTheme('light')}
              className={`flex min-h-[44px] w-full items-center justify-between gap-2 px-5 py-2.5 text-[14px] font-medium transition-colors cursor-pointer ${
                theme === 'light'
                  ? 'text-[#1F6E65] dark:text-[#B8ECE4]'
                  : 'text-[#546062] hover:text-[#14181A] dark:text-[#7E8A8F] dark:hover:text-[#F2F5F5]'
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
                <Sun
                  className="h-4 w-4 shrink-0 text-[#B86A00] dark:text-[#F5B951]"
                  strokeWidth={1.7}
                  aria-hidden="true"
                />
                <span>Clair</span>
              </span>
              {theme === 'light' && (
                <Check
                  className="h-4 w-4 shrink-0 text-[#1F6E65] dark:text-[#B8ECE4]"
                  strokeWidth={2}
                  aria-hidden="true"
                />
              )}
            </button>

            <button
              type="button"
              role="menuitemradio"
              aria-checked={theme === 'dark'}
              onClick={() => onSelectTheme('dark')}
              className={`flex min-h-[44px] w-full items-center justify-between gap-2 px-5 py-2.5 text-[14px] font-medium transition-colors cursor-pointer ${
                theme === 'dark'
                  ? 'text-[#1F6E65] dark:text-[#B8ECE4]'
                  : 'text-[#546062] hover:text-[#14181A] dark:text-[#7E8A8F] dark:hover:text-[#F2F5F5]'
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
                <Moon
                  className="h-4 w-4 shrink-0 text-[#1F6E65] dark:text-[#B8ECE4]"
                  strokeWidth={1.7}
                  aria-hidden="true"
                />
                <span>Sombre</span>
              </span>
              {theme === 'dark' && (
                <Check
                  className="h-4 w-4 shrink-0 text-[#1F6E65] dark:text-[#B8ECE4]"
                  strokeWidth={2}
                  aria-hidden="true"
                />
              )}
            </button>
          </div>
        )}
      </div>

      {onToggleSplashEnabled && (
        <div
          className={
            isSignedIn && onSignOut
              ? 'border-b border-[#14181A]/[0.07] dark:border-[#F2F5F5]/[0.07]'
              : ''
          }
        >
          <button
            type="button"
            role="menuitemcheckbox"
            aria-checked={splashEnabled}
            onClick={onToggleSplashEnabled}
            className="flex min-h-[48px] w-full items-center justify-between gap-2 px-4 py-3 text-[14px] font-medium text-[#14181A] transition-colors hover:bg-[#14181A]/[0.04] dark:text-[#F2F5F5] dark:hover:bg-[#F2F5F5]/[0.05] cursor-pointer"
          >
            <span className="inline-flex min-w-0 items-center gap-3 text-left">
              <Sparkles
                className="h-[18px] w-[18px] shrink-0 text-[#1F6E65] dark:text-[#B8ECE4]"
                strokeWidth={1.7}
                aria-hidden="true"
              />
              <span className="min-w-0">
                <span className="block truncate">Intro animée</span>
                <span className="block truncate text-[11px] leading-[15px] text-[#546062] dark:text-[#7E8A8F]">
                  {splashEnabled ? 'Affichée au lancement' : 'Désactivée au lancement'}
                </span>
              </span>
            </span>
            <span
              aria-hidden="true"
              className={`relative inline-flex h-[22px] w-[40px] shrink-0 items-center rounded-full transition-colors duration-200 ${
                splashEnabled
                  ? 'bg-[#1F6E65] dark:bg-[#B8ECE4]'
                  : 'bg-[#14181A]/15 dark:bg-[#121517]'
              }`}
            >
              <span
                className={`inline-block h-[18px] w-[18px] rounded-full transition-transform duration-200 ${
                  splashEnabled
                    ? 'translate-x-[20px] bg-white dark:bg-[#14181A]'
                    : 'translate-x-[2px] bg-white dark:bg-[#7E8A8F]'
                }`}
              />
            </span>
          </button>
        </div>
      )}

      {isSignedIn && onSignOut && (
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            closeMenu();
            onSignOut();
          }}
          className="flex min-h-[48px] w-full items-center gap-3 px-4 py-3 text-[14px] font-medium text-[#D63638] transition-colors hover:bg-[#D63638]/[0.08] dark:text-[#FF7A75] dark:hover:bg-[#FF7A75]/[0.1] cursor-pointer"
        >
          <LogOut className="h-[18px] w-[18px] shrink-0" strokeWidth={1.7} aria-hidden="true" />
          <span>Déconnexion</span>
        </button>
      )}
    </div>
  );

  const unreadAlertsCount = isCoach
    ? unreadCoachNotificationsCount
    : unreadMemberNotificationsCount;

  // Strictly 4 icon-only tabs for the mobile matte bottom navigation bar
  const mobileBottomItems: {
    key: string;
    label: string;
    icon: typeof Home;
    active: boolean;
    hasBadge?: boolean;
    onClick: () => void;
  }[] = !isSignedIn
    ? [
        {
          key: 'calendar',
          label: 'Événements',
          icon: Home,
          active: activeSection === 'calendar',
          onClick: () => onNavigate('calendar'),
        },
        {
          key: 'sessions',
          label: 'Séances',
          icon: Zap,
          active: activeSection === 'sessions',
          onClick: () => onNavigate('sessions'),
        },
        {
          key: 'member-signin',
          label: 'Espace adhérent',
          icon: User,
          active: activeSection === 'member-profile',
          onClick: onMemberSignIn,
        },
        {
          key: 'coach-signin',
          label: 'Espace coach',
          icon: ShieldCheck,
          active: activeSection === 'manage',
          onClick: onCoachLogin,
        },
      ]
    : isCoach
      ? [
          {
            key: 'calendar',
            label: 'Événements',
            icon: Home,
            active: activeSection === 'calendar',
            onClick: () => onNavigate('calendar'),
          },
          {
            key: 'sessions',
            label: 'Séances',
            icon: Zap,
            active: activeSection === 'sessions',
            onClick: () => onNavigate('sessions'),
          },
          {
            key: 'members',
            label: 'Participants',
            icon: Users,
            active: activeSection === 'members',
            onClick: () => onNavigate('members'),
          },
          {
            key: 'alerts',
            label: 'Alertes',
            icon: Bell,
            active: Boolean(notificationsOpen),
            hasBadge: unreadCoachNotificationsCount > 0,
            onClick: () => {
              if (onToggleNotifications) onToggleNotifications();
              else onNavigate('manage');
            },
          },
        ]
      : [
          {
            key: 'calendar',
            label: 'Événements',
            icon: Home,
            active: activeSection === 'calendar',
            onClick: () => onNavigate('calendar'),
          },
          {
            key: 'sessions',
            label: 'Séances',
            icon: Zap,
            active: activeSection === 'sessions',
            onClick: () => onNavigate('sessions'),
          },
          {
            key: 'messages',
            label: 'Messages',
            icon: MessageSquare,
            active: activeSection === 'messages',
            hasBadge: unreadMessagesCount > 0,
            onClick: () => onNavigate('messages'),
          },
          {
            key: 'member-profile',
            label: 'Profil et suivi',
            icon: User,
            active: activeSection === 'member-profile',
            hasBadge: memberTrackingBadgeCount > 0 || unreadMemberNotificationsCount > 0,
            onClick: () => onNavigate('member-profile'),
          },
        ];

  return (
    <>
      {/* Header: Ultra-minimalist on mobile (3 slanted lines left + avatar right); clean 3-zone bar on desktop */}
      <header className="sticky top-0 z-30 bg-[#F2F5F5] pt-safe dark:bg-[#1E2225] md:border-b md:border-[#14181A]/[0.06] dark:md:border-[#F2F5F5]/[0.06]">
        {/* Mobile Header */}
        <div className="relative flex min-h-[56px] items-center justify-between gap-2 px-4 md:hidden">
          <div className="flex min-w-0 items-center gap-1.5">
            <div className="relative shrink-0">
              <button
                ref={mobileMenuButtonRef}
                type="button"
                onClick={toggleMenu}
                aria-label="Menu"
                aria-expanded={settingsMenuOpen}
                aria-haspopup="menu"
                className="inline-flex h-11 w-11 -ml-1.5 items-center justify-center rounded-full text-[#14181A] transition-colors hover:bg-[#14181A]/[0.06] dark:text-[#F2F5F5] dark:hover:bg-[#F2F5F5]/[0.07] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F6E65] dark:focus-visible:ring-[#B8ECE4]"
              >
                <SlantedMenuIcon className="h-[24px] w-[24px]" />
              </button>
              {settingsMenuOpen && renderDropdownContent('left')}
            </div>

            <button
              type="button"
              onClick={() => onNavigate('calendar')}
              aria-label="Accueil GetFitNow"
              className="inline-flex min-h-[40px] min-w-0 items-center rounded-lg px-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F6E65] dark:focus-visible:ring-[#B8ECE4]"
            >
              <BrandLockup variant="compact" className="min-w-0" />
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <PWAInstallButton />
            <button
              type="button"
              onClick={handleAvatarClick}
              aria-label={isSignedIn ? 'Mon profil' : 'Se connecter'}
              className="relative inline-flex h-11 w-11 items-center justify-center rounded-full transition-transform duration-150 active:scale-[0.95] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F6E65] dark:focus-visible:ring-[#B8ECE4]"
            >
              <HeaderAvatar
                photoUrl={userPhotoUrl}
                displayName={userDisplayName}
                isSignedIn={isSignedIn}
              />
              {isSignedIn && unreadMessagesCount > 0 && isCoach && (
                <span
                  aria-hidden="true"
                  className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-[#B8ECE4] ring-2 ring-[#F2F5F5] dark:ring-[#1E2225]"
                />
              )}
            </button>
          </div>
        </div>

        {/* Desktop Header (3-zone contract) */}
        <div className="mx-auto hidden max-w-6xl items-center justify-between gap-8 px-6 py-2.5 md:flex lg:px-8">
          <button
            type="button"
            onClick={() => onNavigate('calendar')}
            aria-label="Accueil GetFitNow"
            className="inline-flex shrink-0 items-center whitespace-nowrap rounded-lg py-0.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F6E65] dark:focus-visible:ring-[#B8ECE4]"
          >
            <BrandLockup variant="header" />
          </button>

          {navItems.length > 0 && (
            <nav
              aria-label="Navigation principale"
              className="flex items-center gap-6 text-[14px] font-medium"
            >
              {navItems.map((item) => {
                const isActive = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigate(item.id)}
                    className={`relative inline-flex min-h-[40px] items-center gap-1.5 px-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F6E65] dark:focus-visible:ring-[#B8ECE4] rounded-md ${
                      isActive
                        ? 'text-[#1F6E65] font-semibold dark:text-[#B8ECE4]'
                        : 'text-[#546062] hover:text-[#14181A] dark:text-[#7E8A8F] dark:hover:text-[#F2F5F5]'
                    }`}
                  >
                    <span>{item.label}</span>
                    {item.badge !== undefined && (
                      <span
                        aria-label={`${item.badge} notification(s)`}
                        className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#B8ECE4] px-1 text-[11px] font-bold text-[#14181A] tabular-nums"
                      >
                        {item.badge}
                      </span>
                    )}
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#1F6E65] dark:bg-[#B8ECE4]"
                      />
                    )}
                  </button>
                );
              })}
            </nav>
          )}

          <div className="relative flex items-center gap-2 shrink-0">
            <PWAInstallButton />

            {isSignedIn && onToggleNotifications && (
              <button
                type="button"
                onClick={onToggleNotifications}
                aria-expanded={notificationsOpen}
                aria-label={
                  notificationsOpen
                    ? 'Fermer les notifications'
                    : unreadAlertsCount > 0
                      ? `${unreadAlertsCount} notification(s) non lue(s)`
                      : 'Ouvrir les notifications'
                }
                className={`relative flex h-10 w-10 items-center justify-center rounded-full transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F6E65] dark:focus-visible:ring-[#B8ECE4] ${
                  notificationsOpen
                    ? 'bg-[#B8ECE4] text-[#14181A]'
                    : 'text-[#546062] hover:bg-[#14181A]/[0.06] hover:text-[#14181A] dark:text-[#7E8A8F] dark:hover:bg-[#252A2E] dark:hover:text-[#F2F5F5]'
                }`}
              >
                <Bell className="h-[19px] w-[19px]" strokeWidth={1.65} aria-hidden="true" />
                {unreadAlertsCount > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#B8ECE4]"
                  />
                )}
              </button>
            )}

            <button
              ref={desktopMenuButtonRef}
              type="button"
              onClick={toggleMenu}
              aria-label="Paramètres"
              aria-expanded={settingsMenuOpen}
              aria-haspopup="menu"
              className={`inline-flex h-10 w-10 items-center justify-center rounded-full transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F6E65] dark:focus-visible:ring-[#B8ECE4] ${
                settingsMenuOpen
                  ? 'bg-[#B8ECE4] text-[#14181A]'
                  : 'text-[#546062] hover:bg-[#14181A]/[0.06] hover:text-[#14181A] dark:text-[#7E8A8F] dark:hover:bg-[#252A2E] dark:hover:text-[#F2F5F5]'
              }`}
            >
              <Settings className="h-[19px] w-[19px]" strokeWidth={1.65} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={handleAvatarClick}
              aria-label={isSignedIn ? 'Mon profil' : 'Se connecter'}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full transition-transform duration-150 active:scale-[0.95] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F6E65] dark:focus-visible:ring-[#B8ECE4]"
            >
              <HeaderAvatar
                photoUrl={userPhotoUrl}
                displayName={userDisplayName}
                isSignedIn={isSignedIn}
              />
            </button>

            {settingsMenuOpen && renderDropdownContent('right')}
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation Bar — 4 thin wireframe icons, NO text, matte #1E2225 */}
      <nav
        aria-label="Navigation principale mobile"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[#14181A]/[0.07] bg-white pb-[max(0.65rem,env(safe-area-inset-bottom))] dark:border-[#F2F5F5]/[0.06] dark:bg-[#1E2225] md:hidden"
      >
        <div className="mx-auto grid max-w-[440px] grid-cols-4 items-center px-3 pt-2">
          {mobileBottomItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                onClick={item.onClick}
                aria-label={item.label}
                aria-current={item.active ? 'page' : undefined}
                className="relative flex min-h-[48px] min-w-[48px] items-center justify-center rounded-full transition-transform duration-150 active:scale-[0.93] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F6E65] dark:focus-visible:ring-[#B8ECE4]"
              >
                <span
                  className={`relative inline-flex h-10 w-10 items-center justify-center rounded-full transition-colors duration-150 ${
                    item.active
                      ? 'bg-[#B8ECE4] text-[#14181A]'
                      : 'text-[#546062] hover:text-[#14181A] dark:text-[#7E8A8F] dark:hover:text-[#F2F5F5]'
                  }`}
                >
                  <Icon
                    className="h-[21px] w-[21px]"
                    strokeWidth={item.active ? 1.9 : 1.6}
                    aria-hidden="true"
                  />
                  {item.hasBadge && (
                    <span
                      aria-hidden="true"
                      className={`absolute right-1.5 top-1.5 h-2 w-2 rounded-full ${
                        item.active
                          ? 'bg-[#14181A]'
                          : 'bg-[#B8ECE4] ring-2 ring-white dark:ring-[#1E2225]'
                      }`}
                    />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
