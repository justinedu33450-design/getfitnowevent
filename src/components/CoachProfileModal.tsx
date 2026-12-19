import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  CreditCard,
  Plus,
  Save,
  Trash2,
  UserCog,
  X,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { CoachAdminUser, VALIDATION_LIMITS } from '../types';
import { updateMyCoachProfile } from '../services/firestoreService';
import {
  calculateAgeFromBirthDate,
  toLocalDateInputValue,
} from '../utils/dateAndValidation';
import {
  formatCentsForInput,
  getCoachPricingItems,
  parseOptionalEurosInputToCents,
} from '../utils/coachPricingHelpers';
import { PhotoUploadField } from './ProfileAvatar';
import {
  CoachLocationPrefs,
  DEFAULT_COUNTRY,
  getPhoneDialCodeForCountry,
  loadCoachLocationPrefs,
  saveCoachLocationPrefs,
  sortLocationAlphanumeric,
  stripPhoneDialCode,
} from '../utils/locationOptions';

interface LocationDropdownFieldProps {
  id: string;
  label: string;
  value: string;
  placeholder: string;
  emptyListText: string;
  options: string[];
  disabled?: boolean;
  showAddButton: boolean;
  addButtonPlacement?: 'beside' | 'inside';
  addButtonLabel: string;
  onSelect: (value: string) => void;
  onClear: () => void;
  onDeleteOption: (value: string) => void;
  onOpenAddModal: () => void;
}

