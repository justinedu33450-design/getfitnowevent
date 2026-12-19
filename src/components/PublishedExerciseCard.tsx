import { ChevronDown, ChevronRight } from 'lucide-react';
import { ExerciseLibraryItem, ScheduledExerciseItem } from '../types';
import {
  findExerciseLibraryDetails,
  formatExerciseParamsSummary,
  getExerciseCategoryMeta,
} from '../utils/exerciseLibrary';
import {
  estimateExerciseBlockSeconds,
  formatClockMmSs,
  SessionTimerProgramContext,
} from '../utils/sessionTimer';

interface PublishedExerciseCardProps {
  exercise: ScheduledExerciseItem;
  index: number;
  libraryExercises?: ExerciseLibraryItem[];
  programContext?: SessionTimerProgramContext;
  compact?: boolean;
  collapsible?: boolean;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

export function PublishedExerciseCard({
  exercise,
  index,
  libraryExercises = [],
  programContext,
  compact = false,
  collapsible = false,
  isCollapsed = false,
  onToggleCollapse,
}: PublishedExerciseCardProps) {
  const catMeta = getExerciseCategoryMeta(exercise.category);
  const blockSec = estimateExerciseBlockSeconds(exercise, programContext);
  const libDetails = findExerciseLibraryDetails(exercise, libraryExercises);
  const expanded = !collapsible || !isCollapsed;

  return (
    <li
      className={`rounded-[12px] border border-slate-200 bg-white shadow-2xs dark:border-[#2C3236] dark:bg-[#121517] ${
        compact ? 'p-3' : 'p-3.5'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        {collapsible && onToggleCollapse ? (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-expanded={expanded}
            aria-label={
              expanded ? `Plier ${exercise.name}` : `Déplier ${exercise.name}`
            }
            className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-left cursor-pointer"
          >
            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-[#9BA4A6] dark:hover:bg-[#2C3236] dark:hover:text-[#E5E5E5]">
              {expanded ? (
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              )}
            </span>
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] bg-slate-900 text-[11px] font-bold tabular-nums text-white dark:bg-[#B8ECE4] dark:text-[#14181A]">
              {index + 1}
            </span>
            <span
              className={`inline-flex shrink-0 items-center rounded-[6px] border px-1.5 py-0.5 text-[11px] font-semibold ${catMeta.badgeClass}`}
            >
              {catMeta.shortLabel}
            </span>
            <span
              className={`truncate font-display font-bold text-slate-900 dark:text-[#F2F5F5] ${
                compact ? 'text-xs sm:text-sm' : 'text-sm'
              }`}
            >
              {exercise.name}
            </span>
          </button>
        ) : (
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] bg-slate-900 text-[11px] font-bold tabular-nums text-white dark:bg-[#B8ECE4] dark:text-[#14181A]">
              {index + 1}
            </span>
            <span
              className={`inline-flex shrink-0 items-center rounded-[6px] border px-1.5 py-0.5 text-[11px] font-semibold ${catMeta.badgeClass}`}
            >
              {catMeta.shortLabel}
            </span>
            <span
              className={`truncate font-display font-bold text-slate-900 dark:text-[#F2F5F5] ${
                compact ? 'text-xs sm:text-sm' : 'text-sm'
              }`}
            >
              {exercise.name}
            </span>
          </div>
        )}

        {blockSec > 0 && (
          <span className="shrink-0 text-[11px] font-semibold text-slate-500 tabular-nums dark:text-[#7E8A8F]">
            ~{formatClockMmSs(blockSec)}
          </span>
        )}
      </div>

      {!expanded && (
        <p className="mt-1.5 pl-7 text-[11px] font-medium text-emerald-700 tabular-nums dark:text-[#B8ECE4]">
          {formatExerciseParamsSummary(exercise)}
        </p>
      )}

      {expanded && (
        <>
          <div
            className={`mt-2.5 grid grid-cols-2 gap-2 ${
              compact ? 'sm:grid-cols-3' : 'sm:grid-cols-5'
            }`}
          >
            <div className="rounded-[8px] border border-slate-200 bg-slate-50 px-2.5 py-1.5 dark:border-[#2C3236] dark:bg-[#2C3236]">
              <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-[#7E8A8F]">
                Répétitions
              </span>
              <span className="mt-0.5 block text-xs font-semibold tabular-nums text-slate-900 dark:text-[#F2F5F5]">
                {exercise.repetitions > 0 ? exercise.repetitions : '—'}
              </span>
            </div>
            <div className="rounded-[8px] border border-slate-200 bg-slate-50 px-2.5 py-1.5 dark:border-[#2C3236] dark:bg-[#2C3236]">
              <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-[#7E8A8F]">
                Durée (sec)
              </span>
              <span className="mt-0.5 block text-xs font-semibold tabular-nums text-slate-900 dark:text-[#F2F5F5]">
                {exercise.durationSeconds > 0
                  ? `${exercise.durationSeconds} s`
                  : '—'}
              </span>
            </div>
            <div className="rounded-[8px] border border-slate-200 bg-slate-50 px-2.5 py-1.5 dark:border-[#2C3236] dark:bg-[#2C3236]">
              <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-[#7E8A8F]">
                Nb tours
              </span>
              <span className="mt-0.5 block text-xs font-semibold tabular-nums text-slate-900 dark:text-[#F2F5F5]">
                {exercise.setsOrRounds}
              </span>
            </div>
            <div className="rounded-[8px] border border-slate-200 bg-slate-50 px-2.5 py-1.5 dark:border-[#2C3236] dark:bg-[#2C3236]">
              <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-[#7E8A8F]">
                Pause (sec)
              </span>
              <span className="mt-0.5 block text-xs font-semibold tabular-nums text-slate-900 dark:text-[#F2F5F5]">
                {exercise.intraSetPauseSeconds > 0
                  ? `${exercise.intraSetPauseSeconds} s`
                  : '0 s'}
              </span>
            </div>
            <div className="rounded-[8px] border border-slate-200 bg-slate-50 px-2.5 py-1.5 dark:border-[#2C3236] dark:bg-[#2C3236]">
              <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-[#7E8A8F]">
                Repos (sec)
              </span>
              <span className="mt-0.5 block text-xs font-semibold tabular-nums text-slate-900 dark:text-[#F2F5F5]">
                {exercise.restBetweenRoundsSeconds > 0
                  ? `${exercise.restBetweenRoundsSeconds} s`
                  : '0 s'}
              </span>
            </div>
          </div>

          <div className="mt-2.5 flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
            {exercise.notes ? (
              <p className="flex-1 rounded-[8px] border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-xs text-slate-800 dark:border-[#2C3236] dark:bg-[#2C3236] dark:text-[#F2F5F5]">
                {exercise.notes}
              </p>
            ) : (
              <span className="text-[11px] text-slate-400 dark:text-[#7E8A8F]">
                Position {index + 1} du programme
              </span>
            )}
            <span className="shrink-0 text-[11px] font-medium text-emerald-700 tabular-nums dark:text-[#B8ECE4]">
              {formatExerciseParamsSummary(exercise)}
            </span>
          </div>

          {(libDetails?.description || libDetails?.intensityHint) && (
            <div className="mt-2 rounded-[8px] border border-slate-100 bg-slate-50/80 px-2.5 py-1.5 text-[11px] leading-relaxed text-slate-600 dark:border-[#2C3236] dark:bg-[#252A2E] dark:text-[#9BA4A6]">
              {libDetails?.description && (
                <>
                  <span className="font-semibold text-slate-700 dark:text-[#F2F5F5]">
                    Exécution &amp; posture :
                  </span>{' '}
                  {libDetails.description}
                </>
              )}
              {libDetails?.intensityHint && (
                <span
                  className={`block text-[11px] font-medium text-emerald-700 dark:text-[#B8ECE4] ${
                    libDetails.description ? 'mt-1' : ''
                  }`}
                >
                  Repère : {libDetails.intensityHint}
                </span>
              )}
            </div>
          )}
        </>
      )}
    </li>
  );
}

interface PublishedExercisePositionRowProps {
  exercise: ScheduledExerciseItem;
  index: number;
  programContext?: SessionTimerProgramContext;
}

export function PublishedExercisePositionRow({
  exercise,
  index,
  programContext,
}: PublishedExercisePositionRowProps) {
  const catMeta = getExerciseCategoryMeta(exercise.category);
  const blockSec = estimateExerciseBlockSeconds(exercise, programContext);

  return (
    <li className="rounded-[10px] border border-slate-200 bg-white px-2.5 py-2 shadow-2xs dark:border-[#2C3236] dark:bg-[#121517]">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] bg-slate-900 text-[11px] font-bold tabular-nums text-white dark:bg-[#B8ECE4] dark:text-[#14181A]">
            {index + 1}
          </span>
          <span
            className={`inline-flex shrink-0 items-center rounded-[5px] border px-1.5 py-0.5 text-[11px] font-semibold ${catMeta.badgeClass}`}
          >
            {catMeta.shortLabel}
          </span>
          <span className="truncate font-display text-xs font-bold text-slate-900 dark:text-[#F2F5F5]">
            {exercise.name}
          </span>
        </div>
        {blockSec > 0 && (
          <span className="shrink-0 text-[11px] font-semibold text-slate-500 tabular-nums dark:text-[#7E8A8F]">
            ~{formatClockMmSs(blockSec)}
          </span>
        )}
      </div>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-1.5 pl-6.5">
        <span className="text-[11px] font-medium text-emerald-700 tabular-nums dark:text-[#B8ECE4]">
          {formatExerciseParamsSummary(exercise)}
        </span>
        {exercise.notes && (
          <span className="text-[11px] text-slate-600 dark:text-[#9BA4A6]">
            {exercise.notes}
          </span>
        )}
      </div>
    </li>
  );
}

