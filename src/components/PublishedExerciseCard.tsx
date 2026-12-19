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
      className={`rounded-[16px] border border-[var(--ios-separator)] bg-white dark:bg-[#1C1C1E] ${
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
            className="flex min-h-[36px] min-w-0 flex-1 flex-wrap items-center gap-2 text-left cursor-pointer"
          >
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[8px] text-[rgba(60,60,67,0.6)] hover:bg-[#F2F2F7] hover:text-black dark:text-[rgba(235,235,245,0.6)] dark:hover:bg-[#2C2C2E] dark:hover:text-white">
              {expanded ? (
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              )}
            </span>
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[8px] bg-[#007AFF] text-[12px] font-bold tabular-nums text-white dark:bg-[#0A84FF]">
              {index + 1}
            </span>
            <span
              className={`inline-flex shrink-0 items-center rounded-[8px] border px-2 py-0.5 text-[11px] font-semibold ${catMeta.badgeClass}`}
            >
              {catMeta.shortLabel}
            </span>
            <span
              className={`truncate font-semibold text-black dark:text-white ${
                compact ? 'text-[14px]' : 'text-[15px]'
              }`}
            >
              {exercise.name}
            </span>
          </button>
        ) : (
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[8px] bg-[#007AFF] text-[12px] font-bold tabular-nums text-white dark:bg-[#0A84FF]">
              {index + 1}
            </span>
            <span
              className={`inline-flex shrink-0 items-center rounded-[8px] border px-2 py-0.5 text-[11px] font-semibold ${catMeta.badgeClass}`}
            >
              {catMeta.shortLabel}
            </span>
            <span
              className={`truncate font-semibold text-black dark:text-white ${
                compact ? 'text-[14px]' : 'text-[15px]'
              }`}
            >
              {exercise.name}
            </span>
          </div>
        )}

        {blockSec > 0 && (
          <span className="shrink-0 text-[12px] font-semibold text-[rgba(60,60,67,0.6)] tabular-nums dark:text-[rgba(235,235,245,0.6)]">
            ~{formatClockMmSs(blockSec)}
          </span>
        )}
      </div>

      {!expanded && (
        <p className="mt-1.5 pl-8 text-[12px] font-medium text-[#007AFF] tabular-nums dark:text-[#0A84FF]">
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
            <div className="rounded-[10px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-2.5 py-1.5 dark:bg-[#2C2C2E]">
              <span className="block text-[10px] font-semibold uppercase tracking-wide text-[rgba(60,60,67,0.6)] dark:text-[rgba(235,235,245,0.6)]">
                Répétitions
              </span>
              <span className="mt-0.5 block text-[13px] font-semibold tabular-nums text-black dark:text-white">
                {exercise.repetitions > 0 ? exercise.repetitions : '—'}
              </span>
            </div>
            <div className="rounded-[10px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-2.5 py-1.5 dark:bg-[#2C2C2E]">
              <span className="block text-[10px] font-semibold uppercase tracking-wide text-[rgba(60,60,67,0.6)] dark:text-[rgba(235,235,245,0.6)]">
                Durée (sec)
              </span>
              <span className="mt-0.5 block text-[13px] font-semibold tabular-nums text-black dark:text-white">
                {exercise.durationSeconds > 0
                  ? `${exercise.durationSeconds} s`
                  : '—'}
              </span>
            </div>
            <div className="rounded-[10px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-2.5 py-1.5 dark:bg-[#2C2C2E]">
              <span className="block text-[10px] font-semibold uppercase tracking-wide text-[rgba(60,60,67,0.6)] dark:text-[rgba(235,235,245,0.6)]">
                Nb tours
              </span>
              <span className="mt-0.5 block text-[13px] font-semibold tabular-nums text-black dark:text-white">
                {exercise.setsOrRounds}
              </span>
            </div>
            <div className="rounded-[10px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-2.5 py-1.5 dark:bg-[#2C2C2E]">
              <span className="block text-[10px] font-semibold uppercase tracking-wide text-[rgba(60,60,67,0.6)] dark:text-[rgba(235,235,245,0.6)]">
                Pause (sec)
              </span>
              <span className="mt-0.5 block text-[13px] font-semibold tabular-nums text-black dark:text-white">
                {exercise.intraSetPauseSeconds > 0
                  ? `${exercise.intraSetPauseSeconds} s`
                  : '0 s'}
              </span>
            </div>
            <div className="rounded-[10px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-2.5 py-1.5 dark:bg-[#2C2C2E]">
              <span className="block text-[10px] font-semibold uppercase tracking-wide text-[rgba(60,60,67,0.6)] dark:text-[rgba(235,235,245,0.6)]">
                Repos (sec)
              </span>
              <span className="mt-0.5 block text-[13px] font-semibold tabular-nums text-black dark:text-white">
                {exercise.restBetweenRoundsSeconds > 0
                  ? `${exercise.restBetweenRoundsSeconds} s`
                  : '0 s'}
              </span>
            </div>
          </div>

          <div className="mt-2.5 flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
            {exercise.notes ? (
              <p className="flex-1 rounded-[10px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-2.5 py-1.5 text-[13px] text-black dark:bg-[#2C2C2E] dark:text-white">
                {exercise.notes}
              </p>
            ) : (
              <span className="text-[12px] text-[rgba(60,60,67,0.6)] dark:text-[rgba(235,235,245,0.6)]">
                Position {index + 1} du programme
              </span>
            )}
            <span className="shrink-0 text-[12px] font-semibold text-[#007AFF] tabular-nums dark:text-[#0A84FF]">
              {formatExerciseParamsSummary(exercise)}
            </span>
          </div>

          {(libDetails?.description || libDetails?.intensityHint) && (
            <div className="mt-2 rounded-[10px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 py-2 text-[12px] leading-relaxed text-[rgba(60,60,67,0.85)] dark:bg-[#2C2C2E] dark:text-[rgba(235,235,245,0.8)]">
              {libDetails?.description && (
                <>
                  <span className="font-semibold text-black dark:text-white">
                    Exécution &amp; posture :
                  </span>{' '}
                  {libDetails.description}
                </>
              )}
              {libDetails?.intensityHint && (
                <span
                  className={`block text-[11px] font-medium text-[#248A3D] dark:text-[#30D158] ${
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
    <li className="rounded-[12px] border border-[var(--ios-separator)] bg-white px-3 py-2 dark:bg-[#1C1C1E]">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] bg-[#007AFF] text-[11px] font-bold tabular-nums text-white dark:bg-[#0A84FF]">
            {index + 1}
          </span>
          <span
            className={`inline-flex shrink-0 items-center rounded-[6px] border px-1.5 py-0.5 text-[10px] font-semibold ${catMeta.badgeClass}`}
          >
            {catMeta.shortLabel}
          </span>
          <span className="truncate text-[13px] font-semibold text-black dark:text-white">
            {exercise.name}
          </span>
        </div>
        {blockSec > 0 && (
          <span className="shrink-0 text-[11px] font-semibold text-[rgba(60,60,67,0.6)] tabular-nums dark:text-[rgba(235,235,245,0.6)]">
            ~{formatClockMmSs(blockSec)}
          </span>
        )}
      </div>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-1.5 pl-6.5">
        <span className="text-[12px] font-medium text-[#007AFF] tabular-nums dark:text-[#0A84FF]">
          {formatExerciseParamsSummary(exercise)}
        </span>
        {exercise.notes && (
          <span className="text-[12px] text-[rgba(60,60,67,0.6)] dark:text-[rgba(235,235,245,0.6)]">
            {exercise.notes}
          </span>
        )}
      </div>
    </li>
  );
}

