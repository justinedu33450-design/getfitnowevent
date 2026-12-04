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
        className={`block text-xs font-semibold ${
          disabled
            ? 'text-slate-400 dark:text-[#525252]'
            : 'text-slate-700 dark:text-[#A3A3A3]'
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
          className={`flex min-h-[44px] min-w-0 flex-1 items-center justify-between gap-2 rounded-[10px] border px-3 text-left text-sm transition-colors ${
            disabled
              ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 dark:border-[#222222] dark:bg-[#141414] dark:text-[#525252]'
              : 'cursor-pointer border-slate-300 bg-white text-slate-900 hover:border-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#E5E5E5] dark:hover:border-[#3A3A3A] dark:focus:border-[#4ADE80] dark:focus:ring-[#4ADE80]/20'
          }`}
        >
          <span
            className={`truncate ${
              !value
                ? disabled
                  ? 'text-slate-400 dark:text-[#525252]'
                  : 'text-slate-400 dark:text-[#6B6B6B]'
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
                ? 'text-slate-300 dark:text-[#404040]'
                : 'text-slate-400 dark:text-[#8E8E8E]'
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
            className="inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-[10px] border border-emerald-300 bg-emerald-50 text-emerald-700 transition-colors hover:bg-emerald-100 dark:border-[#4ADE80]/40 dark:bg-[#4ADE80]/10 dark:text-[#4ADE80] dark:hover:bg-[#4ADE80]/20 cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {open && !disabled && (
        <div
          role="listbox"
          aria-labelledby={id}
          className="absolute left-0 right-0 top-full z-40 mt-1.5 max-h-60 overflow-y-auto rounded-[12px] border border-slate-200 bg-white p-1.5 shadow-xl dark:border-[#262626] dark:bg-[#1A1A1A]"
        >
          {showAddButton && addButtonPlacement === 'inside' && (
            <div className="sticky top-0 z-10 mb-1 border-b border-slate-100 bg-white pb-1.5 dark:border-[#262626] dark:bg-[#1A1A1A]">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenAddModal();
                }}
                className="flex w-full items-center gap-2 rounded-[8px] bg-emerald-50 px-2.5 py-2 text-left text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 dark:bg-[#4ADE80]/10 dark:text-[#4ADE80] dark:hover:bg-[#4ADE80]/20 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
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
              className="mb-1 flex w-full items-center justify-between rounded-[8px] px-2.5 py-1.5 text-left text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-[#8E8E8E] dark:hover:bg-[#262626] dark:hover:text-[#E5E5E5] cursor-pointer"
            >
              <span>— Effacer la sélection —</span>
            </button>
          )}

          {options.length === 0 ? (
            <p className="px-2.5 py-2 text-xs text-slate-500 dark:text-[#8E8E8E]">
              {emptyListText}
            </p>
          ) : (
            <div className="space-y-0.5">
              {options.map((option) => {
                const isSelected = option === value;
                return (
                  <div
                    key={option}
                    className={`flex items-center justify-between gap-1 rounded-[8px] px-1.5 py-1 text-sm ${
                      isSelected
                        ? 'bg-emerald-50 text-emerald-800 dark:bg-[#4ADE80]/15 dark:text-[#4ADE80]'
                        : 'text-slate-700 hover:bg-slate-100 dark:text-[#E5E5E5] dark:hover:bg-[#242424]'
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
                      className={`min-w-0 flex-1 truncate px-1.5 py-1 text-left cursor-pointer ${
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
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:text-[#737373] dark:hover:bg-rose-950/50 dark:hover:text-rose-400 cursor-pointer"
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
        className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs dark:bg-black/75 sm:items-center sm:p-4"
        onClick={onClose}
      >
        <div
          id="coach-profile-modal"
          onClick={(e) => e.stopPropagation()}
          className="relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-[20px] border border-slate-200 bg-white shadow-2xl dark:border-[#262626] dark:bg-[#161616] sm:max-w-2xl sm:rounded-[20px]"
        >
          <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-[#262626]">
            <div className="flex min-w-0 items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-slate-900 dark:bg-[#4ADE80]/15 text-white dark:text-[#4ADE80]">
                <UserCog className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3
                    id="coach-profile-modal-title"
                    className="font-display text-base font-bold text-slate-900 dark:text-[#E5E5E5]"
                  >
                    Ma fiche de renseignement coach
                  </h3>
                  {getCoachPricingItems(myAdminRecord?.pricing).length > 0 && (
                    <span className="text-[11px] font-semibold text-emerald-700 dark:text-[#4ADE80] tabular-nums">
                      · {getCoachPricingItems(myAdminRecord?.pricing).length} tarif
                      {getCoachPricingItems(myAdminRecord?.pricing).length > 1 ? 's' : ''}{' '}
                      configuré{getCoachPricingItems(myAdminRecord?.pricing).length > 1 ? 's' : ''}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-[#8E8E8E]">
                  Personnalisez votre nom affiché, vos spécialités, coordonnées, présentation et vos propres tarifs.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer la fenêtre du profil coach"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-900 dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#A3A3A3] dark:hover:bg-[#262626] dark:hover:text-[#E5E5E5] cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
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
                    className="block text-xs font-semibold text-slate-700 dark:text-[#A3A3A3]"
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
                    className="mt-1 min-h-[44px] w-full rounded-[10px] border border-slate-300 dark:border-[#262626] bg-white dark:bg-[#1F1F1F] px-3 text-sm text-slate-900 dark:text-[#E5E5E5] placeholder:text-slate-400 dark:placeholder:text-[#525252] focus:border-emerald-600 dark:focus:border-[#4ADE80] focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:focus:ring-[#4ADE80]/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="coach-profile-specialty"
                    className="block text-xs font-semibold text-slate-700 dark:text-[#A3A3A3]"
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
                    className="mt-1 min-h-[44px] w-full rounded-[10px] border border-slate-300 dark:border-[#262626] bg-white dark:bg-[#1F1F1F] px-3 text-sm text-slate-900 dark:text-[#E5E5E5] placeholder:text-slate-400 dark:placeholder:text-[#525252] focus:border-emerald-600 dark:focus:border-[#4ADE80] focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:focus:ring-[#4ADE80]/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="coach-profile-birthdate"
                    className="block text-xs font-semibold text-slate-700 dark:text-[#A3A3A3]"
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
                      className="min-h-[44px] min-w-0 flex-1 rounded-[10px] border border-slate-300 dark:border-[#262626] bg-white dark:bg-[#1F1F1F] px-3 text-sm text-slate-900 dark:text-[#E5E5E5] tabular-nums focus:border-emerald-600 dark:focus:border-[#4ADE80] focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:focus:ring-[#4ADE80]/20"
                    />
                    <div
                      aria-live="polite"
                      title="Âge calculé automatiquement"
                      className="flex min-h-[44px] shrink-0 items-center rounded-[10px] border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 tabular-nums dark:border-[#262626] dark:bg-[#161616] dark:text-[#E5E5E5]"
                    >
                      {computedCoachAge !== null ? `${computedCoachAge} ans` : 'Âge : —'}
                    </div>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="coach-profile-phone"
                    className="block text-xs font-semibold text-slate-700 dark:text-[#A3A3A3]"
                  >
                    Téléphone professionnel
                  </label>
                  <div className="mt-1 flex min-h-[44px] w-full items-stretch overflow-hidden rounded-[10px] border border-slate-300 dark:border-[#262626] bg-white dark:bg-[#1F1F1F] focus-within:border-emerald-600 dark:focus-within:border-[#4ADE80] focus-within:ring-2 focus-within:ring-emerald-600/20 dark:focus-within:ring-[#4ADE80]/20">
                    {phoneDialCode && (
                      <span
                        aria-label={`Indicatif téléphonique ${phoneDialCode}`}
                        className="inline-flex shrink-0 items-center border-r border-slate-200 dark:border-[#262626] bg-slate-50 dark:bg-[#161616] px-3 text-sm font-semibold text-slate-600 dark:text-[#A3A3A3] tabular-nums select-none"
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
                      className="min-h-[44px] min-w-0 flex-1 bg-transparent px-3 text-sm text-slate-900 dark:text-[#E5E5E5] placeholder:text-slate-400 dark:placeholder:text-[#525252] tabular-nums focus:outline-none"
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
                    className="block text-xs font-semibold text-slate-700 dark:text-[#A3A3A3]"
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
                    className="mt-1 min-h-[44px] w-full rounded-[10px] border border-slate-300 dark:border-[#262626] bg-white dark:bg-[#1F1F1F] px-3 text-sm text-slate-900 dark:text-[#E5E5E5] placeholder:text-slate-400 dark:placeholder:text-[#525252] focus:border-emerald-600 dark:focus:border-[#4ADE80] focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:focus:ring-[#4ADE80]/20"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="coach-profile-bio"
                  className="block text-xs font-semibold text-slate-700 dark:text-[#A3A3A3]"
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
                  className="mt-1 w-full rounded-[10px] border border-slate-300 dark:border-[#262626] bg-white dark:bg-[#1F1F1F] p-3 text-sm text-slate-900 dark:text-[#E5E5E5] placeholder:text-slate-400 dark:placeholder:text-[#525252] focus:border-emerald-600 dark:focus:border-[#4ADE80] focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:focus:ring-[#4ADE80]/20"
                />
              </div>

              {/* Personal Coach Pricing Grid */}
              <div className="rounded-[12px] border border-emerald-200/80 bg-emerald-50/40 p-4 dark:border-[#4ADE80]/25 dark:bg-[#1F1F1F]">
                <div
                  className={`flex items-start justify-between gap-2 ${
                    coachPricingExpanded
                      ? 'border-b border-emerald-200/70 pb-2.5 dark:border-[#262626]'
                      : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setCoachPricingExpanded((prev) => !prev)}
                    aria-expanded={coachPricingExpanded}
                    aria-controls="coach-profile-pricing-panel"
                    className="flex flex-1 items-start gap-2 text-left min-w-0 cursor-pointer"
                  >
                    <CreditCard
                      className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-[#4ADE80]"
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-display text-sm font-bold text-slate-900 dark:text-[#E5E5E5]">
                          Mes tarifs proposés (€)
                        </h4>
                        {getCoachPricingItems(myAdminRecord?.pricing).length > 0 && (
                          <span className="text-[11px] font-semibold text-emerald-700 dark:text-[#4ADE80] tabular-nums">
                            · {getCoachPricingItems(myAdminRecord?.pricing).length} tarif
                            {getCoachPricingItems(myAdminRecord?.pricing).length > 1 ? 's' : ''}{' '}
                            configuré{getCoachPricingItems(myAdminRecord?.pricing).length > 1 ? 's' : ''}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-600 dark:text-[#A3A3A3]">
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
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] border border-emerald-200/80 bg-white/70 text-slate-600 hover:bg-white hover:text-slate-900 dark:border-[#262626] dark:bg-[#161616] dark:text-[#8E8E8E] dark:hover:bg-[#262626] dark:hover:text-[#E5E5E5] cursor-pointer"
                  >
                    <ChevronDown
                      className={`h-4 w-4 transition-transform duration-200 ${
                        coachPricingExpanded ? 'rotate-180' : ''
                      }`}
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
                          className="block text-xs font-semibold text-slate-700 dark:text-[#A3A3A3]"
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
                            className="min-h-[42px] w-full rounded-[10px] border border-slate-300 dark:border-[#262626] bg-white dark:bg-[#161616] pl-3 pr-8 text-sm text-slate-900 dark:text-[#E5E5E5] placeholder:text-slate-400 dark:placeholder:text-[#525252] tabular-nums focus:border-emerald-600 dark:focus:border-[#4ADE80] focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:focus:ring-[#4ADE80]/20"
                          />
                          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400 dark:text-[#8E8E8E]">
                            €
                          </span>
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="coach-price-custom"
                          className="block text-xs font-semibold text-slate-700 dark:text-[#A3A3A3]"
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
                            className="min-h-[42px] w-full rounded-[10px] border border-slate-300 dark:border-[#262626] bg-white dark:bg-[#161616] pl-3 pr-8 text-sm text-slate-900 dark:text-[#E5E5E5] placeholder:text-slate-400 dark:placeholder:text-[#525252] tabular-nums focus:border-emerald-600 dark:focus:border-[#4ADE80] focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:focus:ring-[#4ADE80]/20"
                          />
                          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400 dark:text-[#8E8E8E]">
                            €
                          </span>
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="coach-price-5km"
                          className="block text-xs font-semibold text-slate-700 dark:text-[#A3A3A3]"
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
                            className="min-h-[42px] w-full rounded-[10px] border border-slate-300 dark:border-[#262626] bg-white dark:bg-[#161616] pl-3 pr-8 text-sm text-slate-900 dark:text-[#E5E5E5] placeholder:text-slate-400 dark:placeholder:text-[#525252] tabular-nums focus:border-emerald-600 dark:focus:border-[#4ADE80] focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:focus:ring-[#4ADE80]/20"
                          />
                          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400 dark:text-[#8E8E8E]">
                            €
                          </span>
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="coach-price-10km"
                          className="block text-xs font-semibold text-slate-700 dark:text-[#A3A3A3]"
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
                            className="min-h-[42px] w-full rounded-[10px] border border-slate-300 dark:border-[#262626] bg-white dark:bg-[#161616] pl-3 pr-8 text-sm text-slate-900 dark:text-[#E5E5E5] placeholder:text-slate-400 dark:placeholder:text-[#525252] tabular-nums focus:border-emerald-600 dark:focus:border-[#4ADE80] focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:focus:ring-[#4ADE80]/20"
                          />
                          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400 dark:text-[#8E8E8E]">
                            €
                          </span>
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="coach-price-21km"
                          className="block text-xs font-semibold text-slate-700 dark:text-[#A3A3A3]"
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
                            className="min-h-[42px] w-full rounded-[10px] border border-slate-300 dark:border-[#262626] bg-white dark:bg-[#161616] pl-3 pr-8 text-sm text-slate-900 dark:text-[#E5E5E5] placeholder:text-slate-400 dark:placeholder:text-[#525252] tabular-nums focus:border-emerald-600 dark:focus:border-[#4ADE80] focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:focus:ring-[#4ADE80]/20"
                          />
                          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400 dark:text-[#8E8E8E]">
                            €
                          </span>
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="coach-price-42km"
                          className="block text-xs font-semibold text-slate-700 dark:text-[#A3A3A3]"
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
                            className="min-h-[42px] w-full rounded-[10px] border border-slate-300 dark:border-[#262626] bg-white dark:bg-[#161616] pl-3 pr-8 text-sm text-slate-900 dark:text-[#E5E5E5] placeholder:text-slate-400 dark:placeholder:text-[#525252] tabular-nums focus:border-emerald-600 dark:focus:border-[#4ADE80] focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:focus:ring-[#4ADE80]/20"
                          />
                          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400 dark:text-[#8E8E8E]">
                            €
                          </span>
                        </div>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="coach-pricing-notes"
                        className="block text-xs font-semibold text-slate-700 dark:text-[#A3A3A3]"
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
                        className="mt-1 w-full rounded-[10px] border border-slate-300 dark:border-[#262626] bg-white dark:bg-[#161616] p-2.5 text-xs text-slate-900 dark:text-[#E5E5E5] placeholder:text-slate-400 dark:placeholder:text-[#525252] focus:border-emerald-600 dark:focus:border-[#4ADE80] focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:focus:ring-[#4ADE80]/20"
                      />
                    </div>
                  </div>
                )}
              </div>

              {profileFeedback && (
                <div
                  className={`rounded-[10px] border p-3 text-xs ${
                    profileFeedback.type === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-[#4ADE80]/30 dark:bg-[#4ADE80]/10 dark:text-[#E5E5E5]'
                      : 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-200'
                  }`}
                >
                  {profileFeedback.text}
                </div>
              )}

              <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:items-center sm:justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-[10px] border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#E5E5E5] dark:hover:bg-[#262626] cursor-pointer"
                >
                  Fermer
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[10px] bg-emerald-700 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 dark:bg-[#4ADE80] dark:text-[#0A0A0A] dark:hover:bg-[#22C55E] disabled:opacity-60 cursor-pointer"
                >
                  <Save className="h-4 w-4" aria-hidden="true" />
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
          className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/50 dark:bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setAddLocationModal(null)}
        >
          <div
            className="w-full max-w-sm rounded-[16px] border border-slate-200 dark:border-[#262626] bg-white dark:bg-[#161616] p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <h3
                id="add-location-modal-title"
                className="font-display text-base font-bold text-slate-900 dark:text-[#E5E5E5]"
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
                className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-[#8E8E8E] dark:hover:bg-[#1F1F1F] dark:hover:text-[#E5E5E5] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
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
                className="min-h-[42px] min-w-0 flex-1 rounded-[10px] border border-slate-300 dark:border-[#262626] bg-white dark:bg-[#1F1F1F] px-3 text-sm text-slate-900 dark:text-[#E5E5E5] placeholder:text-slate-400 dark:placeholder:text-[#525252] focus:border-emerald-600 dark:focus:border-[#4ADE80] focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:focus:ring-[#4ADE80]/20"
              />
              <button
                type="button"
                disabled={!addLocationModal.value.trim()}
                onClick={handleConfirmAddLocation}
                aria-label="Valider"
                className="inline-flex h-[42px] shrink-0 items-center justify-center gap-1 rounded-[10px] bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#4ADE80] dark:text-[#0A0A0A] dark:hover:bg-[#22C55E] cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Valider
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
