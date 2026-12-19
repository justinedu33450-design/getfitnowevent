import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Compass,
  Gauge,
  Pencil,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  TrendingDown,
} from 'lucide-react';
import {
  ProgramRunnerLevel,
  RunningDistanceKey,
  VALIDATION_LIMITS,
} from '../types';
import {
  computeTargetRacePaceSecPerKm,
  computeVmaGoalPredictionReport,
  estimateRequiredVmaForTarget,
  formatDurationHMS,
  formatPaceMinPerKm,
  RUNNING_DISTANCE_TEMPLATES,
  VmaPredictionVerdict,
} from '../utils/runningProgramGenerator';

interface VmaRacePredictionChartProps {
  distance: RunningDistanceKey;
  targetTimeSeconds: number;
  vmaKmh: number;
  durationWeeks?: number;
  sessionsPerWeek?: number;
  level?: ProgramRunnerLevel;
  isVmaMeasured?: boolean;
  allowSimulateVma?: boolean;
  compact?: boolean;
  canEditTargetTime?: boolean;
  onUpdateTargetTime?: (nextTargetTimeSeconds: number) => Promise<void> | void;
  targetSaveLabel?: string;
}

type ChartMode = 'trajectory' | 'distances';

function formatDeltaSecondsLabel(deltaSeconds: number): string {
  const abs = Math.abs(Math.round(deltaSeconds));
  if (abs < 15) return 'Dans l’objectif';
  const mins = Math.floor(abs / 60);
  const secs = abs % 60;
  const formatted =
    mins > 0
      ? `${mins}m${secs > 0 ? String(secs).padStart(2, '0') : ''}`
      : `${secs}s`;
  return deltaSeconds < 0 ? `${formatted} d’avance` : `+${formatted} au-dessus`;
}

function splitSecondsToHMS(totalSec: number) {
  const clamped = Math.max(0, Math.round(totalSec));
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;
  return { hours, minutes, seconds };
}

function roundTargetPresetSeconds(rawSec: number, stepSec = 15): number {
  const rounded = Math.round(rawSec / stepSec) * stepSec;
  return Math.min(
    VALIDATION_LIMITS.PROGRAM_TARGET_TIME_MAX_SEC,
    Math.max(VALIDATION_LIMITS.PROGRAM_TARGET_TIME_MIN_SEC, rounded)
  );
}

function getVerdictVisual(verdict: VmaPredictionVerdict) {
  switch (verdict) {
    case 'achievable_now':
      return {
        containerClass:
          'border-[#34C759]/30 bg-[#34C759]/10 text-black dark:border-[#30D158]/35 dark:bg-[#30D158]/15 dark:text-white',
        badgeTextClass: 'text-[#248A3D] dark:text-[#30D158]',
        strokeColor: '#34C759',
        Icon: CheckCircle2,
      };
    case 'achievable_with_plan':
      return {
        containerClass:
          'border-[#007AFF]/30 bg-[#007AFF]/10 text-black dark:border-[#0A84FF]/35 dark:bg-[#0A84FF]/15 dark:text-white',
        badgeTextClass: 'text-[#007AFF] dark:text-[#0A84FF]',
        strokeColor: '#007AFF',
        Icon: TrendingDown,
      };
    case 'ambitious':
      return {
        containerClass:
          'border-[#FF9500]/30 bg-[#FF9500]/10 text-black dark:border-[#FF9F0A]/35 dark:bg-[#FF9F0A]/15 dark:text-white',
        badgeTextClass: 'text-[#C93400] dark:text-[#FF9F0A]',
        strokeColor: '#FF9500',
        Icon: Compass,
      };
    case 'unrealistic':
      return {
        containerClass:
          'border-[#FF3B30]/30 bg-[#FF3B30]/10 text-black dark:border-[#FF453A]/35 dark:bg-[#FF453A]/15 dark:text-white',
        badgeTextClass: 'text-[#D70015] dark:text-[#FF6961]',
        strokeColor: '#FF3B30',
        Icon: AlertTriangle,
      };
  }
}

