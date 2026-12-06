import { DragEvent, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Dumbbell,
  GripVertical,
  Plus,
  Search,
  Sparkles,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import {
  ExerciseCategory,
  ExerciseLibraryItem,
  ExerciseParams,
  ScheduledExerciseItem,
  VALIDATION_LIMITS,
} from '../types';
import {
  clampExerciseParams,
  estimateSessionExercisesMinutes,
  findExerciseLibraryDetails,
  formatExerciseParamsSummary,
  getExerciseCategoryMeta,
  STARTER_EXERCISES,
} from '../utils/exerciseLibrary';
import {
  estimateExerciseBlockSeconds,
  formatClockMmSs,
  inferCategoryFromText,
  parseProgramTextToBlocks,
} from '../utils/sessionTimer';

interface ExerciseBlocksEditorProps {
  blocks: ScheduledExerciseItem[];
  onChange: (nextBlocks: ScheduledExerciseItem[]) => void;
  discipline?: string;
  objective?: string;
  onObjectiveChange?: (value: string) => void;
  libraryExercises?: ExerciseLibraryItem[];
  sourceTextToConvert?: string;
  onApplyDurationMinutes?: (minutes: number) => void;
  maxBlocks?: number;
  compact?: boolean;
}

interface UnifiedPickerOption {
  id: string;
  name: string;
  category: ExerciseCategory;
  defaultParams: ExerciseParams;
  intensityHint?: string;
  description: string;
}

function createBlankBlock(
  index: number,
  discipline = ''
): ScheduledExerciseItem {
  const category = inferCategoryFromText('', discipline);
  const defaults =
    category === 'running'
      ? {
          repetitions: 0,
          durationSeconds: 600,
          setsOrRounds: 1,
          intraSetPauseSeconds: 0,
          restBetweenRoundsSeconds: 60,
        }
      : category === 'mobility'
        ? {
            repetitions: 0,
            durationSeconds: 45,
            setsOrRounds: 2,
            intraSetPauseSeconds: 0,
            restBetweenRoundsSeconds: 20,
          }
        : {
            repetitions: 12,
            durationSeconds: 0,
            setsOrRounds: 3,
            intraSetPauseSeconds: 0,
            restBetweenRoundsSeconds: 60,
          };

  return {
    exerciseId: `block-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 6)}`,
    name: `Exercice ${index + 1}`,
    category,
    ...defaults,
    notes: '',
  };
}

export function ExerciseBlocksEditor({
  blocks,
  onChange,
  discipline = '',
  objective,
  onObjectiveChange,
  libraryExercises = [],
  sourceTextToConvert = '',
  onApplyDurationMinutes,
  maxBlocks = VALIDATION_LIMITS.SESSION_EXERCISES_MAX,
  compact = false,
}: ExerciseBlocksEditorProps) {
  const [showLibraryPicker, setShowLibraryPicker] = useState(false);
  const [librarySearch, setLibrarySearch] = useState('');
  const [libraryCategory, setLibraryCategory] = useState<
    'all' | ExerciseCategory
  >('all');
  const [collapsedIndices, setCollapsedIndices] = useState<
    Record<number, boolean>
  >({});
  const [dragState, setDragState] = useState<
    | { kind: 'picker'; option: UnifiedPickerOption }
    | { kind: 'block'; index: number }
    | null
  >(null);
  const [dropTarget, setDropTarget] = useState<
    { index: number; position: 'before' | 'after' } | 'append' | null
  >(null);
  const dragAllowedRef = useRef<boolean>(true);

  const toggleBlockCollapsed = (idx: number) => {
    setCollapsedIndices((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const mergedPickerOptions = useMemo<UnifiedPickerOption[]>(() => {
    const seenNames = new Set<string>();
    const options: UnifiedPickerOption[] = [];

    for (const ex of libraryExercises) {
      const key = ex.name.trim().toLowerCase();
      if (!seenNames.has(key)) {
        seenNames.add(key);
        options.push({
          id: ex.id,
          name: ex.name,
          category: ex.category,
          defaultParams: ex.defaultParams,
          intensityHint: ex.intensityHint,
          description: ex.description,
        });
      }
    }
    for (const tpl of STARTER_EXERCISES) {
      const key = tpl.name.trim().toLowerCase();
      if (!seenNames.has(key)) {
        seenNames.add(key);
        options.push({
          id: tpl.presetId,
          name: tpl.name,
          category: tpl.category,
          defaultParams: tpl.defaultParams,
          intensityHint: tpl.intensityHint,
          description: tpl.description,
        });
      }
    }

    return options.sort((a, b) =>
      a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' })
    );
  }, [libraryExercises]);

  const filteredPickerOptions = useMemo(() => {
    const q = librarySearch.trim().toLowerCase();
    return mergedPickerOptions.filter((item) => {
      if (libraryCategory !== 'all' && item.category !== libraryCategory) {
        return false;
      }
      if (q) {
        const hay = `${item.name} ${item.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [libraryCategory, librarySearch, mergedPickerOptions]);

  const parsedFromSource = useMemo(() => {
    if (blocks.length > 0 || !sourceTextToConvert.trim()) return [];
    return parseProgramTextToBlocks(sourceTextToConvert, discipline);
  }, [blocks.length, discipline, sourceTextToConvert]);

  const totalEstimatedSeconds = useMemo(
    () =>
      blocks.reduce((sum, ex) => sum + estimateExerciseBlockSeconds(ex), 0) +
      Math.max(0, blocks.length - 1) * 10,
    [blocks]
  );

  const estimatedMinutes = useMemo(
    () => estimateSessionExercisesMinutes(blocks),
    [blocks]
  );

  const handleAddBlankBlock = () => {
    if (blocks.length >= maxBlocks) return;
    onChange([...blocks, createBlankBlock(blocks.length, discipline)]);
  };

  const handleInsertFromLibraryAt = (
    opt: UnifiedPickerOption,
    insertIndex: number
  ) => {
    if (blocks.length >= maxBlocks) return;
    const nextItem: ScheduledExerciseItem = {
      exerciseId: opt.id,
      name: opt.name,
      category: opt.category,
      ...clampExerciseParams(opt.defaultParams),
      notes: opt.intensityHint || '',
    };
    const safeIndex = Math.max(0, Math.min(blocks.length, insertIndex));
    const next = [...blocks];
    next.splice(safeIndex, 0, nextItem);
    setCollapsedIndices({});
    onChange(next);
  };

  const handleInsertFromLibrary = (opt: UnifiedPickerOption) => {
    handleInsertFromLibraryAt(opt, blocks.length);
  };

  const handleReorderBlocks = (fromIndex: number, rawTargetIndex: number) => {
    if (fromIndex < 0 || fromIndex >= blocks.length) return;
    const bounded = Math.max(0, Math.min(blocks.length, rawTargetIndex));
    const adjusted = fromIndex < bounded ? bounded - 1 : bounded;
    if (adjusted === fromIndex) return;
    const next = [...blocks];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(adjusted, 0, moved);
    setCollapsedIndices({});
    onChange(next);
  };

  const resetDragState = () => {
    setDragState(null);
    setDropTarget(null);
    dragAllowedRef.current = true;
  };

  const resolveDropIndex = (
    target: { index: number; position: 'before' | 'after' } | 'append' | null
  ): number => {
    if (!target || target === 'append') return blocks.length;
    return target.position === 'before' ? target.index : target.index + 1;
  };

  const handleDropAt = (
    e: DragEvent,
    explicitTarget: { index: number; position: 'before' | 'after' } | 'append'
  ) => {
    e.preventDefault();
    e.stopPropagation();

    const insertIdx = resolveDropIndex(explicitTarget);

    if (dragState?.kind === 'picker') {
      handleInsertFromLibraryAt(dragState.option, insertIdx);
      resetDragState();
      return;
    }

    if (dragState?.kind === 'block') {
      handleReorderBlocks(dragState.index, insertIdx);
      resetDragState();
      return;
    }

    const transferText = e.dataTransfer?.getData('text/plain') || '';
    if (transferText.startsWith('picker:')) {
      const id = transferText.slice(7);
      const found = mergedPickerOptions.find((o) => o.id === id);
      if (found) handleInsertFromLibraryAt(found, insertIdx);
    } else if (transferText.startsWith('eblock:')) {
      const fromIdx = Number(transferText.slice(7));
      if (Number.isInteger(fromIdx)) handleReorderBlocks(fromIdx, insertIdx);
    }
    resetDragState();
  };

  const handleConvertTextToBlocks = () => {
    if (parsedFromSource.length === 0) return;
    onChange(parsedFromSource.slice(0, maxBlocks));
  };

  const handleUpdateField = <K extends keyof ScheduledExerciseItem>(
    index: number,
    field: K,
    value: ScheduledExerciseItem[K]
  ) => {
    onChange(
      blocks.map((item, idx) =>
        idx === index ? { ...item, [field]: value } : item
      )
    );
  };

  const handleMoveBlock = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= blocks.length) return;
    const next = [...blocks];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setCollapsedIndices({});
    onChange(next);
  };

  const handleDuplicateBlock = (index: number) => {
    if (blocks.length >= maxBlocks) return;
    const copy: ScheduledExerciseItem = {
      ...blocks[index],
      exerciseId: `block-${Date.now().toString(36)}-${Math.random()
        .toString(36)
        .slice(2, 6)}`,
    };
    const next = [...blocks];
    next.splice(index + 1, 0, copy);
    setCollapsedIndices({});
    onChange(next);
  };

  const handleRemoveBlock = (index: number) => {
    setCollapsedIndices({});
    onChange(blocks.filter((_, idx) => idx !== index));
  };

  return (
    <div
      className={`rounded-[12px] border border-emerald-200/80 bg-emerald-50/35 dark:border-[#262626] dark:bg-[#191919] ${
        compact ? 'p-3 space-y-2.5' : 'p-3.5 space-y-3'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <Dumbbell
            className="h-4 w-4 shrink-0 text-emerald-700 dark:text-[#4ADE80]"
            aria-hidden="true"
          />
          <span className="font-display text-sm font-bold tabular-nums text-slate-900 dark:text-[#E5E5E5]">
            Exercices du programme ({blocks.length}/{maxBlocks})
          </span>
          <span className="text-[11px] text-slate-500 dark:text-[#8E8E8E]">
            · Glissez-déposez pour ajouter ou réorganiser
          </span>
        </div>

        {blocks.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 tabular-nums dark:text-[#4ADE80]">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {totalEstimatedSeconds > 0
                ? `Charge ~${formatClockMmSs(totalEstimatedSeconds)}`
                : `${blocks.length} exercice${blocks.length > 1 ? 's' : ''}`}
            </span>
            {onApplyDurationMinutes && totalEstimatedSeconds > 0 && (
              <button
                type="button"
                onClick={() => onApplyDurationMinutes(estimatedMinutes)}
                className="rounded-[6px] border border-emerald-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-50 dark:border-[#4ADE80]/40 dark:bg-[#141414] dark:text-[#4ADE80] dark:hover:bg-[#1F1F1F] tabular-nums cursor-pointer"
              >
                Appliquer ~{estimatedMinutes} min
              </button>
            )}
            {blocks.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  const allCollapsed = blocks.every(
                    (_, i) => collapsedIndices[i]
                  );
                  const next: Record<number, boolean> = {};
                  if (!allCollapsed) {
                    blocks.forEach((_, i) => {
                      next[i] = true;
                    });
                  }
                  setCollapsedIndices(next);
                }}
                className="rounded-[6px] border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:border-[#262626] dark:bg-[#161616] dark:text-[#A3A3A3] dark:hover:text-[#E5E5E5] cursor-pointer"
              >
                {blocks.every((_, i) => collapsedIndices[i])
                  ? 'Tout déplier'
                  : 'Tout plier'}
              </button>
            )}
          </div>
        )}
      </div>

      {onObjectiveChange && (
        <div>
          <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-[#A3A3A3]">
            <Target
              className="h-3.5 w-3.5 text-emerald-700 dark:text-[#4ADE80]"
              aria-hidden="true"
            />
            Objectif de la séance (optionnel)
          </label>
          <input
            type="text"
            maxLength={VALIDATION_LIMITS.SESSION_OBJECTIVE_MAX}
            value={objective ?? ''}
            onChange={(e) => onObjectiveChange(e.target.value)}
            placeholder="Ex. Circuit full body, Endurance & gainage..."
            className="mt-1 min-h-[38px] w-full rounded-[10px] border border-slate-300 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-[#262626] dark:bg-[#141414] dark:text-[#E5E5E5] dark:placeholder:text-[#525252] dark:focus:border-[#4ADE80]"
          />
        </div>
      )}

      {parsedFromSource.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-sky-200 bg-sky-50/80 px-3 py-2 text-xs text-sky-900 dark:border-sky-800/60 dark:bg-sky-950/35 dark:text-sky-100">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {parsedFromSource.length} exercice
            {parsedFromSource.length > 1 ? 's' : ''} détecté
            {parsedFromSource.length > 1 ? 's' : ''} dans le texte
          </span>
          <button
            type="button"
            onClick={handleConvertTextToBlocks}
            className="inline-flex min-h-[32px] items-center gap-1 rounded-[8px] bg-sky-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-sky-800 dark:bg-sky-500 dark:text-[#0A0A0A] dark:hover:bg-sky-400 cursor-pointer"
          >
            Convertir en blocs
          </button>
        </div>
      )}

      <div
        onDragOver={(e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect =
            dragState?.kind === 'block' ? 'move' : 'copy';
          if (blocks.length === 0) setDropTarget('append');
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            setDropTarget(null);
          }
        }}
        onDrop={(e) => handleDropAt(e, dropTarget ?? 'append')}
      >
        {blocks.length === 0 ? (
          <p
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
              e.dataTransfer.dropEffect = 'copy';
              setDropTarget('append');
            }}
            onDrop={(e) => handleDropAt(e, 'append')}
            className={`rounded-[10px] border-2 border-dashed px-3 py-3 text-xs transition-colors ${
              dragState || dropTarget === 'append'
                ? 'border-emerald-500 bg-emerald-50/75 text-emerald-800 dark:border-[#4ADE80] dark:bg-[#4ADE80]/10 dark:text-[#4ADE80]'
                : 'border-slate-300 bg-white/80 text-slate-600 dark:border-[#2C2C2C] dark:bg-[#141414] dark:text-[#A3A3A3]'
            }`}
          >
            {dragState
              ? 'Déposez l’exercice ici pour créer un bloc'
              : 'Insérez ou glissez-déposez chaque exercice sous forme de bloc (répétitions ou durée, tours, pauses et repos) pour piloter chaque étape directement avec le timer.'}
          </p>
        ) : (
          <div className="space-y-2.5">
            {blocks.map((item, idx) => {
              const catMeta = getExerciseCategoryMeta(item.category);
              const blockSec = estimateExerciseBlockSeconds(item);
              const libDetails = findExerciseLibraryDetails(
                item,
                libraryExercises
              );
              const isCollapsed = Boolean(collapsedIndices[idx]);
              const isDraggingThis =
                dragState?.kind === 'block' && dragState.index === idx;
              const showInsertBefore =
                dropTarget !== null &&
                dropTarget !== 'append' &&
                dropTarget.index === idx &&
                dropTarget.position === 'before' &&
                !(
                  dragState?.kind === 'block' &&
                  (dragState.index === idx || dragState.index === idx - 1)
                );
              const showInsertAfter =
                dropTarget !== null &&
                dropTarget !== 'append' &&
                dropTarget.index === idx &&
                dropTarget.position === 'after' &&
                !(
                  dragState?.kind === 'block' &&
                  (dragState.index === idx || dragState.index === idx + 1)
                );

              return (
                <div
                  key={`${item.exerciseId}-${idx}`}
                  draggable
                  onMouseDown={(e) => {
                    const targetEl = e.target as HTMLElement;
                    const isHandle = Boolean(
                      targetEl.closest('[data-drag-handle="true"]')
                    );
                    const isInteractive = Boolean(
                      targetEl.closest('input, textarea, select, button, label')
                    );
                    dragAllowedRef.current = isHandle || !isInteractive;
                  }}
                  onDragStart={(e) => {
                    if (!dragAllowedRef.current) {
                      e.preventDefault();
                      return;
                    }
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', `eblock:${idx}`);
                    setDragState({ kind: 'block', index: idx });
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    e.dataTransfer.dropEffect =
                      dragState?.kind === 'block' ? 'move' : 'copy';
                    const rect = e.currentTarget.getBoundingClientRect();
                    const position: 'before' | 'after' =
                      e.clientY - rect.top < rect.height / 2 ? 'before' : 'after';
                    setDropTarget((prev) =>
                      prev &&
                      prev !== 'append' &&
                      prev.index === idx &&
                      prev.position === position
                        ? prev
                        : { index: idx, position }
                    );
                  }}
                  onDrop={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const position: 'before' | 'after' =
                      e.clientY - rect.top < rect.height / 2 ? 'before' : 'after';
                    handleDropAt(e, { index: idx, position });
                  }}
                  onDragEnd={resetDragState}
                  className={`relative rounded-[12px] border bg-white p-3.5 shadow-2xs transition-all dark:bg-[#141414] ${
                    isDraggingThis
                      ? 'scale-[0.985] border-emerald-500 opacity-45 ring-2 ring-emerald-500/30 dark:border-[#4ADE80]'
                      : 'border-slate-200 dark:border-[#262626]'
                  }`}
                >
                  {showInsertBefore && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-2 left-2 right-2 z-10 h-1 rounded-full bg-emerald-600 shadow-xs dark:bg-[#4ADE80]"
                    />
                  )}
                  {showInsertAfter && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -bottom-2 left-2 right-2 z-10 h-1 rounded-full bg-emerald-600 shadow-xs dark:bg-[#4ADE80]"
                    />
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                      <span
                        data-drag-handle="true"
                        title="Glisser pour réorganiser"
                        className="inline-flex h-6 w-6 shrink-0 cursor-grab items-center justify-center rounded-[6px] text-slate-400 hover:bg-slate-100 hover:text-emerald-700 active:cursor-grabbing dark:text-[#737373] dark:hover:bg-[#262626] dark:hover:text-[#4ADE80]"
                      >
                        <GripVertical className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleBlockCollapsed(idx)}
                        aria-expanded={!isCollapsed}
                        aria-label={
                          isCollapsed
                            ? `Déplier ${item.name}`
                            : `Plier ${item.name}`
                        }
                        title={
                          isCollapsed
                            ? 'Déplier les paramètres'
                            : 'Plier les paramètres'
                        }
                        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-[#A3A3A3] dark:hover:bg-[#262626] dark:hover:text-[#E5E5E5] cursor-pointer"
                      >
                        {isCollapsed ? (
                          <ChevronRight className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                      <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] bg-slate-900 text-[11px] font-bold tabular-nums text-white dark:bg-[#4ADE80] dark:text-[#0A0A0A]">
                        {idx + 1}
                      </span>
                      <select
                        aria-label={`Catégorie de l’exercice ${idx + 1}`}
                        value={item.category}
                        onChange={(e) =>
                          handleUpdateField(
                            idx,
                            'category',
                            e.target.value as ExerciseCategory
                          )
                        }
                        className={`min-h-[24px] rounded-[6px] border px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer focus:outline-none ${catMeta.badgeClass}`}
                      >
                        <option value="strength">Renforcement</option>
                        <option value="running">Course</option>
                        <option value="mobility">Mobilité</option>
                      </select>
                      <span className="truncate font-display text-sm font-bold text-slate-900 dark:text-[#E5E5E5]">
                        {item.name || `Exercice ${idx + 1}`}
                      </span>
                      {isCollapsed ? (
                        <span className="hidden sm:inline truncate text-[11px] font-medium text-emerald-700 tabular-nums dark:text-[#4ADE80]">
                          · {formatExerciseParamsSummary(item)}
                        </span>
                      ) : (
                        <span className="text-[11px] font-semibold text-slate-500 tabular-nums dark:text-[#8E8E8E]">
                          {blockSec > 0
                            ? `~${formatClockMmSs(blockSec)}`
                            : 'Durée libre'}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveBlock(idx, -1)}
                        aria-label={`Monter l’exercice ${idx + 1}`}
                        title="Monter"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-35 dark:border-[#262626] dark:bg-[#1B1B1B] dark:text-[#A3A3A3] dark:hover:text-[#E5E5E5] cursor-pointer"
                      >
                        <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === blocks.length - 1}
                        onClick={() => handleMoveBlock(idx, 1)}
                        aria-label={`Descendre l’exercice ${idx + 1}`}
                        title="Descendre"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-35 dark:border-[#262626] dark:bg-[#1B1B1B] dark:text-[#A3A3A3] dark:hover:text-[#E5E5E5] cursor-pointer"
                      >
                        <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={blocks.length >= maxBlocks}
                        onClick={() => handleDuplicateBlock(idx)}
                        aria-label={`Dupliquer l’exercice ${idx + 1}`}
                        title="Dupliquer"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-35 dark:border-[#262626] dark:bg-[#1B1B1B] dark:text-[#A3A3A3] dark:hover:text-[#E5E5E5] cursor-pointer"
                      >
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveBlock(idx)}
                        aria-label={`Retirer l’exercice ${idx + 1}`}
                        title="Retirer"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] border border-slate-200 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 dark:border-[#262626] dark:bg-[#1B1B1B] dark:text-[#8E8E8E] dark:hover:bg-rose-950/40 dark:hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {!isCollapsed && (
                    <>
                      <div className="mt-2.5">
                        <input
                          type="text"
                          required
                          minLength={VALIDATION_LIMITS.EXERCISE_NAME_MIN}
                          maxLength={VALIDATION_LIMITS.EXERCISE_NAME_MAX}
                          value={item.name}
                          onChange={(e) =>
                            handleUpdateField(idx, 'name', e.target.value)
                          }
                          aria-label={`Nom de l’exercice ${idx + 1}`}
                          placeholder="Nom de l’exercice (ex. Squats gobelet, Fractionné 30/30...)"
                          className="min-h-[36px] w-full rounded-[8px] border border-slate-300 bg-slate-50/70 px-2.5 text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none dark:border-[#262626] dark:bg-[#1B1B1B] dark:text-[#E5E5E5] dark:placeholder:text-[#525252] dark:focus:border-[#4ADE80]"
                        />
                      </div>

                      <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-5">
                        <div>
                          <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-[#8E8E8E]">
                            Répétitions
                          </label>
                          <input
                            type="number"
                            min={VALIDATION_LIMITS.EXERCISE_REPS_MIN}
                            max={VALIDATION_LIMITS.EXERCISE_REPS_MAX}
                            value={item.repetitions}
                            onChange={(e) =>
                              handleUpdateField(
                                idx,
                                'repetitions',
                                Math.min(
                                  VALIDATION_LIMITS.EXERCISE_REPS_MAX,
                                  Math.max(
                                    VALIDATION_LIMITS.EXERCISE_REPS_MIN,
                                    Math.round(Number(e.target.value) || 0)
                                  )
                                )
                              )
                            }
                            className="mt-1 min-h-[34px] w-full rounded-[8px] border border-slate-300 bg-slate-50 px-2 text-xs font-semibold text-slate-900 tabular-nums focus:border-emerald-600 focus:bg-white focus:outline-none dark:border-[#262626] dark:bg-[#1B1B1B] dark:text-[#E5E5E5] dark:focus:border-[#4ADE80]"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-[#8E8E8E]">
                            Durée (sec)
                          </label>
                          <input
                            type="number"
                            min={VALIDATION_LIMITS.EXERCISE_DURATION_MIN}
                            max={VALIDATION_LIMITS.EXERCISE_DURATION_MAX}
                            value={item.durationSeconds}
                            onChange={(e) =>
                              handleUpdateField(
                                idx,
                                'durationSeconds',
                                Math.min(
                                  VALIDATION_LIMITS.EXERCISE_DURATION_MAX,
                                  Math.max(
                                    VALIDATION_LIMITS.EXERCISE_DURATION_MIN,
                                    Math.round(Number(e.target.value) || 0)
                                  )
                                )
                              )
                            }
                            className="mt-1 min-h-[34px] w-full rounded-[8px] border border-slate-300 bg-slate-50 px-2 text-xs font-semibold text-slate-900 tabular-nums focus:border-emerald-600 focus:bg-white focus:outline-none dark:border-[#262626] dark:bg-[#1B1B1B] dark:text-[#E5E5E5] dark:focus:border-[#4ADE80]"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-[#8E8E8E]">
                            Nb tours
                          </label>
                          <input
                            type="number"
                            min={VALIDATION_LIMITS.EXERCISE_ROUNDS_MIN}
                            max={VALIDATION_LIMITS.EXERCISE_ROUNDS_MAX}
                            value={item.setsOrRounds}
                            onChange={(e) =>
                              handleUpdateField(
                                idx,
                                'setsOrRounds',
                                Math.min(
                                  VALIDATION_LIMITS.EXERCISE_ROUNDS_MAX,
                                  Math.max(
                                    VALIDATION_LIMITS.EXERCISE_ROUNDS_MIN,
                                    Math.round(Number(e.target.value) || 1)
                                  )
                                )
                              )
                            }
                            className="mt-1 min-h-[34px] w-full rounded-[8px] border border-slate-300 bg-slate-50 px-2 text-xs font-semibold text-slate-900 tabular-nums focus:border-emerald-600 focus:bg-white focus:outline-none dark:border-[#262626] dark:bg-[#1B1B1B] dark:text-[#E5E5E5] dark:focus:border-[#4ADE80]"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-[#8E8E8E]">
                            Pause (sec)
                          </label>
                          <input
                            type="number"
                            min={VALIDATION_LIMITS.EXERCISE_PAUSE_MIN}
                            max={VALIDATION_LIMITS.EXERCISE_PAUSE_MAX}
                            value={item.intraSetPauseSeconds}
                            onChange={(e) =>
                              handleUpdateField(
                                idx,
                                'intraSetPauseSeconds',
                                Math.min(
                                  VALIDATION_LIMITS.EXERCISE_PAUSE_MAX,
                                  Math.max(
                                    VALIDATION_LIMITS.EXERCISE_PAUSE_MIN,
                                    Math.round(Number(e.target.value) || 0)
                                  )
                                )
                              )
                            }
                            className="mt-1 min-h-[34px] w-full rounded-[8px] border border-slate-300 bg-slate-50 px-2 text-xs font-semibold text-slate-900 tabular-nums focus:border-emerald-600 focus:bg-white focus:outline-none dark:border-[#262626] dark:bg-[#1B1B1B] dark:text-[#E5E5E5] dark:focus:border-[#4ADE80]"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-[#8E8E8E]">
                            Repos (sec)
                          </label>
                          <input
                            type="number"
                            min={VALIDATION_LIMITS.EXERCISE_REST_MIN}
                            max={VALIDATION_LIMITS.EXERCISE_REST_MAX}
                            value={item.restBetweenRoundsSeconds}
                            onChange={(e) =>
                              handleUpdateField(
                                idx,
                                'restBetweenRoundsSeconds',
                                Math.min(
                                  VALIDATION_LIMITS.EXERCISE_REST_MAX,
                                  Math.max(
                                    VALIDATION_LIMITS.EXERCISE_REST_MIN,
                                    Math.round(Number(e.target.value) || 0)
                                  )
                                )
                              )
                            }
                            className="mt-1 min-h-[34px] w-full rounded-[8px] border border-slate-300 bg-slate-50 px-2 text-xs font-semibold text-slate-900 tabular-nums focus:border-emerald-600 focus:bg-white focus:outline-none dark:border-[#262626] dark:bg-[#1B1B1B] dark:text-[#E5E5E5] dark:focus:border-[#4ADE80]"
                          />
                        </div>
                      </div>

                      <div className="mt-2.5 flex flex-col gap-1.5 sm:flex-row sm:items-center">
                        <input
                          type="text"
                          maxLength={VALIDATION_LIMITS.SESSION_EXERCISE_NOTES_MAX}
                          value={item.notes}
                          onChange={(e) =>
                            handleUpdateField(idx, 'notes', e.target.value)
                          }
                          placeholder="Consigne / charge / allure (ex. 12 kg, 90% VMA...)"
                          className="min-h-[34px] flex-1 rounded-[8px] border border-slate-200 bg-slate-50/70 px-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none dark:border-[#262626] dark:bg-[#1B1B1B] dark:text-[#E5E5E5] dark:placeholder:text-[#525252] dark:focus:border-[#4ADE80]"
                        />
                        <span className="shrink-0 text-[11px] font-medium text-emerald-700 tabular-nums dark:text-[#4ADE80]">
                          {formatExerciseParamsSummary(item)}
                        </span>
                      </div>

                      {libDetails?.description && (
                        <div className="mt-2 rounded-[8px] border border-slate-100 bg-slate-50/80 px-2.5 py-1.5 text-[11px] leading-relaxed text-slate-600 dark:border-[#262626] dark:bg-[#191919] dark:text-[#A3A3A3]">
                          <span className="font-semibold text-slate-700 dark:text-[#E5E5E5]">
                            Exécution &amp; posture :
                          </span>{' '}
                          {libDetails.description}
                          {libDetails.intensityHint && (
                            <span className="mt-1 block text-[10px] font-medium text-emerald-700 dark:text-[#4ADE80]">
                              Repère : {libDetails.intensityHint}
                            </span>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Action buttons: Add custom block or Pick from exercise library */}
      <div className="flex flex-wrap items-center gap-2 pt-0.5">
        <button
          type="button"
          disabled={blocks.length >= maxBlocks}
          onClick={handleAddBlankBlock}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-50 dark:bg-[#4ADE80] dark:text-[#0A0A0A] dark:hover:bg-[#22C55E] cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Ajouter un bloc d’exercice</span>
        </button>

        <button
          type="button"
          onClick={() => setShowLibraryPicker((prev) => !prev)}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-[#262626] dark:bg-[#141414] dark:text-[#E5E5E5] dark:hover:bg-[#242424] cursor-pointer"
        >
          <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
          <span>
            {showLibraryPicker
              ? 'Masquer la bibliothèque'
              : 'Choisir depuis la bibliothèque'}
          </span>
        </button>
      </div>

      {showLibraryPicker && (
        <div className="rounded-[12px] border border-slate-200 bg-white p-3 space-y-2.5 dark:border-[#262626] dark:bg-[#141414]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-800 dark:text-[#E5E5E5]">
              Insérer un exercice existant comme bloc
            </span>
            <button
              type="button"
              onClick={() => setShowLibraryPicker(false)}
              aria-label="Fermer la bibliothèque"
              className="flex h-7 w-7 items-center justify-center rounded-[6px] text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:text-[#8E8E8E] dark:hover:bg-[#262626] dark:hover:text-[#E5E5E5] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={librarySearch}
                onChange={(e) => setLibrarySearch(e.target.value)}
                placeholder="Rechercher un exercice..."
                className="min-h-[36px] w-full rounded-[8px] border border-slate-300 bg-slate-50 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none dark:border-[#262626] dark:bg-[#1B1B1B] dark:text-[#E5E5E5] dark:placeholder:text-[#525252] dark:focus:border-[#4ADE80]"
              />
            </div>

            <div className="flex flex-wrap gap-1">
              {(
                [
                  { id: 'all', label: 'Tous' },
                  { id: 'strength', label: 'Renfo' },
                  { id: 'running', label: 'Course' },
                  { id: 'mobility', label: 'Mobilité' },
                ] as const
              ).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setLibraryCategory(cat.id)}
                  className={`min-h-[32px] rounded-[8px] border px-2 py-1 text-[11px] font-semibold cursor-pointer transition-colors ${
                    libraryCategory === cat.id
                      ? 'border-emerald-700 bg-emerald-700 text-white dark:border-[#4ADE80] dark:bg-[#4ADE80] dark:text-[#0A0A0A]'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-900 dark:border-[#262626] dark:bg-[#1B1B1B] dark:text-[#A3A3A3] dark:hover:text-[#E5E5E5]'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-52 space-y-1.5 overflow-y-auto pr-0.5">
            {filteredPickerOptions.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500 dark:text-[#8E8E8E]">
                Aucun exercice trouvé.
              </p>
            ) : (
              filteredPickerOptions.map((opt) => {
                const meta = getExerciseCategoryMeta(opt.category);
                const isBeingDragged =
                  dragState?.kind === 'picker' && dragState.option.id === opt.id;
                const isDisabled = blocks.length >= maxBlocks;
                return (
                  <div
                    key={opt.id}
                    draggable={!isDisabled}
                    onMouseDown={(e) => {
                      const targetEl = e.target as HTMLElement;
                      dragAllowedRef.current = !targetEl.closest('button');
                    }}
                    onDragStart={(e) => {
                      if (isDisabled || !dragAllowedRef.current) {
                        e.preventDefault();
                        return;
                      }
                      e.dataTransfer.effectAllowed = 'copy';
                      e.dataTransfer.setData('text/plain', `picker:${opt.id}`);
                      setDragState({ kind: 'picker', option: opt });
                    }}
                    onDragEnd={resetDragState}
                    className={`group flex w-full items-center justify-between gap-2 rounded-[8px] border bg-slate-50/70 px-2.5 py-2 text-left transition-all select-none dark:bg-[#1B1B1B] ${
                      isDisabled
                        ? 'opacity-50 border-slate-200 dark:border-[#262626]'
                        : isBeingDragged
                          ? 'scale-[0.98] border-emerald-500 opacity-50 ring-2 ring-emerald-500/30 cursor-grabbing dark:border-[#4ADE80]'
                          : 'border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/50 cursor-grab active:cursor-grabbing dark:border-[#262626] dark:hover:border-[#4ADE80]/50 dark:hover:bg-[#4ADE80]/10'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        aria-hidden="true"
                        title="Glisser vers les blocs"
                        className="inline-flex shrink-0 items-center justify-center text-slate-300 group-hover:text-emerald-600 dark:text-[#525252] dark:group-hover:text-[#4ADE80]"
                      >
                        <GripVertical className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-xs font-semibold text-slate-900 dark:text-[#E5E5E5]">
                            {opt.name}
                          </span>
                          <span
                            className={`rounded-[6px] border px-1.5 py-0.2 text-[9px] font-semibold ${meta.badgeClass}`}
                          >
                            {meta.shortLabel}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[10px] text-slate-500 tabular-nums dark:text-[#8E8E8E]">
                          {formatExerciseParamsSummary(opt.defaultParams)}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isDisabled}
                      onClick={() => handleInsertFromLibrary(opt)}
                      aria-label={`Ajouter ${opt.name}`}
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-50 dark:bg-[#4ADE80] dark:text-[#0A0A0A] dark:hover:bg-[#22C55E] cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
