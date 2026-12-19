import { FormEvent, useMemo, useState } from 'react';
import { Activity, CheckCircle2, Gauge, Info, X } from 'lucide-react';
import { TrainingProgram, VALIDATION_LIMITS } from '../types';
import {
  submitTrainingProgramVmaTest,
  updateTrainingProgramTargetTime,
} from '../services/firestoreService';
import {
  computeVmaFromTest,
  computeVmaPaceZones,
  formatDurationHMS,
  formatPaceMinPerKm,
  formatPreferredDaysShort,
  getProgramAutoSendConfig,
  paceSecToKmh,
  RUNNING_DISTANCE_TEMPLATES,
} from '../utils/runningProgramGenerator';
import { VmaRacePredictionChart } from './VmaRacePredictionChart';

interface VmaTestModalProps {
  program: TrainingProgram;
  isCoach?: boolean;
  nowMs?: number;
  onClose: () => void;
  onSubmitted?: (vmaKmh: number) => void;
}

export function VmaTestModal({
  program,
  isCoach,
  onClose,
  onSubmitted,
}: VmaTestModalProps) {
  const [inputMode, setInputMode] = useState<'demicooper' | 'direct'>(
    program.vmaTestDistanceMeters > 0 ? 'demicooper' : 'demicooper'
  );
  const [distanceMeters, setDistanceMeters] = useState<number>(
    program.vmaTestDistanceMeters > 0 ? program.vmaTestDistanceMeters : 1200
  );
  const [durationSeconds, setDurationSeconds] = useState<number>(
    program.vmaTestDurationSeconds > 0 ? program.vmaTestDurationSeconds : 360
  );
  const [directVmaKmh, setDirectVmaKmh] = useState<string>(
    program.vmaKmh > 0 ? String(program.vmaKmh) : '12.0'
  );
  const [localTargetSeconds, setLocalTargetSeconds] = useState<number>(
    program.targetTimeSeconds
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const tpl = RUNNING_DISTANCE_TEMPLATES[program.distance];
  const chosenDaysLabel = formatPreferredDaysShort(
    program.preferredDays,
    program.sessionsPerWeek
  );
  const autoSendConfig = getProgramAutoSendConfig(program);

  const computedVma = useMemo(() => {
    if (inputMode === 'direct') {
      const parsed = Number(directVmaKmh.replace(',', '.'));
      if (!Number.isFinite(parsed)) return 0;
      return Math.round(parsed * 10) / 10;
    }
    return computeVmaFromTest(distanceMeters, durationSeconds);
  }, [inputMode, directVmaKmh, distanceMeters, durationSeconds]);

  const isVmaValid =
    computedVma >= VALIDATION_LIMITS.PROGRAM_VMA_MIN_KMH &&
    computedVma <= VALIDATION_LIMITS.PROGRAM_VMA_MAX_KMH;

  const previewZones = useMemo(() => {
    if (!isVmaValid) return null;
    return computeVmaPaceZones(
      computedVma,
      program.distance,
      localTargetSeconds
    );
  }, [isVmaValid, computedVma, program.distance, localTargetSeconds]);

  const hasAccess =
    !program.isPaid ||
    program.paymentStatus === 'paid' ||
    program.paymentStatus === 'free';
  const canEditGoal =
    (Boolean(isCoach) || (hasAccess && program.status !== 'completed'));

  const handleSaveGoalFromChart = async (nextSeconds: number) => {
    const saved = await updateTrainingProgramTargetTime({
      program: {
        ...program,
        targetTimeSeconds: localTargetSeconds,
      },
      targetTimeSeconds: nextSeconds,
      isCoach: Boolean(isCoach),
    });
    setLocalTargetSeconds(saved);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isVmaValid) {
      setError(
        `La VMA doit être comprise entre ${VALIDATION_LIMITS.PROGRAM_VMA_MIN_KMH} et ${VALIDATION_LIMITS.PROGRAM_VMA_MAX_KMH} km/h.`
      );
      return;
    }

    setSaving(true);
    try {
      const savedVma = await submitTrainingProgramVmaTest({
        program: {
          ...program,
          targetTimeSeconds: localTargetSeconds,
        },
        distanceMeters: inputMode === 'demicooper' ? distanceMeters : undefined,
        durationSeconds:
          inputMode === 'demicooper' ? durationSeconds : undefined,
        directVmaKmh: inputMode === 'direct' ? computedVma : undefined,
        isCoach: Boolean(isCoach),
      });
      onSubmitted?.(savedVma);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible d’enregistrer le test VMA.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="vma-test-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 dark:bg-black/75 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-[24px] border border-black/[0.08] bg-white p-5 shadow-2xl dark:border-white/[0.12] dark:bg-[#252A2E] sm:rounded-[24px] sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-black/[0.08] pb-4 dark:border-white/[0.1]">
          <div className="flex items-start gap-3 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-[#1F6E65]/12 text-[#1F6E65] dark:bg-[#B8ECE4]/20 dark:text-[#B8ECE4]">
              <Gauge className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="vma-test-title"
                className="ios-title-3 text-black dark:text-white"
              >
                Test VMA · Effectuable n’importe quel jour
              </h2>
              <p className="mt-0.5 ios-footnote text-black/60 dark:text-white/60 tabular-nums">
                {program.title} · Objectif {tpl.shortLabel} en{' '}
                {formatDurationHMS(localTargetSeconds)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fenêtre du test VMA"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-[#F2F2F7] text-black/70 hover:bg-[#E5E5EA] hover:text-black dark:bg-[#30373B] dark:text-white/80 dark:hover:bg-[#30373B] cursor-pointer"
          >
            <X className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="flex items-start gap-2.5 rounded-[16px] bg-[#1F6E65]/10 p-3.5 ios-footnote text-black dark:bg-[#B8ECE4]/15 dark:text-white">
            <Info className="mt-0.5 h-5 w-5 shrink-0 text-[#1F6E65] dark:text-[#B8ECE4]" aria-hidden="true" />
            <p>
              Seule la séance <strong>Test VMA</strong> peut être effectuée n’importe quel jour.
              Tant que ce test n’est pas validé, l’envoi du programme reste en attente.
              Dès validation, vous recevez immédiatement la <strong>Semaine 1</strong> (jours choisis :{' '}
              <strong>{chosenDaysLabel}</strong>), puis la Semaine 2 le <strong>{autoSendConfig.label}</strong> et ainsi de suite chaque {autoSendConfig.label}.
            </p>
          </div>

          {/* Protocol explainer */}
          <div className="rounded-[16px] bg-[#F2F2F7] p-3.5 ios-footnote text-black/75 dark:bg-[#30373B] dark:text-white/75">
            <p className="font-semibold text-black dark:text-white">
              Protocole Demi-Cooper (6 minutes)
            </p>
            <p className="mt-1 leading-relaxed tabular-nums">
              Après 15 min d’échauffement souple, courez la plus grande distance possible pendant
              6 minutes à allure régulière. Votre VMA calibre automatiquement toutes vos séances
              des {program.durationWeeks || 12} semaines.
            </p>
          </div>

          {/* Mode switch */}
          <div className="grid grid-cols-2 gap-1.5 rounded-[12px] bg-[#F2F2F7] p-1 dark:bg-[#30373B]">
            <button
              type="button"
              onClick={() => setInputMode('demicooper')}
              className={`min-h-[44px] rounded-[10px] px-3 py-2 ios-footnote font-semibold cursor-pointer transition-colors ${
                inputMode === 'demicooper'
                  ? 'bg-white text-black shadow-xs dark:bg-[#252A2E] dark:text-white'
                  : 'text-black/60 hover:text-black dark:text-white/60 dark:hover:text-white'
              }`}
            >
              Calculer depuis distance & durée
            </button>
            <button
              type="button"
              onClick={() => setInputMode('direct')}
              className={`min-h-[44px] rounded-[10px] px-3 py-2 ios-footnote font-semibold cursor-pointer transition-colors ${
                inputMode === 'direct'
                  ? 'bg-white text-black shadow-xs dark:bg-[#252A2E] dark:text-white'
                  : 'text-black/60 hover:text-black dark:text-white/60 dark:hover:text-white'
              }`}
            >
              Saisir la VMA (km/h) directement
            </button>
          </div>

          {inputMode === 'demicooper' ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="vma-distance"
                  className="block text-xs font-semibold text-slate-700 dark:text-[#9BA4A6]"
                >
                  Distance parcourue (mètres) *
                </label>
                <input
                  id="vma-distance"
                  type="number"
                  min={400}
                  max={5000}
                  step={10}
                  required
                  value={distanceMeters}
                  onChange={(e) =>
                    setDistanceMeters(Math.max(0, Math.round(Number(e.target.value) || 0)))
                  }
                  className="mt-1 min-h-[42px] w-full rounded-[10px] border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none dark:border-[#2C3236] dark:bg-[#2C3236] dark:text-[#F2F5F5] dark:focus:border-[#B8ECE4]"
                />
                <span className="text-[11px] text-slate-500 dark:text-[#7E8A8F] tabular-nums">
                  Ex. 1200 m en 6 min = 12.0 km/h · 1500 m = 15.0 km/h
                </span>
              </div>

              <div>
                <label
                  htmlFor="vma-duration"
                  className="block text-xs font-semibold text-slate-700 dark:text-[#9BA4A6]"
                >
                  Durée du test (secondes) *
                </label>
                <input
                  id="vma-duration"
                  type="number"
                  min={180}
                  max={1800}
                  step={30}
                  required
                  value={durationSeconds}
                  onChange={(e) =>
                    setDurationSeconds(Math.max(60, Math.round(Number(e.target.value) || 360)))
                  }
                  className="mt-1 min-h-[42px] w-full rounded-[10px] border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none dark:border-[#2C3236] dark:bg-[#2C3236] dark:text-[#F2F5F5] dark:focus:border-[#B8ECE4]"
                />
                <span className="text-[11px] text-slate-500 dark:text-[#7E8A8F] tabular-nums">
                  360 sec = 6 min (Demi-Cooper standard)
                </span>
              </div>
            </div>
          ) : (
            <div>
              <label
                htmlFor="vma-direct"
                className="block text-xs font-semibold text-slate-700 dark:text-[#9BA4A6]"
              >
                VMA mesurée (km/h) *
              </label>
              <input
                id="vma-direct"
                type="number"
                min={VALIDATION_LIMITS.PROGRAM_VMA_MIN_KMH}
                max={VALIDATION_LIMITS.PROGRAM_VMA_MAX_KMH}
                step="0.1"
                required
                value={directVmaKmh}
                onChange={(e) => setDirectVmaKmh(e.target.value)}
                className="mt-1 min-h-[42px] w-full rounded-[10px] border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none dark:border-[#2C3236] dark:bg-[#2C3236] dark:text-[#F2F5F5] dark:focus:border-[#B8ECE4]"
              />
            </div>
          )}

          {/* Computed Pace Zones Preview */}
          <div className="rounded-[12px] border border-slate-200 bg-white p-4 dark:border-[#2C3236] dark:bg-[#2C3236]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-[#2C3236]">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-emerald-700 dark:text-[#B8ECE4]" aria-hidden="true" />
                <span className="font-display text-sm font-bold text-slate-900 dark:text-[#F2F5F5] tabular-nums">
                  Allures calculées pour les {program.durationWeeks || 12} semaines
                </span>
              </div>
              <span className="text-base font-bold text-emerald-700 dark:text-[#B8ECE4] tabular-nums">
                {isVmaValid ? `VMA ${computedVma.toFixed(1)} km/h` : 'VMA invalide'}
              </span>
            </div>

            {previewZones ? (
              <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {[
                  {
                    label: 'EF Z2 (65–72%)',
                    pace: `${formatPaceMinPerKm(previewZones.efMinSecPerKm)} – ${formatPaceMinPerKm(previewZones.efMaxSecPerKm)}`,
                    sub: 'Footing & sorties longues',
                  },
                  {
                    label: 'Seuil (86%)',
                    pace: formatPaceMinPerKm(previewZones.seuilSecPerKm),
                    sub: `${paceSecToKmh(previewZones.seuilSecPerKm)} km/h`,
                  },
                  {
                    label: `Allure ${tpl.shortLabel}`,
                    pace: formatPaceMinPerKm(
                      program.distance === '5km'
                        ? previewZones.as5SecPerKm
                        : program.distance === '10km'
                          ? previewZones.as10SecPerKm
                          : program.distance === '21km'
                            ? previewZones.as21SecPerKm
                            : previewZones.as42SecPerKm
                    ),
                    sub: `Obj. chrono ${formatPaceMinPerKm(previewZones.targetRacePaceSecPerKm)}`,
                  },
                  {
                    label: 'VMA 100%',
                    pace: formatPaceMinPerKm(previewZones.vma100SecPerKm),
                    sub: `${previewZones.vmaKmh.toFixed(1)} km/h`,
                  },
                ].map((z) => (
                  <div
                    key={z.label}
                    className="rounded-[12px] bg-[#F2F2F7] p-3 dark:bg-[#30373B]"
                  >
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-black/55 dark:text-white/55">
                      {z.label}
                    </p>
                    <p className="mt-0.5 ios-footnote font-bold text-black dark:text-white tabular-nums">
                      {z.pace}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] font-medium text-[#1F6E65] dark:text-[#B8ECE4] tabular-nums">
                      {z.sub}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-3 ios-footnote text-[#FF3B30] dark:text-[#FF453A] tabular-nums">
                Renseignez une valeur produisant une VMA entre 6.0 et 26.0 km/h.
              </p>
            )}
          </div>

          {isVmaValid && (
            <VmaRacePredictionChart
              distance={program.distance}
              targetTimeSeconds={localTargetSeconds}
              vmaKmh={computedVma}
              durationWeeks={program.durationWeeks}
              sessionsPerWeek={program.sessionsPerWeek}
              level={program.level ?? 'regular'}
              isVmaMeasured={true}
              allowSimulateVma={false}
              compact={true}
              canEditTargetTime={canEditGoal}
              onUpdateTargetTime={handleSaveGoalFromChart}
            />
          )}

          {error && (
            <div className="rounded-[12px] bg-[#FF3B30]/10 p-3 ios-footnote font-medium text-[#FF3B30] dark:bg-[#FF453A]/15 dark:text-[#FF453A]">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-black/[0.08] pt-4 dark:border-white/[0.1]">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] rounded-[12px] bg-[#F2F2F7] px-4 py-2 ios-footnote font-semibold text-black hover:bg-[#E5E5EA] dark:bg-[#30373B] dark:text-white dark:hover:bg-[#30373B] cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={saving || !isVmaValid}
              className="inline-flex min-h-[44px] min-w-[44px] items-center gap-1.5 rounded-[12px] bg-[#1F6E65] px-4 py-2 ios-headline text-white hover:opacity-90 dark:bg-[#B8ECE4] dark:text-[#14181A] disabled:opacity-50 cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              {saving
                ? 'Calcul des allures...'
                : 'Valider la VMA & générer les allures'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