export function VmaRacePredictionChart({
  distance,
  targetTimeSeconds,
  vmaKmh,
  durationWeeks,
  sessionsPerWeek,
  level = 'regular',
  isVmaMeasured = true,
  allowSimulateVma = true,
  compact = false,
  canEditTargetTime = false,
  onUpdateTargetTime,
  targetSaveLabel,
}: VmaRacePredictionChartProps) {
  const hasBaselineVma =
    Number.isFinite(vmaKmh) &&
    vmaKmh >= VALIDATION_LIMITS.PROGRAM_VMA_MIN_KMH &&
    vmaKmh <= VALIDATION_LIMITS.PROGRAM_VMA_MAX_KMH;

  const fallbackDefaultVma = useMemo(() => {
    const req = estimateRequiredVmaForTarget(distance, targetTimeSeconds);
    return Math.min(20, Math.max(10, Math.round(req * 10) / 10));
  }, [distance, targetTimeSeconds]);

  const baseVma = hasBaselineVma
    ? Math.round(vmaKmh * 10) / 10
    : fallbackDefaultVma;

  const [chartMode, setChartMode] = useState<ChartMode>('trajectory');
  const [simulatorOpen, setSimulatorOpen] = useState(!hasBaselineVma);
  const [simulatedVma, setSimulatedVma] = useState<number | null>(null);
  const [selectedWeekIndex, setSelectedWeekIndex] = useState<number | null>(null);

  // Target goal adjustment state
  const canAdjustGoal = Boolean(canEditTargetTime && onUpdateTargetTime);
  const [goalEditorOpen, setGoalEditorOpen] = useState(false);
  const initialHMS = useMemo(
    () => splitSecondsToHMS(targetTimeSeconds),
    [targetTimeSeconds]
  );
  const [draftHours, setDraftHours] = useState(initialHMS.hours);
  const [draftMinutes, setDraftMinutes] = useState(initialHMS.minutes);
  const [draftSeconds, setDraftSeconds] = useState(initialHMS.seconds);
  const [savingTarget, setSavingTarget] = useState(false);
  const [targetFeedback, setTargetFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!hasBaselineVma) {
      setSimulatorOpen(true);
    }
  }, [hasBaselineVma]);

  useEffect(() => {
    if (!goalEditorOpen) {
      const hms = splitSecondsToHMS(targetTimeSeconds);
      setDraftHours(hms.hours);
      setDraftMinutes(hms.minutes);
      setDraftSeconds(hms.seconds);
    }
  }, [targetTimeSeconds, goalEditorOpen]);

  const draftTotalSeconds =
    draftHours * 3600 + draftMinutes * 60 + draftSeconds;
  const isDraftValid =
    draftTotalSeconds >= VALIDATION_LIMITS.PROGRAM_TARGET_TIME_MIN_SEC &&
    draftTotalSeconds <= VALIDATION_LIMITS.PROGRAM_TARGET_TIME_MAX_SEC;

  const effectiveTargetSeconds =
    goalEditorOpen && isDraftValid ? draftTotalSeconds : targetTimeSeconds;

  const effectiveVma =
    simulatedVma !== null
      ? simulatedVma
      : hasBaselineVma
        ? baseVma
        : fallbackDefaultVma;
  const isSimulating = !isVmaMeasured || simulatedVma !== null || !hasBaselineVma;

  const report = useMemo(
    () =>
      computeVmaGoalPredictionReport({
        vmaKmh: effectiveVma,
        distance,
        targetTimeSeconds: effectiveTargetSeconds,
        durationWeeks,
        sessionsPerWeek,
        level,
      }),
    [
      effectiveVma,
      distance,
      effectiveTargetSeconds,
      durationWeeks,
      sessionsPerWeek,
      level,
    ]
  );

  // Achievable preset suggestions computed from current/simulated VMA trajectory
  const targetPresets = useMemo(() => {
    const recommendedSec = roundTargetPresetSeconds(
      report.recommendedTargetSeconds,
      15
    );
    const optimisticSec = roundTargetPresetSeconds(
      report.optimisticEndSeconds,
      15
    );
    const conservativeSec = roundTargetPresetSeconds(
      report.conservativeEndSeconds,
      15
    );

    const items: Array<{
      id: string;
      label: string;
      seconds: number;
      hint: string;
    }> = [
      {
        id: 'recommended',
        label: `Conseillé · ${formatDurationHMS(recommendedSec)}`,
        seconds: recommendedSec,
        hint: 'Fin de cycle réaliste',
      },
    ];

    if (Math.abs(optimisticSec - recommendedSec) >= 20) {
      items.push({
        id: 'optimistic',
        label: `Ambitieux réaliste · ${formatDurationHMS(optimisticSec)}`,
        seconds: optimisticSec,
        hint: 'Avec régularité optimale',
      });
    }

    if (Math.abs(conservativeSec - recommendedSec) >= 20) {
      items.push({
        id: 'conservative',
        label: `Confortable · ${formatDurationHMS(conservativeSec)}`,
        seconds: conservativeSec,
        hint: 'Marge de sécurité',
      });
    }

    return items;
  }, [
    report.recommendedTargetSeconds,
    report.optimisticEndSeconds,
    report.conservativeEndSeconds,
  ]);

  const applyPresetToDraft = (sec: number) => {
    const hms = splitSecondsToHMS(sec);
    setDraftHours(hms.hours);
    setDraftMinutes(hms.minutes);
    setDraftSeconds(hms.seconds);
    setTargetFeedback(null);
  };

  const handleOpenGoalEditor = (prefillSeconds?: number) => {
    const seed = prefillSeconds ?? targetTimeSeconds;
    const hms = splitSecondsToHMS(seed);
    setDraftHours(hms.hours);
    setDraftMinutes(hms.minutes);
    setDraftSeconds(hms.seconds);
    setTargetFeedback(null);
    setGoalEditorOpen(true);
  };

  const handleSaveTargetTime = async (overrideSeconds?: number) => {
    if (!onUpdateTargetTime) return;
    const nextSeconds = overrideSeconds ?? draftTotalSeconds;
    if (
      nextSeconds < VALIDATION_LIMITS.PROGRAM_TARGET_TIME_MIN_SEC ||
      nextSeconds > VALIDATION_LIMITS.PROGRAM_TARGET_TIME_MAX_SEC
    ) {
      setTargetFeedback({
        type: 'error',
        text: 'L’objectif doit être compris entre 10 min et 10 h.',
      });
      return;
    }

    setSavingTarget(true);
    setTargetFeedback(null);
    try {
      await onUpdateTargetTime(nextSeconds);
      const hms = splitSecondsToHMS(nextSeconds);
      setDraftHours(hms.hours);
      setDraftMinutes(hms.minutes);
      setDraftSeconds(hms.seconds);
      setGoalEditorOpen(false);
      setTargetFeedback({
        type: 'success',
        text: `Objectif mis à jour : ${formatDurationHMS(nextSeconds)} (${formatPaceMinPerKm(computeTargetRacePaceSecPerKm(distance, nextSeconds))}).`,
      });
    } catch (err) {
      setTargetFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Impossible de modifier l’objectif chrono.',
      });
    } finally {
      setSavingTarget(false);
    }
  };

  const visual = getVerdictVisual(report.verdict);
  const VerdictIcon = visual.Icon;
  const tpl = RUNNING_DISTANCE_TEMPLATES[distance];
  const recommendedTargetSec =
    targetPresets[0]?.seconds ?? report.recommendedTargetSeconds;

  // Geometry for Trajectory SVG Chart
  const chartGeom = useMemo(() => {
    const width = 620;
    const height = compact ? 210 : 240;
    const padLeft = 58;
    const padRight = 22;
    const padTop = 18;
    const padBottom = 32;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    const allSeconds = [
      report.targetTimeSeconds,
      ...report.weeklyCurve.flatMap((p) => [
        p.conservativeSeconds,
        p.optimisticSeconds,
        p.predictedSeconds,
      ]),
    ];
    const rawMin = Math.min(...allSeconds);
    const rawMax = Math.max(...allSeconds);
    const span = Math.max(60, rawMax - rawMin);
    const yMin = Math.max(60, rawMin - span * 0.14);
    const yMax = rawMax + span * 0.14;
    const ySpan = Math.max(60, yMax - yMin);

    const xForIndex = (idx: number) => {
      const denom = Math.max(1, report.weeklyCurve.length - 1);
      return padLeft + (idx / denom) * plotW;
    };
    // Lower seconds (faster) sits lower visually so approaching/crossing below target line reads immediately
    const yForSeconds = (sec: number) =>
      padTop + ((yMax - sec) / ySpan) * plotH;

    const points = report.weeklyCurve.map((pt, idx) => ({
      ...pt,
      x: xForIndex(idx),
      y: yForSeconds(pt.predictedSeconds),
      yOpt: yForSeconds(pt.optimisticSeconds),
      yCons: yForSeconds(pt.conservativeSeconds),
    }));

    const linePath = points
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');

    const areaPointsUpper = points.map(
      (p) => `${p.x.toFixed(1)},${p.yCons.toFixed(1)}`
    );
    const areaPointsLower = [...points]
      .reverse()
      .map((p) => `${p.x.toFixed(1)},${p.yOpt.toFixed(1)}`);
    const bandPolygon = [...areaPointsUpper, ...areaPointsLower].join(' ');

    const targetY = yForSeconds(report.targetTimeSeconds);

    const tickCount = 4;
    const yTicks = Array.from({ length: tickCount + 1 }, (_, i) => {
      const sec = Math.round(yMin + (i / tickCount) * ySpan);
      return { sec, y: yForSeconds(sec), label: formatDurationHMS(sec) };
    });

    const stepX = points.length > 10 ? 2 : 1;

    return {
      width,
      height,
      padLeft,
      padRight,
      padTop,
      padBottom,
      plotW,
      plotH,
      points,
      linePath,
      bandPolygon,
      targetY,
      yTicks,
      stepX,
    };
  }, [report, compact]);

  const activePoint =
    selectedWeekIndex !== null
      ? chartGeom.points[selectedWeekIndex] ??
        chartGeom.points[chartGeom.points.length - 1]
      : chartGeom.points[chartGeom.points.length - 1];

  const isNeedsReview =
    report.verdict === 'ambitious' || report.verdict === 'unrealistic';

  return (
    <div className="rounded-[16px] border border-[var(--ios-separator)] bg-white p-4 sm:p-5 dark:bg-[#1C1C1E] space-y-3.5">
      {/* Header + View Switch */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Gauge
              className="h-4 w-4 shrink-0 text-[#007AFF] dark:text-[#0A84FF]"
              aria-hidden="true"
            />
            <h4 className="ios-headline text-black dark:text-white">
              Prédictions de temps &amp; faisabilité ({tpl.shortLabel})
            </h4>
          </div>
          <p className="mt-0.5 text-[13px] text-[rgba(60,60,67,0.6)] dark:text-[rgba(235,235,245,0.6)] tabular-nums">
            {isSimulating
              ? `Simulation sur VMA ${effectiveVma.toFixed(1)} km/h · Cycle ${report.durationWeeks} sem.`
              : `Basé sur Test VMA ${effectiveVma.toFixed(1)} km/h · Cycle ${report.durationWeeks} sem.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <div
            role="group"
            aria-label="Mode du graphique de prédiction VMA"
            className="inline-flex items-center gap-1 rounded-[10px] bg-black/[0.06] p-1 dark:bg-white/[0.1]"
          >
            <button
              type="button"
              onClick={() => setChartMode('trajectory')}
              className={`min-h-[30px] rounded-[8px] px-2.5 py-1 text-[12px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                chartMode === 'trajectory'
                  ? 'bg-white text-black shadow-xs dark:bg-[#2C2C2E] dark:text-white'
                  : 'text-[rgba(60,60,67,0.6)] hover:text-black dark:text-[rgba(235,235,245,0.6)] dark:hover:text-white'
              }`}
            >
              Trajectoire {report.durationWeeks} sem.
            </button>
            <button
              type="button"
              onClick={() => setChartMode('distances')}
              className={`min-h-[30px] rounded-[8px] px-2.5 py-1 text-[12px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                chartMode === 'distances'
                  ? 'bg-white text-black shadow-xs dark:bg-[#2C2C2E] dark:text-white'
                  : 'text-[rgba(60,60,67,0.6)] hover:text-black dark:text-[rgba(235,235,245,0.6)] dark:hover:text-white'
              }`}
            >
              5 · 10 · 21 · 42 km
            </button>
          </div>

          {allowSimulateVma && (
            <button
              type="button"
              onClick={() => setSimulatorOpen((prev) => !prev)}
              className={`inline-flex min-h-[34px] items-center gap-1 rounded-[10px] border px-2.5 py-1 text-[12px] font-semibold whitespace-nowrap cursor-pointer ${
                simulatorOpen
                  ? 'border-[#007AFF]/40 bg-[#007AFF]/10 text-[#007AFF] dark:border-[#0A84FF]/40 dark:bg-[#0A84FF]/15 dark:text-[#0A84FF]'
                  : 'border-[var(--ios-separator)] bg-[#F2F2F7] text-[rgba(60,60,67,0.75)] hover:text-black dark:bg-[#2C2C2E] dark:text-[rgba(235,235,245,0.75)] dark:hover:text-white'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Simuler VMA</span>
            </button>
          )}
        </div>
      </div>

      {/* Interactive VMA Simulator */}
      {allowSimulateVma && simulatorOpen && (
        <div className="flex flex-col gap-2 rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] p-3 text-[13px] dark:bg-[#2C2C2E] sm:flex-row sm:items-center sm:justify-between">
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="vma-sim-slider"
                className="font-semibold text-black dark:text-white"
              >
                VMA testée / simulée
              </label>
              <span className="font-bold text-[#007AFF] dark:text-[#0A84FF] tabular-nums">
                {effectiveVma.toFixed(1)} km/h
              </span>
            </div>
            <input
              id="vma-sim-slider"
              type="range"
              min={VALIDATION_LIMITS.PROGRAM_VMA_MIN_KMH}
              max={24}
              step={0.1}
              value={effectiveVma}
              onChange={(e) => setSimulatedVma(Number(e.target.value))}
              className="mt-1.5 w-full accent-[#007AFF] dark:accent-[#0A84FF] cursor-pointer"
            />
          </div>
          {simulatedVma !== null && hasBaselineVma && (
            <button
              type="button"
              onClick={() => setSimulatedVma(null)}
              className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-[10px] border border-[var(--ios-separator)] bg-white px-2.5 py-1 text-[12px] font-semibold text-black hover:opacity-85 dark:bg-[#1C1C1E] dark:text-white cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>VMA mesurée ({baseVma.toFixed(1)})</span>
            </button>
          )}
        </div>
      )}

      {/* Feasibility Verdict Banner + Goal Review Trigger */}
      <div className={`rounded-[12px] border p-3 ${visual.containerClass}`}>
        <div className="flex items-start gap-2.5">
          <VerdictIcon
            className={`mt-0.5 h-4 w-4 shrink-0 ${visual.badgeTextClass}`}
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[13px] font-bold">{report.verdictLabel}</p>
              <span
                className={`text-[12px] font-bold tabular-nums ${visual.badgeTextClass}`}
              >
                {formatDeltaSecondsLabel(report.deltaSecondsAtEnd)}
              </span>
            </div>
            <p className="text-[12px] leading-relaxed opacity-90 tabular-nums">
              {report.verdictExplanation}
            </p>

            {canAdjustGoal && !goalEditorOpen && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {isNeedsReview &&
                  Math.abs(recommendedTargetSec - targetTimeSeconds) >= 15 && (
                    <button
                      type="button"
                      disabled={savingTarget}
                      onClick={() =>
                        void handleSaveTargetTime(recommendedTargetSec)
                      }
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[10px] bg-[#007AFF] px-3 py-1 text-[12px] font-semibold text-white hover:bg-[#0066D6] dark:bg-[#0A84FF] dark:hover:bg-[#0070E0] disabled:opacity-60 whitespace-nowrap cursor-pointer"
                    >
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                      <span>
                        {savingTarget
                          ? 'Mise à jour...'
                          : `Adopter l’objectif atteignable (${formatDurationHMS(recommendedTargetSec)})`}
                      </span>
                    </button>
                  )}
                <button
                  type="button"
                  onClick={() =>
                    handleOpenGoalEditor(
                      isNeedsReview ? recommendedTargetSec : targetTimeSeconds
                    )
                  }
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[10px] border border-[var(--ios-separator)] bg-white/90 px-3 py-1 text-[12px] font-semibold text-black hover:bg-white dark:bg-[#1C1C1E] dark:text-white dark:hover:bg-[#2C2C2E] whitespace-nowrap cursor-pointer"
                >
                  <Pencil className="h-3 w-3" aria-hidden="true" />
                  <span>
                    {isNeedsReview
                      ? 'Revoir & personnaliser mon objectif'
                      : 'Modifier l’objectif chrono'}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {targetFeedback && (
        <div
          role="status"
          className={`rounded-[12px] border p-2.5 text-[13px] ${
            targetFeedback.type === 'success'
              ? 'border-[#34C759]/30 bg-[#34C759]/10 text-[#248A3D] dark:border-[#30D158]/35 dark:bg-[#30D158]/15 dark:text-[#30D158]'
              : 'border-[#FF3B30]/30 bg-[#FF3B30]/10 text-[#D70015] dark:border-[#FF453A]/35 dark:bg-[#FF453A]/15 dark:text-[#FF6961]'
          }`}
        >
          {targetFeedback.text}
        </div>
      )}

      {/* Inline Goal Adjustment Panel (with live chart preview) */}
      {canAdjustGoal && goalEditorOpen && (
        <div className="rounded-[12px] border border-[#007AFF]/25 bg-[#007AFF]/[0.05] p-3.5 space-y-3 dark:border-[#0A84FF]/30 dark:bg-[#2C2C2E]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[13px] font-bold text-black dark:text-white">
                Revoir &amp; ajuster l’objectif ({tpl.shortLabel})
              </p>
              <p className="text-[12px] text-[rgba(60,60,67,0.6)] dark:text-[rgba(235,235,245,0.6)]">
                Choisissez une suggestion atteignable ou ajustez le chrono : le graphique se met à jour en direct.
              </p>
            </div>
            {effectiveTargetSeconds !== targetTimeSeconds && (
              <span className="text-[12px] font-semibold text-[#007AFF] dark:text-[#0A84FF] tabular-nums">
                Départ : {formatDurationHMS(targetTimeSeconds)} → Nouveau :{' '}
                {formatDurationHMS(effectiveTargetSeconds)}
              </span>
            )}
          </div>

          {/* Achievable Preset Suggestions */}
          <div className="flex flex-wrap gap-1.5">
            {targetPresets.map((preset) => {
              const isSelected = draftTotalSeconds === preset.seconds;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPresetToDraft(preset.seconds)}
                  title={preset.hint}
                  className={`inline-flex min-h-[34px] items-center gap-1 rounded-[10px] border px-2.5 py-1 text-[12px] font-semibold tabular-nums cursor-pointer transition-colors ${
                    isSelected
                      ? 'border-[#007AFF] bg-[#007AFF] text-white dark:border-[#0A84FF] dark:bg-[#0A84FF]'
                      : 'border-[var(--ios-separator)] bg-white text-black hover:bg-[#F2F2F7] dark:bg-[#1C1C1E] dark:text-white dark:hover:bg-[#3A3A3C]'
                  }`}
                >
                  <span>{preset.label}</span>
                </button>
              );
            })}
          </div>

          {/* Custom H/M/S Inputs */}
          <div className="grid grid-cols-3 gap-2 sm:max-w-xs">
            <div>
              <label
                htmlFor="vma-goal-hours"
                className="block text-[11px] font-semibold uppercase text-[rgba(60,60,67,0.6)] dark:text-[rgba(235,235,245,0.6)]"
              >
                Heures
              </label>
              <input
                id="vma-goal-hours"
                type="number"
                min={0}
                max={9}
                value={draftHours}
                onChange={(e) =>
                  setDraftHours(
                    Math.max(0, Math.min(9, Math.round(Number(e.target.value) || 0)))
                  )
                }
                className="mt-1 min-h-[40px] w-full rounded-[10px] border border-[var(--ios-separator)] bg-white px-2.5 text-[15px] font-bold tabular-nums text-black focus:border-[#007AFF] focus:outline-none dark:bg-[#1C1C1E] dark:text-white dark:focus:border-[#0A84FF]"
              />
            </div>
            <div>
              <label
                htmlFor="vma-goal-mins"
                className="block text-[11px] font-semibold uppercase text-[rgba(60,60,67,0.6)] dark:text-[rgba(235,235,245,0.6)]"
              >
                Minutes
              </label>
              <input
                id="vma-goal-mins"
                type="number"
                min={0}
                max={59}
                value={draftMinutes}
                onChange={(e) =>
                  setDraftMinutes(
                    Math.max(0, Math.min(59, Math.round(Number(e.target.value) || 0)))
                  )
                }
                className="mt-1 min-h-[40px] w-full rounded-[10px] border border-[var(--ios-separator)] bg-white px-2.5 text-[15px] font-bold tabular-nums text-black focus:border-[#007AFF] focus:outline-none dark:bg-[#1C1C1E] dark:text-white dark:focus:border-[#0A84FF]"
              />
            </div>
            <div>
              <label
                htmlFor="vma-goal-secs"
                className="block text-[11px] font-semibold uppercase text-[rgba(60,60,67,0.6)] dark:text-[rgba(235,235,245,0.6)]"
              >
                Sec.
              </label>
              <input
                id="vma-goal-secs"
                type="number"
                min={0}
                max={59}
                value={draftSeconds}
                onChange={(e) =>
                  setDraftSeconds(
                    Math.max(0, Math.min(59, Math.round(Number(e.target.value) || 0)))
                  )
                }
                className="mt-1 min-h-[40px] w-full rounded-[10px] border border-[var(--ios-separator)] bg-white px-2.5 text-[15px] font-bold tabular-nums text-black focus:border-[#007AFF] focus:outline-none dark:bg-[#1C1C1E] dark:text-white dark:focus:border-[#0A84FF]"
              />
            </div>
          </div>

          {!isDraftValid && (
            <p className="text-[12px] font-medium text-[#D70015] dark:text-[#FF6961]">
              Saisissez un objectif compris entre 10 min et 10 h.
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-[12px] font-medium text-[rgba(60,60,67,0.6)] dark:text-[rgba(235,235,245,0.6)] tabular-nums">
              {isDraftValid
                ? `Allure cible : ${formatPaceMinPerKm(
                    computeTargetRacePaceSecPerKm(distance, draftTotalSeconds)
                  )} · VMA requise ~${report.requiredVmaKmh.toFixed(1)} km/h`
                : 'Durée hors plage'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={savingTarget}
                onClick={() => {
                  const resetHms = splitSecondsToHMS(targetTimeSeconds);
                  setDraftHours(resetHms.hours);
                  setDraftMinutes(resetHms.minutes);
                  setDraftSeconds(resetHms.seconds);
                  setGoalEditorOpen(false);
                }}
                className="min-h-[38px] rounded-[10px] border border-[var(--ios-separator)] bg-white px-3.5 py-1.5 text-[13px] font-medium text-black hover:opacity-85 dark:bg-[#1C1C1E] dark:text-white cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={savingTarget || !isDraftValid}
                onClick={() => void handleSaveTargetTime()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] bg-[#007AFF] px-3.5 py-1.5 text-[13px] font-semibold text-white hover:bg-[#0066D6] dark:bg-[#0A84FF] dark:hover:bg-[#0070E0] disabled:opacity-60 cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {savingTarget
                    ? 'Enregistrement...'
                    : targetSaveLabel ?? 'Enregistrer l’objectif'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4 Key Metrics Grid (hairline divided, tabular-nums) */}
      <div className="grid grid-cols-2 divide-y divide-[var(--ios-separator)] rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] sm:grid-cols-4 sm:divide-x sm:divide-y-0 dark:bg-[#2C2C2E]">
        <div className="p-2.5">
          <p className="text-[11px] font-medium text-[rgba(60,60,67,0.6)] dark:text-[rgba(235,235,245,0.6)]">
            Potentiel actuel
          </p>
          <p className="mt-0.5 text-[15px] font-bold text-black dark:text-white tabular-nums">
            {formatDurationHMS(report.currentPredictedSeconds)}
          </p>
          <p className="text-[11px] text-[rgba(60,60,67,0.6)] dark:text-[rgba(235,235,245,0.6)] tabular-nums">
            {formatPaceMinPerKm(
              Math.round(report.currentPredictedSeconds / tpl.distanceKm)
            )}
          </p>
        </div>

        <div className="p-2.5">
          <p className="text-[11px] font-medium text-[rgba(60,60,67,0.6)] dark:text-[rgba(235,235,245,0.6)]">
            Prédiction Sem. {report.durationWeeks}
          </p>
          <p className="mt-0.5 text-[15px] font-bold text-[#248A3D] dark:text-[#30D158] tabular-nums">
            {formatDurationHMS(report.projectedEndSeconds)}
          </p>
          <p className="text-[11px] text-[rgba(60,60,67,0.6)] dark:text-[rgba(235,235,245,0.6)] tabular-nums">
            {formatDurationHMS(report.optimisticEndSeconds)} –{' '}
            {formatDurationHMS(report.conservativeEndSeconds)}
          </p>
        </div>

        <div className="p-2.5">
          <div className="flex items-center justify-between gap-1">
            <p className="text-[11px] font-medium text-[rgba(60,60,67,0.6)] dark:text-[rgba(235,235,245,0.6)]">
              {goalEditorOpen ? 'Nouvel objectif' : 'Objectif chrono'}
            </p>
            {canAdjustGoal && !goalEditorOpen && (
              <button
                type="button"
                onClick={() => handleOpenGoalEditor()}
                className="text-[11px] font-semibold text-[#007AFF] hover:underline dark:text-[#0A84FF] cursor-pointer"
              >
                Modifier
              </button>
            )}
          </div>
          <p className="mt-0.5 text-[15px] font-bold text-black dark:text-white tabular-nums">
            {formatDurationHMS(report.targetTimeSeconds)}
          </p>
          <p className="text-[11px] text-[rgba(60,60,67,0.6)] dark:text-[rgba(235,235,245,0.6)] tabular-nums">
            Allure {formatPaceMinPerKm(report.targetPaceSecPerKm)}
          </p>
        </div>

        <div className="p-2.5">
          <p className="text-[11px] font-medium text-[rgba(60,60,67,0.6)] dark:text-[rgba(235,235,245,0.6)]">
            VMA pour objectif
          </p>
          <p
            className={`mt-0.5 text-[15px] font-bold tabular-nums ${
              report.requiredVmaKmh <= report.vmaKmh
                ? 'text-[#248A3D] dark:text-[#30D158]'
                : visual.badgeTextClass
            }`}
          >
            ~{report.requiredVmaKmh.toFixed(1)} km/h
          </p>
          <p className="text-[11px] text-[rgba(60,60,67,0.6)] dark:text-[rgba(235,235,245,0.6)] tabular-nums">
            Actuelle : {report.vmaKmh.toFixed(1)} km/h
          </p>
        </div>
      </div>

      {/* Main Chart Body */}
      {chartMode === 'trajectory' ? (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[rgba(60,60,67,0.7)] dark:text-[rgba(235,235,245,0.7)]">
            <span>
              {activePoint.weekIndex === 0
                ? 'Départ (Test VMA)'
                : `Semaine ${activePoint.weekIndex}/${report.durationWeeks}`}
              {' · '}
              <strong className="text-black dark:text-white tabular-nums">
                {formatDurationHMS(activePoint.predictedSeconds)}
              </strong>
              {' · '}
              <span className="tabular-nums">
                Allure {formatPaceMinPerKm(activePoint.paceSecPerKm)}
              </span>
            </span>
            <span className="tabular-nums text-[11px] text-[rgba(60,60,67,0.6)] dark:text-[rgba(235,235,245,0.6)]">
              Fourchette : {formatDurationHMS(activePoint.optimisticSeconds)} –{' '}
              {formatDurationHMS(activePoint.conservativeSeconds)}
            </span>
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${chartGeom.width} ${chartGeom.height}`}
              role="img"
              aria-label={`Graphique de prédiction de temps sur ${tpl.shortLabel} sur ${report.durationWeeks} semaines. Temps estimé au départ ${formatDurationHMS(report.currentPredictedSeconds)}, temps projeté à la fin du programme ${formatDurationHMS(report.projectedEndSeconds)} pour un objectif de ${formatDurationHMS(report.targetTimeSeconds)}.`}
              className="h-auto w-full min-w-[320px] select-none overflow-visible"
            >
              {/* Zone where target time is beaten (below target line) */}
              {chartGeom.targetY < chartGeom.padTop + chartGeom.plotH && (
                <rect
                  x={chartGeom.padLeft}
                  y={Math.max(chartGeom.padTop, chartGeom.targetY)}
                  width={chartGeom.plotW}
                  height={Math.max(
                    0,
                    chartGeom.padTop +
                      chartGeom.plotH -
                      Math.max(chartGeom.padTop, chartGeom.targetY)
                  )}
                  className="fill-[#34C759]/8 dark:fill-[#30D158]/8"
                />
              )}

              {/* Horizontal grid lines + Y axis chrono ticks */}
              {chartGeom.yTicks.map((tick) => (
                <g key={tick.sec}>
                  <line
                    x1={chartGeom.padLeft}
                    x2={chartGeom.width - chartGeom.padRight}
                    y1={tick.y}
                    y2={tick.y}
                    className="stroke-black/10 dark:stroke-white/10"
                    strokeWidth="1"
                  />
                  <text
                    x={chartGeom.padLeft - 8}
                    y={tick.y + 3.5}
                    textAnchor="end"
                    className="fill-[rgba(60,60,67,0.6)] dark:fill-[rgba(235,235,245,0.6)] text-[10px] font-medium tabular-nums"
                  >
                    {tick.label}
                  </text>
                </g>
              ))}

              {/* Target race goal horizontal reference line */}
              <line
                x1={chartGeom.padLeft}
                x2={chartGeom.width - chartGeom.padRight}
                y1={chartGeom.targetY}
                y2={chartGeom.targetY}
                className="stroke-[#FF9500] dark:stroke-[#FF9F0A]"
                strokeWidth="1.75"
                strokeDasharray="5 4"
              />
              <text
                x={chartGeom.width - chartGeom.padRight}
                y={Math.max(chartGeom.padTop + 10, chartGeom.targetY - 5)}
                textAnchor="end"
                className="fill-[#C93400] dark:fill-[#FF9F0A] text-[10px] font-bold tabular-nums"
              >
                Objectif {formatDurationHMS(report.targetTimeSeconds)}
              </text>

              {/* Optimistic - Conservative confidence band */}
              <polygon
                points={chartGeom.bandPolygon}
                className="fill-[#007AFF]/14 dark:fill-[#0A84FF]/16"
              />

              {/* Main predicted progression curve */}
              <path
                d={chartGeom.linePath}
                fill="none"
                stroke={visual.strokeColor}
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Interactive week markers + X-axis labels */}
              {chartGeom.points.map((pt, idx) => {
                const isSelected = activePoint.weekIndex === pt.weekIndex;
                const showXLabel =
                  idx === 0 ||
                  idx === chartGeom.points.length - 1 ||
                  idx % chartGeom.stepX === 0;
                return (
                  <g
                    key={pt.weekIndex}
                    tabIndex={0}
                    role="button"
                    aria-label={`${pt.label} : prédiction ${formatDurationHMS(pt.predictedSeconds)} (${formatPaceMinPerKm(pt.paceSecPerKm)})`}
                    onMouseEnter={() => setSelectedWeekIndex(idx)}
                    onFocus={() => setSelectedWeekIndex(idx)}
                    onClick={() => setSelectedWeekIndex(idx)}
                    className="cursor-pointer outline-none"
                  >
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isSelected ? 6 : 3.5}
                      fill={isSelected ? visual.strokeColor : '#ffffff'}
                      stroke={visual.strokeColor}
                      strokeWidth={2}
                    />
                    {showXLabel && (
                      <text
                        x={pt.x}
                        y={chartGeom.height - 9}
                        textAnchor="middle"
                        className={`text-[10px] tabular-nums ${
                          isSelected
                            ? 'fill-black dark:fill-white font-bold'
                            : 'fill-[rgba(60,60,67,0.6)] dark:fill-[rgba(235,235,245,0.6)] font-medium'
                        }`}
                      >
                        {pt.label}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Chart Legend */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[rgba(60,60,67,0.6)] dark:text-[rgba(235,235,245,0.6)]">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="inline-block h-0.5 w-4 rounded-full"
                  style={{ backgroundColor: visual.strokeColor }}
                />
                <span>Temps prédit</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-3 rounded-[3px] bg-[#007AFF]/20 dark:bg-[#0A84FF]/25" />
                <span>Fourchette optimiste / prudente</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-0.5 w-4 border-t-2 border-dashed border-[#FF9500] dark:border-[#FF9F0A]" />
                <span>Objectif chrono</span>
              </span>
            </div>
            <span>Survolez ou touchez un point pour voir la semaine</span>
          </div>
        </div>
      ) : (
        /* Multi-distance prediction comparison chart (5, 10, 21, 42 km) */
        <div className="space-y-2.5">
          {report.allDistances.map((item) => {
            const isTargetDistance = item.distance === distance;
            const minSec = Math.min(
              item.optimisticSeconds,
              isTargetDistance ? report.targetTimeSeconds : item.optimisticSeconds
            );
            const maxSec = Math.max(
              item.conservativeSeconds,
              isTargetDistance ? report.targetTimeSeconds : item.conservativeSeconds
            );
            const span = Math.max(30, maxSec - minSec);
            const pct = (sec: number) =>
              Math.min(100, Math.max(0, ((sec - minSec) / span) * 100));

            const leftPct = pct(item.optimisticSeconds);
            const widthPct = Math.max(
              6,
              pct(item.conservativeSeconds) - leftPct
            );
            const projPct = pct(item.projectedEndSeconds);
            const targetPct = isTargetDistance
              ? pct(report.targetTimeSeconds)
              : null;

            return (
              <div
                key={item.distance}
                className={`rounded-[12px] border p-3 ${
                  isTargetDistance
                    ? 'border-[#007AFF]/35 bg-[#007AFF]/[0.06] dark:border-[#0A84FF]/40 dark:bg-[#0A84FF]/[0.08]'
                    : 'border-[var(--ios-separator)] bg-[#F2F2F7] dark:bg-[#2C2C2E]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-black dark:text-white tabular-nums">
                      {item.shortLabel}
                    </span>
                    <span className="text-[12px] text-[rgba(60,60,67,0.6)] dark:text-[rgba(235,235,245,0.6)] tabular-nums">
                      ~{item.sustainabilityPct}% VMA
                    </span>
                    {isTargetDistance && (
                      <span className="text-[12px] font-semibold text-[#007AFF] dark:text-[#0A84FF]">
                        · Distance du programme
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-[12px] tabular-nums">
                    <span className="text-[rgba(60,60,67,0.6)] dark:text-[rgba(235,235,245,0.6)]">
                      Actuel :{' '}
                      <strong className="text-black dark:text-white">
                        {formatDurationHMS(item.currentPredictedSeconds)}
                      </strong>
                    </span>
                    <span className="text-[rgba(60,60,67,0.3)] dark:text-[rgba(235,235,245,0.3)]">·</span>
                    <span className="font-bold text-[#248A3D] dark:text-[#30D158]">
                      Fin cycle : {formatDurationHMS(item.projectedEndSeconds)} (
                      {formatPaceMinPerKm(item.projectedPaceSecPerKm)})
                    </span>
                  </div>
                </div>

                {/* Horizontal range bar */}
                <div className="relative mt-2.5 h-3 w-full rounded-full bg-black/10 dark:bg-white/15">
                  <div
                    className="absolute top-0 h-full rounded-full bg-[#007AFF]/35 dark:bg-[#0A84FF]/40"
                    style={{
                      left: `${leftPct}%`,
                      width: `${widthPct}%`,
                    }}
                    title={`Fourchette ${formatDurationHMS(item.optimisticSeconds)} – ${formatDurationHMS(item.conservativeSeconds)}`}
                  />
                  {/* Projected end time marker */}
                  <div
                    className="absolute top-1/2 h-3.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#34C759] dark:bg-[#30D158]"
                    style={{ left: `${projPct}%` }}
                    title={`Prédiction fin de cycle : ${formatDurationHMS(item.projectedEndSeconds)}`}
                  />
                  {/* Starting target goal marker on active distance */}
                  {targetPct !== null && (
                    <div
                      className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[#FF9500] shadow-xs dark:border-[#1C1C1E] dark:bg-[#FF9F0A]"
                      style={{ left: `${targetPct}%` }}
                      title={`Objectif : ${formatDurationHMS(report.targetTimeSeconds)}`}
                    />
                  )}
                </div>

                <div className="mt-1.5 flex items-center justify-between text-[11px] text-[rgba(60,60,67,0.6)] dark:text-[rgba(235,235,245,0.6)] tabular-nums">
                  <span>Optimiste : {formatDurationHMS(item.optimisticSeconds)}</span>
                  {isTargetDistance && (
                    <span className="font-semibold text-[#C93400] dark:text-[#FF9F0A]">
                      Objectif : {formatDurationHMS(report.targetTimeSeconds)}
                    </span>
                  )}
                  <span>Prudent : {formatDurationHMS(item.conservativeSeconds)}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