function LocationDropdownField({
  id,
  label,
  value,
  placeholder,
  emptyListText,
  options,
  disabled = false,
  showAddButton,
  addButtonPlacement = 'beside',
  addButtonLabel,
  onSelect,
  onClear,
  onDeleteOption,
  onOpenAddModal,
}: LocationDropdownFieldProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (disabled && open) {
      setOpen(false);
    }
  }, [disabled, open]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <label
        htmlFor={id}
        className={`block text-[13px] font-semibold ${
          disabled
            ? 'text-[var(--ios-label-tertiary)]'
            : 'text-black dark:text-white'
        }`}
      >
        {label}
      </label>

      <div className="mt-1 flex items-center gap-1.5">
        <button
          id={id}
          type="button"
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={() => {
            if (!disabled) setOpen((prev) => !prev);
          }}
          className={`flex min-h-[44px] min-w-0 flex-1 items-center justify-between gap-2 rounded-[12px] border px-3 text-left text-[15px] transition-colors ${
            disabled
              ? 'cursor-not-allowed border-[var(--ios-separator)] bg-[#F2F2F7]/60 text-[var(--ios-label-tertiary)] dark:bg-[#2C2C2E]/40'
              : 'cursor-pointer border-[var(--ios-separator)] bg-[#F2F2F7] text-black hover:border-[#007AFF]/50 focus:border-[#007AFF] focus:outline-none dark:bg-[#2C2C2E] dark:text-white dark:focus:border-[#0A84FF]'
          }`}
        >
          <span
            className={`truncate ${
              !value
                ? 'text-[var(--ios-label-tertiary)]'
                : ''
            }`}
          >
            {value || placeholder || '\u00A0'}
          </span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 transition-transform duration-150 ${
              open ? 'rotate-180' : ''
            } ${
              disabled
                ? 'text-[var(--ios-label-tertiary)]'
                : 'text-[var(--ios-label-secondary)]'
            }`}
            aria-hidden="true"
          />
        </button>

        {showAddButton && addButtonPlacement === 'beside' && !disabled && (
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onOpenAddModal();
            }}
            title={addButtonLabel}
            aria-label={addButtonLabel}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-[#007AFF]/12 text-[#007AFF] transition-colors hover:bg-[#007AFF]/20 dark:bg-[#0A84FF]/15 dark:text-[#0A84FF] cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {open && !disabled && (
        <div
          role="listbox"
          aria-labelledby={id}
          className="ios-material absolute left-0 right-0 top-full z-40 mt-1.5 max-h-60 overflow-y-auto rounded-[16px] border border-[var(--ios-separator)] p-1.5 shadow-xl"
        >
          {showAddButton && addButtonPlacement === 'inside' && (
            <div className="sticky top-0 z-10 mb-1 border-b border-[var(--ios-separator)] pb-1.5">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenAddModal();
                }}
                className="flex min-h-[40px] w-full items-center gap-2 rounded-[10px] bg-[#007AFF]/12 px-2.5 py-2 text-left text-[13px] font-semibold text-[#007AFF] transition-colors hover:bg-[#007AFF]/20 dark:bg-[#0A84FF]/15 dark:text-[#0A84FF] cursor-pointer"
              >
                <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{addButtonLabel}</span>
              </button>
            </div>
          )}

          {value && (
            <button
              type="button"
              onClick={() => {
                onClear();
                setOpen(false);
              }}
              className="mb-1 flex min-h-[36px] w-full items-center justify-between rounded-[10px] px-2.5 py-1.5 text-left text-[13px] font-medium text-[var(--ios-label-secondary)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <span>— Effacer la sélection —</span>
            </button>
          )}

          {options.length === 0 ? (
            <p className="px-2.5 py-2 text-[13px] text-[var(--ios-label-secondary)]">
              {emptyListText}
            </p>
          ) : (
            <div className="space-y-0.5">
              {options.map((option) => {
                const isSelected = option === value;
                return (
                  <div
                    key={option}
                    className={`flex items-center justify-between gap-1 rounded-[10px] px-1.5 py-1 text-[15px] ${
                      isSelected
                        ? 'bg-[#007AFF]/12 text-[#007AFF] dark:bg-[#0A84FF]/15 dark:text-[#0A84FF]'
                        : 'text-black hover:bg-black/5 dark:text-white dark:hover:bg-white/10'
                    }`}
                  >
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => {
                        onSelect(option);
                        setOpen(false);
                      }}
                      className={`min-w-0 flex-1 truncate px-2 py-1.5 text-left cursor-pointer ${
                        isSelected ? 'font-semibold' : 'font-normal'
                      }`}
                    >
                      {option}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteOption(option);
                      }}
                      title={`Supprimer ${option}`}
                      aria-label={`Supprimer ${option}`}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-[var(--ios-label-secondary)] transition-colors hover:bg-[#FF3B30]/12 hover:text-[#FF3B30] dark:hover:bg-[#FF453A]/15 dark:hover:text-[#FF453A] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface CoachProfileModalProps {
  currentAdminUser: User;
  myAdminRecord: CoachAdminUser | null;
  nowMs?: number;
  initialExpandPricing?: boolean;
  onClose: () => void;
}

export function CoachProfileModal({
  currentAdminUser,
  myAdminRecord,
  nowMs = Date.now(),
  initialExpandPricing = false,
  onClose,
}: CoachProfileModalProps) {
  const [profileName, setProfileName] = useState(
    myAdminRecord?.displayName || currentAdminUser.displayName || ''
  );
  const [profilePhone, setProfilePhone] = useState('');
  const [profileSpecialty, setProfileSpecialty] = useState('');
  const [locationPrefs, setLocationPrefs] = useState<CoachLocationPrefs>(() =>
    loadCoachLocationPrefs(currentAdminUser.uid)
  );
  const [profileCountry, setProfileCountry] = useState<string>(
    () => loadCoachLocationPrefs(currentAdminUser.uid).selectedCountry
  );
  const [profileBirthDate, setProfileBirthDate] = useState<string>(
    () => loadCoachLocationPrefs(currentAdminUser.uid).birthDate || ''
  );
  const [profileCity, setProfileCity] = useState('');
  const [profileRegion, setProfileRegion] = useState('');
  const [addLocationModal, setAddLocationModal] = useState<{
    kind: 'country' | 'city' | 'department';
    value: string;
  } | null>(null);
  const [profileCertifications, setProfileCertifications] = useState('');
  const [profileBio, setProfileBio] = useState('');
  const [profilePhotoUrl, setProfilePhotoUrl] = useState('');
  const [profileGroupSessionPrice, setProfileGroupSessionPrice] = useState('');
  const [profileCustomSessionPrice, setProfileCustomSessionPrice] = useState('');
  const [profileProgram5kmPrice, setProfileProgram5kmPrice] = useState('');
  const [profileProgram10kmPrice, setProfileProgram10kmPrice] = useState('');
  const [profileProgram21kmPrice, setProfileProgram21kmPrice] = useState('');
  const [profileProgram42kmPrice, setProfileProgram42kmPrice] = useState('');
  const [profilePricingNotes, setProfilePricingNotes] = useState('');
  const [coachPricingExpanded, setCoachPricingExpanded] = useState(
    initialExpandPricing
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const todayIso = useMemo(
    () => toLocalDateInputValue(new Date(nowMs)),
    [nowMs]
  );
  const computedCoachAge = useMemo(
    () => calculateAgeFromBirthDate(profileBirthDate, new Date(nowMs)),
    [profileBirthDate, nowMs]
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (addLocationModal) {
          setAddLocationModal(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [addLocationModal, onClose]);

  useEffect(() => {
    const loaded = loadCoachLocationPrefs(currentAdminUser.uid);
    setLocationPrefs(loaded);
    setProfileCountry(loaded.selectedCountry);
    setProfileBirthDate(loaded.birthDate || '');
  }, [currentAdminUser.uid]);

  useEffect(() => {
    saveCoachLocationPrefs(currentAdminUser.uid, {
      ...locationPrefs,
      selectedCountry: profileCountry,
      birthDate: profileBirthDate,
    });
  }, [currentAdminUser.uid, locationPrefs, profileCountry, profileBirthDate]);

  useEffect(() => {
    if (!myAdminRecord) {
      setProfileName(currentAdminUser.displayName || '');
      return;
    }
    setProfileName(
      myAdminRecord.displayName || currentAdminUser.displayName || ''
    );
    setProfilePhone(
      stripPhoneDialCode(
        myAdminRecord.phone || '',
        getPhoneDialCodeForCountry(profileCountry)
      )
    );
    setProfileSpecialty(myAdminRecord.specialty || '');
    const savedCity = myAdminRecord.city || '';
    setProfileCity(savedCity);
    setProfileRegion(savedCity.trim() ? myAdminRecord.region || '' : '');
    setProfileCertifications(myAdminRecord.certifications || '');
    setProfileBio(myAdminRecord.bio || '');
    setProfilePhotoUrl(myAdminRecord.photoUrl || '');
    setProfileGroupSessionPrice(
      formatCentsForInput(myAdminRecord.pricing?.groupSessionPriceCents)
    );
    setProfileCustomSessionPrice(
      formatCentsForInput(myAdminRecord.pricing?.customSessionPriceCents)
    );
    setProfileProgram5kmPrice(
      formatCentsForInput(myAdminRecord.pricing?.program5kmPriceCents)
    );
    setProfileProgram10kmPrice(
      formatCentsForInput(myAdminRecord.pricing?.program10kmPriceCents)
    );
    setProfileProgram21kmPrice(
      formatCentsForInput(myAdminRecord.pricing?.program21kmPriceCents)
    );
    setProfileProgram42kmPrice(
      formatCentsForInput(myAdminRecord.pricing?.program42kmPriceCents)
    );
    setProfilePricingNotes(myAdminRecord.pricing?.pricingNotes || '');
  }, [
    myAdminRecord?.id,
    myAdminRecord?.displayName,
    myAdminRecord?.phone,
    myAdminRecord?.specialty,
    myAdminRecord?.city,
    myAdminRecord?.region,
    myAdminRecord?.certifications,
    myAdminRecord?.bio,
    myAdminRecord?.photoUrl,
    myAdminRecord?.pricing,
    currentAdminUser.displayName,
  ]);

  const FOREIGN_COUNTRY_DEPARTMENT = '999 - Pays étranger';
  const trimmedCountry = profileCountry.trim();
  const trimmedCity = profileCity.trim();
  const phoneDialCode = getPhoneDialCodeForCountry(profileCountry);
  const isCityDisabled = !trimmedCountry;
  const isCountryDifferentFromFrance =
    trimmedCountry.toLowerCase() !== DEFAULT_COUNTRY.toLowerCase();
  const isForeignCountrySelected =
    Boolean(trimmedCountry) && isCountryDifferentFromFrance;
  const isDepartmentDisabled =
    !trimmedCountry || !trimmedCity || isForeignCountrySelected;

  useEffect(() => {
    if (
      isForeignCountrySelected &&
      profileRegion !== FOREIGN_COUNTRY_DEPARTMENT
    ) {
      setProfileRegion(FOREIGN_COUNTRY_DEPARTMENT);
    }
  }, [isForeignCountrySelected, profileRegion]);

  const countryOptions = useMemo(() => {
    const base = [...locationPrefs.countries];
    if (
      trimmedCountry &&
      !base.some((c) => c.toLowerCase() === trimmedCountry.toLowerCase())
    ) {
      base.push(trimmedCountry);
    }
    return sortLocationAlphanumeric(base);
  }, [locationPrefs.countries, trimmedCountry]);

  const cityOptions = useMemo(() => {
    if (!trimmedCountry) return [];
    const base = [...(locationPrefs.citiesByCountry[trimmedCountry] ?? [])];
    if (
      trimmedCity &&
      !base.some((c) => c.toLowerCase() === trimmedCity.toLowerCase())
    ) {
      base.push(trimmedCity);
    }
    return sortLocationAlphanumeric(base);
  }, [locationPrefs.citiesByCountry, trimmedCountry, trimmedCity]);

  const departmentOptions = useMemo(() => {
    if (!trimmedCountry || !trimmedCity || isForeignCountrySelected) return [];
    const base = [
      ...(locationPrefs.departmentsByCountry[trimmedCountry] ?? []),
    ];
    const trimmedDept = profileRegion.trim();
    if (
      trimmedDept &&
      !base.some((d) => d.toLowerCase() === trimmedDept.toLowerCase())
    ) {
      base.push(trimmedDept);
    }
    return base;
  }, [
    locationPrefs.departmentsByCountry,
    trimmedCountry,
    trimmedCity,
    isForeignCountrySelected,
    profileRegion,
  ]);

  const getDefaultDepartmentForCountry = (country: string): string => {
    const clean = country.trim();
    if (!clean) return '';
    return clean.toLowerCase() === DEFAULT_COUNTRY.toLowerCase()
      ? ''
      : FOREIGN_COUNTRY_DEPARTMENT;
  };

  const handleSelectCountry = (nextCountry: string) => {
    if (nextCountry !== profileCountry) {
      setProfileCountry(nextCountry);
      setProfileCity('');
      setProfileRegion(getDefaultDepartmentForCountry(nextCountry));
    }
  };

  const handleClearCountry = () => {
    setProfileCountry('');
    setProfileCity('');
    setProfileRegion('');
  };

  const handleDeleteCountryOption = (countryToDelete: string) => {
    setLocationPrefs((prev) => ({
      ...prev,
      countries: prev.countries.filter((c) => c !== countryToDelete),
    }));
    if (profileCountry === countryToDelete) {
      setProfileCountry('');
      setProfileCity('');
      setProfileRegion('');
    }
  };

  const handleSelectCity = (nextCity: string) => {
    if (nextCity !== profileCity) {
      setProfileCity(nextCity);
      setProfileRegion(
        isForeignCountrySelected ? FOREIGN_COUNTRY_DEPARTMENT : ''
      );
    }
  };

  const handleClearCity = () => {
    setProfileCity('');
    setProfileRegion(
      isForeignCountrySelected ? FOREIGN_COUNTRY_DEPARTMENT : ''
    );
  };

  const handleDeleteCityOption = (cityToDelete: string) => {
    if (!trimmedCountry) return;
    setLocationPrefs((prev) => ({
      ...prev,
      citiesByCountry: {
        ...prev.citiesByCountry,
        [trimmedCountry]: (prev.citiesByCountry[trimmedCountry] ?? []).filter(
          (c) => c !== cityToDelete
        ),
      },
    }));
    if (profileCity === cityToDelete) {
      setProfileCity('');
      setProfileRegion(
        isForeignCountrySelected ? FOREIGN_COUNTRY_DEPARTMENT : ''
      );
    }
  };

  const handleDeleteDepartmentOption = (deptToDelete: string) => {
    if (!trimmedCountry || isForeignCountrySelected) return;
    setLocationPrefs((prev) => ({
      ...prev,
      departmentsByCountry: {
        ...prev.departmentsByCountry,
        [trimmedCountry]: (
          prev.departmentsByCountry[trimmedCountry] ?? []
        ).filter((d) => d !== deptToDelete),
      },
    }));
    if (profileRegion === deptToDelete) {
      setProfileRegion('');
    }
  };

  const handleConfirmAddLocation = () => {
    if (!addLocationModal) return;
    const cleaned = addLocationModal.value
      .trim()
      .slice(0, VALIDATION_LIMITS.CITY_MAX);
    if (!cleaned) return;

    if (addLocationModal.kind === 'country') {
      const existing = locationPrefs.countries.find(
        (c) => c.toLowerCase() === cleaned.toLowerCase()
      );
      const finalValue = existing ?? cleaned;
      if (!existing) {
        setLocationPrefs((prev) => ({
          ...prev,
          countries: sortLocationAlphanumeric([...prev.countries, finalValue]),
        }));
      }
      if (finalValue !== profileCountry) {
        setProfileCountry(finalValue);
        setProfileCity('');
        setProfileRegion(getDefaultDepartmentForCountry(finalValue));
      }
    } else if (addLocationModal.kind === 'city' && trimmedCountry) {
      const currentList = locationPrefs.citiesByCountry[trimmedCountry] ?? [];
      const existing = currentList.find(
        (c) => c.toLowerCase() === cleaned.toLowerCase()
      );
      const finalValue = existing ?? cleaned;
      if (!existing) {
        setLocationPrefs((prev) => ({
          ...prev,
          citiesByCountry: {
            ...prev.citiesByCountry,
            [trimmedCountry]: sortLocationAlphanumeric([
              ...(prev.citiesByCountry[trimmedCountry] ?? []),
              finalValue,
            ]),
          },
        }));
      }
      if (finalValue !== profileCity) {
        setProfileCity(finalValue);
        setProfileRegion(
          isForeignCountrySelected ? FOREIGN_COUNTRY_DEPARTMENT : ''
        );
      }
    } else if (
      addLocationModal.kind === 'department' &&
      trimmedCountry &&
      !isForeignCountrySelected
    ) {
      const currentList =
        locationPrefs.departmentsByCountry[trimmedCountry] ?? [];
      const existing = currentList.find(
        (d) => d.toLowerCase() === cleaned.toLowerCase()
      );
      const finalValue = existing ?? cleaned;
      if (!existing) {
        setLocationPrefs((prev) => ({
          ...prev,
          departmentsByCountry: {
            ...prev.departmentsByCountry,
            [trimmedCountry]: sortLocationAlphanumeric([
              ...(prev.departmentsByCountry[trimmedCountry] ?? []),
              finalValue,
            ]),
          },
        }));
      }
      setProfileRegion(finalValue);
    }

    setAddLocationModal(null);
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setProfileFeedback(null);
    setSavingProfile(true);
    try {
      const pricing = {
        groupSessionPriceCents: parseOptionalEurosInputToCents(
          profileGroupSessionPrice,
          'Séance collective'
        ),
        customSessionPriceCents: parseOptionalEurosInputToCents(
          profileCustomSessionPrice,
          'Séance sur mesure'
        ),
        program5kmPriceCents: parseOptionalEurosInputToCents(
          profileProgram5kmPrice,
          'Programme 5 km'
        ),
        program10kmPriceCents: parseOptionalEurosInputToCents(
          profileProgram10kmPrice,
          'Programme 10 km'
        ),
        program21kmPriceCents: parseOptionalEurosInputToCents(
          profileProgram21kmPrice,
          'Semi-marathon 21 km'
        ),
        program42kmPriceCents: parseOptionalEurosInputToCents(
          profileProgram42kmPrice,
          'Marathon 42 km'
        ),
        pricingNotes: profilePricingNotes
          .trim()
          .slice(0, VALIDATION_LIMITS.PRICING_NOTES_MAX),
      };

      const trimmedPhoneInput = profilePhone.trim();
      const formattedPhone = !trimmedPhoneInput
        ? ''
        : trimmedPhoneInput.startsWith('+') || !phoneDialCode
          ? trimmedPhoneInput
          : `${phoneDialCode} ${trimmedPhoneInput}`;

      await updateMyCoachProfile({
        user: currentAdminUser,
        displayName: profileName,
        phone: formattedPhone,
        specialty: profileSpecialty,
        city: profileCity,
        region: profileRegion,
        certifications: profileCertifications,
        bio: profileBio,
        photoUrl: profilePhotoUrl,
        pricing,
      });
      setProfileFeedback({
        type: 'success',
        text: 'Votre fiche coach et vos tarifs personnalisés ont été enregistrés.',
      });
    } catch (err) {
      setProfileFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Impossible d’enregistrer votre fiche coach.',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="coach-profile-modal-title"
        className="fixed inset-0 z-[70] flex items-end justify-center bg-black/40 p-0 backdrop-blur-md dark:bg-black/70 sm:items-center sm:p-4"
        onClick={onClose}
      >
        <div
          id="coach-profile-modal"
          onClick={(e) => e.stopPropagation()}
          className="relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-[24px] border border-[var(--ios-separator)] bg-white shadow-2xl dark:bg-[#1C1C1E] sm:max-w-2xl sm:rounded-[24px]"
        >
          <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-black/15 dark:bg-white/20 sm:hidden" />
          <div className="flex items-start justify-between gap-3 border-b border-[var(--ios-separator)] px-5 py-4">
            <div className="flex min-w-0 items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#007AFF]/12 text-[#007AFF] dark:bg-[#0A84FF]/15 dark:text-[#0A84FF]">
                <UserCog className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3
                    id="coach-profile-modal-title"
                    className="ios-headline text-black dark:text-white"
                  >
                    Ma fiche de renseignement coach
                  </h3>
                  {getCoachPricingItems(myAdminRecord?.pricing).length > 0 && (
                    <span className="text-[12px] font-semibold text-[#248A3D] dark:text-[#30D158] tabular-nums">
                      · {getCoachPricingItems(myAdminRecord?.pricing).length} tarif
                      {getCoachPricingItems(myAdminRecord?.pricing).length > 1 ? 's' : ''}{' '}
                      configuré{getCoachPricingItems(myAdminRecord?.pricing).length > 1 ? 's' : ''}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 ios-footnote text-[var(--ios-label-secondary)]">
                  Personnalisez votre nom affiché, vos spécialités, coordonnées, présentation et vos propres tarifs.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer la fenêtre du profil coach"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-[#F2F2F7] text-[var(--ios-label-secondary)] hover:text-black dark:bg-[#2C2C2E] dark:hover:text-white cursor-pointer"
            >
              <X className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>

          <div className="overflow-y-auto px-5 py-4">
            <form
              id="coach-profile-sheet-form"
              onSubmit={handleSaveProfile}
              className="space-y-4"
            >
              <PhotoUploadField
                label="Photo de profil du coach"
                name={profileName || currentAdminUser.email || 'Coach'}
                photoUrl={profilePhotoUrl}
                onChange={setProfilePhotoUrl}
                stacked
              />

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="coach-profile-name"
                    className="block text-[13px] font-semibold text-black dark:text-white"
                  >
                    Nom affiché (sur les séances) *
                  </label>
                  <input
                    id="coach-profile-name"
                    type="text"
                    required
                    minLength={VALIDATION_LIMITS.DISPLAY_NAME_MIN}
                    maxLength={VALIDATION_LIMITS.DISPLAY_NAME_MAX}
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    placeholder="Ex. David Frosio"
                    className="mt-1 min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3.5 text-[15px] text-black placeholder:text-[var(--ios-label-tertiary)] focus:border-[#007AFF] focus:outline-none dark:bg-[#2C2C2E] dark:text-white dark:focus:border-[#0A84FF]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="coach-profile-specialty"
                    className="block text-[13px] font-semibold text-black dark:text-white"
                  >
                    Spécialités sportives
                  </label>
                  <input
                    id="coach-profile-specialty"
                    type="text"
                    maxLength={VALIDATION_LIMITS.SPECIALTY_MAX}
                    value={profileSpecialty}
                    onChange={(e) => setProfileSpecialty(e.target.value)}
                    placeholder="Ex. HIIT, Préparation physique, Running"
                    className="mt-1 min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3.5 text-[15px] text-black placeholder:text-[var(--ios-label-tertiary)] focus:border-[#007AFF] focus:outline-none dark:bg-[#2C2C2E] dark:text-white dark:focus:border-[#0A84FF]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="coach-profile-birthdate"
                    className="block text-[13px] font-semibold text-black dark:text-white"
                  >
                    Date de naissance
                  </label>
                  <div className="mt-1 flex items-stretch gap-2">
                    <input
                      id="coach-profile-birthdate"
                      type="date"
                      min="1900-01-01"
                      max={todayIso}
                      value={profileBirthDate}
                      onChange={(e) => setProfileBirthDate(e.target.value)}
                      className="min-h-[44px] min-w-0 flex-1 rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 text-[15px] text-black tabular-nums focus:border-[#007AFF] focus:outline-none dark:bg-[#2C2C2E] dark:text-white dark:focus:border-[#0A84FF]"
                    />
                    <div
                      aria-live="polite"
                      title="Âge calculé automatiquement"
                      className="flex min-h-[44px] shrink-0 items-center rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 text-[13px] font-semibold text-black tabular-nums dark:bg-[#2C2C2E] dark:text-white"
                    >
                      {computedCoachAge !== null ? `${computedCoachAge} ans` : 'Âge : —'}
                    </div>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="coach-profile-phone"
                    className="block text-[13px] font-semibold text-black dark:text-white"
                  >
                    Téléphone professionnel
                  </label>
                  <div className="mt-1 flex min-h-[44px] w-full items-stretch overflow-hidden rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] focus-within:border-[#007AFF] dark:bg-[#2C2C2E] dark:focus-within:border-[#0A84FF]">
                    {phoneDialCode && (
                      <span
                        aria-label={`Indicatif téléphonique ${phoneDialCode}`}
                        className="inline-flex shrink-0 items-center border-r border-[var(--ios-separator)] bg-black/5 dark:bg-white/5 px-3 text-[15px] font-semibold text-[var(--ios-label-secondary)] tabular-nums select-none"
                      >
                        {phoneDialCode}
                      </span>
                    )}
                    <input
                      id="coach-profile-phone"
                      type="tel"
                      maxLength={VALIDATION_LIMITS.PHONE_MAX}
                      value={profilePhone}
                      onChange={(e) => setProfilePhone(e.target.value)}
                      placeholder={
                        isForeignCountrySelected
                          ? 'Numéro de téléphone'
                          : '06 12 34 56 78'
                      }
                      className="min-h-[44px] min-w-0 flex-1 bg-transparent px-3 text-[15px] text-black placeholder:text-[var(--ios-label-tertiary)] tabular-nums focus:outline-none dark:text-white"
                    />
                  </div>
                </div>

                <LocationDropdownField
                  id="coach-profile-country"
                  label="Pays"
                  value={profileCountry}
                  placeholder="Sélectionner un pays"
                  emptyListText="Aucun pays dans la liste."
                  options={countryOptions}
                  showAddButton={true}
                  addButtonPlacement="inside"
                  addButtonLabel="Ajouter un pays"
                  onSelect={handleSelectCountry}
                  onClear={handleClearCountry}
                  onDeleteOption={handleDeleteCountryOption}
                  onOpenAddModal={() =>
                    setAddLocationModal({ kind: 'country', value: '' })
                  }
                />

                <LocationDropdownField
                  id="coach-profile-city"
                  label="Ville"
                  value={profileCity}
                  placeholder={
                    isCityDisabled
                      ? 'Sélectionnez d’abord un pays'
                      : 'Sélectionner une ville'
                  }
                  emptyListText="Aucune ville dans la liste."
                  options={cityOptions}
                  disabled={isCityDisabled}
                  showAddButton={!isCityDisabled}
                  addButtonPlacement="inside"
                  addButtonLabel="Ajouter une ville"
                  onSelect={handleSelectCity}
                  onClear={handleClearCity}
                  onDeleteOption={handleDeleteCityOption}
                  onOpenAddModal={() =>
                    setAddLocationModal({ kind: 'city', value: '' })
                  }
                />

                <LocationDropdownField
                  id="coach-profile-department"
                  label="Département"
                  value={profileRegion}
                  placeholder={
                    isDepartmentDisabled
                      ? 'Sélectionnez pays et ville d’abord'
                      : 'Sélectionner un département'
                  }
                  emptyListText="Aucun département dans la liste."
                  options={departmentOptions}
                  disabled={isDepartmentDisabled}
                  showAddButton={!isDepartmentDisabled}
                  addButtonPlacement="inside"
                  addButtonLabel="Ajouter un département"
                  onSelect={(dept) => setProfileRegion(dept)}
                  onClear={() => setProfileRegion('')}
                  onDeleteOption={handleDeleteDepartmentOption}
                  onOpenAddModal={() =>
                    setAddLocationModal({ kind: 'department', value: '' })
                  }
                />

                <div>
                  <label
                    htmlFor="coach-profile-certifications"
                    className="block text-[13px] font-semibold text-black dark:text-white"
                  >
                    Diplômes & certifications
                  </label>
                  <input
                    id="coach-profile-certifications"
                    type="text"
                    maxLength={VALIDATION_LIMITS.CERTIFICATIONS_MAX}
                    value={profileCertifications}
                    onChange={(e) => setProfileCertifications(e.target.value)}
                    placeholder="Ex. BPJEPS AF, CrossFit Level 1"
                    className="mt-1 min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3.5 text-[15px] text-black placeholder:text-[var(--ios-label-tertiary)] focus:border-[#007AFF] focus:outline-none dark:bg-[#2C2C2E] dark:text-white dark:focus:border-[#0A84FF]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="coach-profile-bio"
                  className="block text-[13px] font-semibold text-black dark:text-white"
                >
                  Présentation & approche pédagogique
                </label>
                <textarea
                  id="coach-profile-bio"
                  rows={2}
                  maxLength={VALIDATION_LIMITS.BIO_MAX}
                  value={profileBio}
                  onChange={(e) => setProfileBio(e.target.value)}
                  placeholder="Décrivez votre parcours, votre méthode d’accompagnement et vos objectifs pour vos groupes..."
                  className="mt-1 w-full rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] p-3 text-[15px] text-black placeholder:text-[var(--ios-label-tertiary)] focus:border-[#007AFF] focus:outline-none dark:bg-[#2C2C2E] dark:text-white dark:focus:border-[#0A84FF]"
                />
              </div>

              {/* Personal Coach Pricing Grid */}
              <div className="rounded-[16px] border border-[var(--ios-separator)] bg-[#F2F2F7] p-4 dark:bg-[#2C2C2E]">
                <div
                  className={`flex items-start justify-between gap-2 ${
                    coachPricingExpanded
                      ? 'border-b border-[var(--ios-separator)] pb-3'
                      : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setCoachPricingExpanded((prev) => !prev)}
                    aria-expanded={coachPricingExpanded}
                    aria-controls="coach-profile-pricing-panel"
                    className="flex flex-1 min-h-[44px] items-start gap-2.5 text-left min-w-0 cursor-pointer"
                  >
                    <CreditCard
                      className="mt-0.5 h-5 w-5 shrink-0 text-[#007AFF] dark:text-[#0A84FF]"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="ios-headline text-black dark:text-white">
                          Mes tarifs proposés (€)
                        </h4>
                        {getCoachPricingItems(myAdminRecord?.pricing).length > 0 && (
                          <span className="text-[12px] font-semibold text-[#248A3D] dark:text-[#30D158] tabular-nums">
                            · {getCoachPricingItems(myAdminRecord?.pricing).length} tarif
                            {getCoachPricingItems(myAdminRecord?.pricing).length > 1 ? 's' : ''}{' '}
                            configuré{getCoachPricingItems(myAdminRecord?.pricing).length > 1 ? 's' : ''}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 ios-footnote text-[var(--ios-label-secondary)]">
                        Définissez vos propres tarifs. Ils seront visibles par les adhérents et préremplis automatiquement lors de la création de vos séances et programmes (laissez vide pour conserver le tarif par défaut).
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCoachPricingExpanded((prev) => !prev)}
                    aria-expanded={coachPricingExpanded}
                    aria-controls="coach-profile-pricing-panel"
                    aria-label={
                      coachPricingExpanded
                        ? 'Replier mes tarifs proposés'
                        : 'Déplier mes tarifs proposés'
                    }
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-white text-[var(--ios-label-secondary)] hover:text-black dark:bg-[#1C1C1E] dark:hover:text-white cursor-pointer"
                  >
                    <ChevronDown
                      className={`h-5 w-5 transition-transform duration-200 ${
                        coachPricingExpanded ? 'rotate-180' : ''
                      }`}
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  </button>
                </div>

                {coachPricingExpanded && (
                  <div id="coach-profile-pricing-panel" className="mt-3.5 space-y-3.5">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      <div>
                        <label
                          htmlFor="coach-price-group"
                          className="block text-[13px] font-semibold text-black dark:text-white"
                        >
                          Séance collective / événement (€)
                        </label>
                        <div className="relative mt-1">
                          <input
                            id="coach-price-group"
                            type="text"
                            inputMode="decimal"
                            value={profileGroupSessionPrice}
                            onChange={(e) => setProfileGroupSessionPrice(e.target.value)}
                            placeholder="Ex. 15"
                            className="min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-white pl-3.5 pr-8 text-[15px] text-black placeholder:text-[var(--ios-label-tertiary)] tabular-nums focus:border-[#007AFF] focus:outline-none dark:bg-[#1C1C1E] dark:text-white dark:focus:border-[#0A84FF]"
                          />
                          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[13px] font-semibold text-[var(--ios-label-secondary)]">
                            €
                          </span>
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="coach-price-custom"
                          className="block text-[13px] font-semibold text-black dark:text-white"
                        >
                          Séance sur mesure / perso (€)
                        </label>
                        <div className="relative mt-1">
                          <input
                            id="coach-price-custom"
                            type="text"
                            inputMode="decimal"
                            value={profileCustomSessionPrice}
                            onChange={(e) => setProfileCustomSessionPrice(e.target.value)}
                            placeholder="Ex. 45"
                            className="min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-white pl-3.5 pr-8 text-[15px] text-black placeholder:text-[var(--ios-label-tertiary)] tabular-nums focus:border-[#007AFF] focus:outline-none dark:bg-[#1C1C1E] dark:text-white dark:focus:border-[#0A84FF]"
                          />
                          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[13px] font-semibold text-[var(--ios-label-secondary)]">
                            €
                          </span>
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="coach-price-5km"
                          className="block text-[13px] font-semibold text-black dark:text-white"
                        >
                          Programme 5 km (€)
                        </label>
                        <div className="relative mt-1">
                          <input
                            id="coach-price-5km"
                            type="text"
                            inputMode="decimal"
                            value={profileProgram5kmPrice}
                            onChange={(e) => setProfileProgram5kmPrice(e.target.value)}
                            placeholder="Défaut : 39 €"
                            className="min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-white pl-3.5 pr-8 text-[15px] text-black placeholder:text-[var(--ios-label-tertiary)] tabular-nums focus:border-[#007AFF] focus:outline-none dark:bg-[#1C1C1E] dark:text-white dark:focus:border-[#0A84FF]"
                          />
                          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[13px] font-semibold text-[var(--ios-label-secondary)]">
                            €
                          </span>
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="coach-price-10km"
                          className="block text-[13px] font-semibold text-black dark:text-white"
                        >
                          Programme 10 km (€)
                        </label>
                        <div className="relative mt-1">
                          <input
                            id="coach-price-10km"
                            type="text"
                            inputMode="decimal"
                            value={profileProgram10kmPrice}
                            onChange={(e) => setProfileProgram10kmPrice(e.target.value)}
                            placeholder="Défaut : 49 €"
                            className="min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-white pl-3.5 pr-8 text-[15px] text-black placeholder:text-[var(--ios-label-tertiary)] tabular-nums focus:border-[#007AFF] focus:outline-none dark:bg-[#1C1C1E] dark:text-white dark:focus:border-[#0A84FF]"
                          />
                          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[13px] font-semibold text-[var(--ios-label-secondary)]">
                            €
                          </span>
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="coach-price-21km"
                          className="block text-[13px] font-semibold text-black dark:text-white"
                        >
                          Semi-marathon 21 km (€)
                        </label>
                        <div className="relative mt-1">
                          <input
                            id="coach-price-21km"
                            type="text"
                            inputMode="decimal"
                            value={profileProgram21kmPrice}
                            onChange={(e) => setProfileProgram21kmPrice(e.target.value)}
                            placeholder="Défaut : 69 €"
                            className="min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-white pl-3.5 pr-8 text-[15px] text-black placeholder:text-[var(--ios-label-tertiary)] tabular-nums focus:border-[#007AFF] focus:outline-none dark:bg-[#1C1C1E] dark:text-white dark:focus:border-[#0A84FF]"
                          />
                          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[13px] font-semibold text-[var(--ios-label-secondary)]">
                            €
                          </span>
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="coach-price-42km"
                          className="block text-[13px] font-semibold text-black dark:text-white"
                        >
                          Marathon 42 km (€)
                        </label>
                        <div className="relative mt-1">
                          <input
                            id="coach-price-42km"
                            type="text"
                            inputMode="decimal"
                            value={profileProgram42kmPrice}
                            onChange={(e) => setProfileProgram42kmPrice(e.target.value)}
                            placeholder="Défaut : 89 €"
                            className="min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-white pl-3.5 pr-8 text-[15px] text-black placeholder:text-[var(--ios-label-tertiary)] tabular-nums focus:border-[#007AFF] focus:outline-none dark:bg-[#1C1C1E] dark:text-white dark:focus:border-[#0A84FF]"
                          />
                          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[13px] font-semibold text-[var(--ios-label-secondary)]">
                            €
                          </span>
                        </div>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="coach-pricing-notes"
                        className="block text-[13px] font-semibold text-black dark:text-white"
                      >
                        Précisions & formules tarifaires (optionnel)
                      </label>
                      <textarea
                        id="coach-pricing-notes"
                        rows={2}
                        maxLength={VALIDATION_LIMITS.PRICING_NOTES_MAX}
                        value={profilePricingNotes}
                        onChange={(e) => setProfilePricingNotes(e.target.value)}
                        placeholder="Ex. Bilan VMA inclus, pack 10 séances dégressif, tarif réduit étudiants..."
                        className="mt-1 w-full rounded-[12px] border border-[var(--ios-separator)] bg-white p-3 text-[13px] text-black placeholder:text-[var(--ios-label-tertiary)] focus:border-[#007AFF] focus:outline-none dark:bg-[#1C1C1E] dark:text-white dark:focus:border-[#0A84FF]"
                      />
                    </div>
                  </div>
                )}
              </div>

              {profileFeedback && (
                <div
                  className={`rounded-[12px] border p-3 text-[13px] ${
                    profileFeedback.type === 'success'
                      ? 'border-[#34C759]/30 bg-[#34C759]/10 text-[#248A3D] dark:border-[#30D158]/35 dark:bg-[#30D158]/15 dark:text-[#30D158]'
                      : 'border-[#FF3B30]/30 bg-[#FF3B30]/10 text-[#D70015] dark:border-[#FF453A]/35 dark:bg-[#FF453A]/15 dark:text-[#FF453A]'
                  }`}
                >
                  {profileFeedback.text}
                </div>
              )}

              <div className="flex flex-col-reverse gap-2.5 pt-1 sm:flex-row sm:items-center sm:justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-[12px] bg-[#F2F2F7] px-4 py-2 text-[15px] font-medium text-black hover:bg-black/10 dark:bg-[#2C2C2E] dark:text-white dark:hover:bg-[#3A3A3C] cursor-pointer"
                >
                  Fermer
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[12px] bg-[#007AFF] px-5 py-2 text-[15px] font-semibold text-white hover:opacity-90 dark:bg-[#0A84FF] disabled:opacity-60 cursor-pointer"
                >
                  <Save className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  {savingProfile ? 'Enregistrement...' : 'Enregistrer ma fiche coach'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>

      {/* Centered Modal to Add a Country / City / Department */}
      {addLocationModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-location-modal-title"
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4 backdrop-blur-md dark:bg-black/70"
          onClick={() => setAddLocationModal(null)}
        >
          <div
            className="w-full max-w-sm rounded-[24px] border border-[var(--ios-separator)] bg-white p-5 shadow-2xl dark:bg-[#1C1C1E]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <h3
                id="add-location-modal-title"
                className="ios-headline text-black dark:text-white"
              >
                {addLocationModal.kind === 'country'
                  ? 'Ajouter un pays'
                  : addLocationModal.kind === 'city'
                    ? 'Ajouter une ville'
                    : 'Ajouter un département'}
              </h3>
              <button
                type="button"
                onClick={() => setAddLocationModal(null)}
                aria-label="Fermer"
                className="inline-flex h-11 w-11 items-center justify-center rounded-[12px] bg-[#F2F2F7] text-[var(--ios-label-secondary)] hover:text-black dark:bg-[#2C2C2E] dark:hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 flex items-center gap-2">
              <input
                type="text"
                autoFocus
                maxLength={VALIDATION_LIMITS.CITY_MAX}
                value={addLocationModal.value}
                onChange={(e) =>
                  setAddLocationModal((prev) =>
                    prev ? { ...prev, value: e.target.value } : null
                  )
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleConfirmAddLocation();
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    e.stopPropagation();
                    setAddLocationModal(null);
                  }
                }}
                placeholder={
                  addLocationModal.kind === 'country'
                    ? 'Nom du pays...'
                    : addLocationModal.kind === 'city'
                      ? 'Nom de la ville...'
                      : 'Nom ou n° du département...'
                }
                aria-label={
                  addLocationModal.kind === 'country'
                    ? 'Nom du nouveau pays'
                    : addLocationModal.kind === 'city'
                      ? 'Nom de la nouvelle ville'
                      : 'Nom du nouveau département'
                }
                className="min-h-[44px] min-w-0 flex-1 rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3.5 text-[15px] text-black placeholder:text-[var(--ios-label-tertiary)] focus:border-[#007AFF] focus:outline-none dark:bg-[#2C2C2E] dark:text-white dark:focus:border-[#0A84FF]"
              />
              <button
                type="button"
                disabled={!addLocationModal.value.trim()}
                onClick={handleConfirmAddLocation}
                aria-label="Valider"
                className="inline-flex h-11 shrink-0 items-center justify-center gap-1 rounded-[12px] bg-[#007AFF] px-3.5 text-[13px] font-semibold text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#0A84FF] cursor-pointer"
              >
                <Check className="h-4 w-4" aria-hidden="true" />
                Valider
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
