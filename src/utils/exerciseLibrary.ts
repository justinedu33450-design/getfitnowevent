import {
  ExerciseCategory,
  ExerciseGroup,
  ExerciseLibraryItem,
  ExerciseParams,
  ScheduledExerciseItem,
  VALIDATION_LIMITS,
} from '../types';

export interface StarterExerciseTemplate {
  presetId: string;
  name: string;
  category: ExerciseCategory;
  group: ExerciseGroup;
  targetObjectives: string[];
  description: string;
  defaultParams: ExerciseParams;
  intensityHint?: string;
}

export const EXERCISE_GROUP_ORDER: ExerciseGroup[] = [
  'upper_body',
  'lower_body',
  'core',
  'cardio',
  'running',
  'mobility',
];

export interface ExerciseGroupMeta {
  id: ExerciseGroup;
  numberPrefix: string;
  label: string;
  shortLabel: string;
  subtitle: string;
  defaultCategory: ExerciseCategory;
  badgeClass: string;
  sectionBorderClass: string;
  dotClass: string;
}

export function isValidExerciseGroup(value: unknown): value is ExerciseGroup {
  return (
    value === 'upper_body' ||
    value === 'lower_body' ||
    value === 'core' ||
    value === 'cardio' ||
    value === 'running' ||
    value === 'mobility'
  );
}

export function getDefaultGroupForCategory(
  category: ExerciseCategory
): ExerciseGroup {
  if (category === 'running') return 'running';
  if (category === 'mobility') return 'mobility';
  return 'upper_body';
}

export function getExerciseGroupMeta(group: ExerciseGroup): ExerciseGroupMeta {
  switch (group) {
    case 'upper_body':
      return {
        id: 'upper_body',
        numberPrefix: '1',
        label: 'Haut du corps',
        shortLabel: 'Haut du corps',
        subtitle: 'Pectoraux, Dos, Épaules, Bras',
        defaultCategory: 'strength',
        badgeClass:
          'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/80 dark:bg-amber-950/50 dark:text-amber-300',
        sectionBorderClass:
          'border-amber-200/80 dark:border-amber-900/50',
        dotClass: 'bg-amber-500',
      };
    case 'lower_body':
      return {
        id: 'lower_body',
        numberPrefix: '2',
        label: 'Bas du corps',
        shortLabel: 'Bas du corps',
        subtitle: 'Quadriceps, Ischio-jambiers, Fessiers, Mollets',
        defaultCategory: 'strength',
        badgeClass:
          'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/80 dark:bg-emerald-950/50 dark:text-emerald-300',
        sectionBorderClass:
          'border-emerald-200/80 dark:border-emerald-900/50',
        dotClass: 'bg-emerald-500',
      };
    case 'core':
      return {
        id: 'core',
        numberPrefix: '3',
        label: 'Abdos & Gainage',
        shortLabel: 'Abdos & Gainage',
        subtitle: 'Sangle abdominale profonde et superficielle',
        defaultCategory: 'strength',
        badgeClass:
          'border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800/80 dark:bg-indigo-950/50 dark:text-indigo-300',
        sectionBorderClass:
          'border-indigo-200/80 dark:border-indigo-900/50',
        dotClass: 'bg-indigo-500',
      };
    case 'cardio':
      return {
        id: 'cardio',
        numberPrefix: '4',
        label: 'Cardio & Conditioning',
        shortLabel: 'Cardio & Cond.',
        subtitle: 'Endurance, Explosivité, Dépense énergétique',
        defaultCategory: 'strength',
        badgeClass:
          'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/80 dark:bg-rose-950/50 dark:text-rose-300',
        sectionBorderClass:
          'border-rose-200/80 dark:border-rose-900/50',
        dotClass: 'bg-rose-500',
      };
    case 'running':
      return {
        id: 'running',
        numberPrefix: '5',
        label: 'Running spécifique',
        shortLabel: 'Running',
        subtitle: 'VMA, Seuil, Foulée & Endurance fondamentale',
        defaultCategory: 'running',
        badgeClass:
          'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800/80 dark:bg-sky-950/50 dark:text-sky-300',
        sectionBorderClass:
          'border-sky-200/80 dark:border-sky-900/50',
        dotClass: 'bg-sky-500',
      };
    case 'mobility':
      return {
        id: 'mobility',
        numberPrefix: '6',
        label: 'Mobilité & Prévention',
        shortLabel: 'Mobilité',
        subtitle: 'Articulations, Posture & Prévention blessures',
        defaultCategory: 'mobility',
        badgeClass:
          'border-violet-200 bg-violet-50 text-violet-800 dark:border-violet-800/80 dark:bg-violet-950/50 dark:text-violet-300',
        sectionBorderClass:
          'border-violet-200/80 dark:border-violet-900/50',
        dotClass: 'bg-violet-500',
      };
  }
}

export const EXERCISE_OBJECTIVE_OPTIONS: string[] = [
  'Force & Tonus',
  'Perte de poids',
  'Endurance running',
  'Vitesse & VMA',
  'Gainage & Posture',
  'Prévention blessures',
  'Remise en forme',
  'Explosivité',
];

export function getExerciseCategoryMeta(category: ExerciseCategory): {
  label: string;
  shortLabel: string;
  badgeClass: string;
  dotClass: string;
} {
  switch (category) {
    case 'strength':
      return {
        label: 'Renforcement musculaire',
        shortLabel: 'Renforcement',
        badgeClass:
          'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/80 dark:bg-amber-950/50 dark:text-amber-300',
        dotClass: 'bg-amber-500',
      };
    case 'running':
      return {
        label: 'Running spécifique',
        shortLabel: 'Running',
        badgeClass:
          'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800/80 dark:bg-sky-950/50 dark:text-sky-300',
        dotClass: 'bg-sky-500',
      };
    case 'mobility':
      return {
        label: 'Mobilité & Prévention',
        shortLabel: 'Mobilité',
        badgeClass:
          'border-violet-200 bg-violet-50 text-violet-800 dark:border-violet-800/80 dark:bg-violet-950/50 dark:text-violet-300',
        dotClass: 'bg-violet-500',
      };
  }
}

export const STARTER_EXERCISES: StarterExerciseTemplate[] = [
  // =========================================================================
  // MODÈLES EXISTANTS CONSERVÉS (18 modèles)
  // =========================================================================

  // --- RENFORCEMENT MUSCULAIRE EXISTANT ---
  {
    presetId: 'preset-squats-gobelet',
    name: 'Squats gobelet',
    category: 'strength',
    group: 'lower_body',
    targetObjectives: ['Force & Tonus', 'Perte de poids', 'Explosivité'],
    description:
      'Pieds largeur épaules, buste droit, descente contrôlée jusqu’à la parallèle puis poussée dynamique sur les talons.',
    defaultParams: {
      repetitions: 12,
      durationSeconds: 0,
      setsOrRounds: 4,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 75,
    },
    intensityHint: 'Charge modérée · Tempo 3-1-1',
  },
  {
    presetId: 'preset-fentes-marchees',
    name: 'Fentes alternées dynamiques',
    category: 'strength',
    group: 'lower_body',
    targetObjectives: [
      'Force & Tonus',
      'Endurance running',
      'Prévention blessures',
    ],
    description:
      'Grand pas vers l’avant ou en marchant, genou arrière proche du sol, stabilité du bassin sur toute la répétition.',
    defaultParams: {
      repetitions: 16,
      durationSeconds: 0,
      setsOrRounds: 3,
      intraSetPauseSeconds: 10,
      restBetweenRoundsSeconds: 60,
    },
    intensityHint: 'Poids de corps ou haltères légers',
  },
  {
    presetId: 'preset-pompes-controlees',
    name: 'Pompes classiques ou inclinées',
    category: 'strength',
    group: 'upper_body',
    targetObjectives: ['Force & Tonus', 'Remise en forme', 'Gainage & Posture'],
    description:
      'Corps aligné des chevilles aux épaules, coudes à 45°, poitrine frôlant le sol ou le support incliné.',
    defaultParams: {
      repetitions: 12,
      durationSeconds: 0,
      setsOrRounds: 4,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 60,
    },
    intensityHint: '2 rép en réserve',
  },
  {
    presetId: 'preset-gainage-planche',
    name: 'Gainage planche frontale',
    category: 'strength',
    group: 'core',
    targetObjectives: [
      'Gainage & Posture',
      'Prévention blessures',
      'Remise en forme',
    ],
    description:
      'Appui sur avant-bras, bassin neutre, fessiers et sangle abdominale engagés sans creuser le bas du dos.',
    defaultParams: {
      repetitions: 0,
      durationSeconds: 45,
      setsOrRounds: 4,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 45,
    },
    intensityHint: 'Respiration fluide continue',
  },
  {
    presetId: 'preset-gainage-lateral',
    name: 'Gainage latéral (droite / gauche)',
    category: 'strength',
    group: 'core',
    targetObjectives: ['Gainage & Posture', 'Prévention blessures'],
    description:
      'Alignement strict épaule-bassin-cheville, maintien actif du moyen fessier indispensable pour la foulée.',
    defaultParams: {
      repetitions: 0,
      durationSeconds: 35,
      setsOrRounds: 3,
      intraSetPauseSeconds: 10,
      restBetweenRoundsSeconds: 45,
    },
    intensityHint: '35 s par côté',
  },
  {
    presetId: 'preset-pont-fessier-unilateral',
    name: 'Pont fessier unilatéral (Hip Thrust)',
    category: 'strength',
    group: 'lower_body',
    targetObjectives: [
      'Force & Tonus',
      'Endurance running',
      'Prévention blessures',
    ],
    description:
      'Poussée sur un talon, extension complète de la hanche avec maintien 1 seconde en haut pour renforcer la chaîne postérieure.',
    defaultParams: {
      repetitions: 12,
      durationSeconds: 0,
      setsOrRounds: 3,
      intraSetPauseSeconds: 10,
      restBetweenRoundsSeconds: 60,
    },
    intensityHint: '12 rép par jambe',
  },
  {
    presetId: 'preset-rowing-elastique',
    name: 'Rowing haltères ou élastique',
    category: 'strength',
    group: 'upper_body',
    targetObjectives: ['Force & Tonus', 'Gainage & Posture', 'Remise en forme'],
    description:
      'Dos plat incliné à 45°, tirage vers les hanches en resserrant les omoplates pour ouvrir la cage thoracique.',
    defaultParams: {
      repetitions: 12,
      durationSeconds: 0,
      setsOrRounds: 4,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 60,
    },
    intensityHint: 'Contrôle excentrique 2 s',
  },
  {
    presetId: 'preset-souleve-terre-roumain',
    name: 'Soulevé de terre roumain',
    category: 'strength',
    group: 'lower_body',
    targetObjectives: ['Force & Tonus', 'Prévention blessures', 'Explosivité'],
    description:
      'Charnière de hanche avec genoux légèrement fléchis, étirement contrôlé des ischio-jambiers puis retour puissant.',
    defaultParams: {
      repetitions: 10,
      durationSeconds: 0,
      setsOrRounds: 4,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 75,
    },
    intensityHint: 'Dos neutre permanent',
  },
  {
    presetId: 'preset-chaise-isometrique',
    name: 'Chaise isométrique murale',
    category: 'strength',
    group: 'lower_body',
    targetObjectives: ['Force & Tonus', 'Perte de poids', 'Endurance running'],
    description:
      'Dos plaqué au mur, cuisses parallèles au sol, maintien isométrique pour l’endurance des quadriceps.',
    defaultParams: {
      repetitions: 0,
      durationSeconds: 45,
      setsOrRounds: 3,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 60,
    },
    intensityHint: 'Angle genou 90°',
  },

  // --- RUNNING SPECIFIQUE EXISTANT ---
  {
    presetId: 'preset-vma-30-30',
    name: 'Fractionné VMA 30/30',
    category: 'running',
    group: 'running',
    targetObjectives: ['Vitesse & VMA', 'Perte de poids', 'Endurance running'],
    description:
      'Blocs de 30 s d’effort soutenu à 100 % VMA suivis de 30 s de récupération active en trot léger.',
    defaultParams: {
      repetitions: 10,
      durationSeconds: 30,
      setsOrRounds: 2,
      intraSetPauseSeconds: 30,
      restBetweenRoundsSeconds: 180,
    },
    intensityHint: '95–105 % VMA · 2 blocs de 10',
  },
  {
    presetId: 'preset-gammes-montees-genoux',
    name: 'Gammes : Montées de genoux',
    category: 'running',
    group: 'running',
    targetObjectives: ['Vitesse & VMA', 'Explosivité', 'Prévention blessures'],
    description:
      'Travail de fréquence et d’attaque médio-pied, genoux montés à hauteur de hanche, bras actifs à 90°.',
    defaultParams: {
      repetitions: 0,
      durationSeconds: 25,
      setsOrRounds: 4,
      intraSetPauseSeconds: 20,
      restBetweenRoundsSeconds: 60,
    },
    intensityHint: 'Appuis courts et dynamiques',
  },
  {
    presetId: 'preset-gammes-talons-fesses',
    name: 'Gammes : Talons-fesses dynamiques',
    category: 'running',
    group: 'running',
    targetObjectives: ['Vitesse & VMA', 'Prévention blessures'],
    description:
      'Cycle arrière rapide sans projeter les genoux vers l’arrière, buste légèrement incliné vers l’avant.',
    defaultParams: {
      repetitions: 0,
      durationSeconds: 25,
      setsOrRounds: 4,
      intraSetPauseSeconds: 20,
      restBetweenRoundsSeconds: 60,
    },
    intensityHint: 'Cadence élevée',
  },
  {
    presetId: 'preset-foulees-bondissantes',
    name: 'Foulées bondissantes (Skipping)',
    category: 'running',
    group: 'running',
    targetObjectives: ['Explosivité', 'Vitesse & VMA', 'Force & Tonus'],
    description:
      'Projection vers l’avant et le haut avec extension complète de la cheville et du genou arrière.',
    defaultParams: {
      repetitions: 10,
      durationSeconds: 20,
      setsOrRounds: 4,
      intraSetPauseSeconds: 30,
      restBetweenRoundsSeconds: 90,
    },
    intensityHint: '10 bonds amples par série',
  },
  {
    presetId: 'preset-cotes-courtes',
    name: 'Sprint en côte courte (15 s)',
    category: 'running',
    group: 'running',
    targetObjectives: ['Explosivité', 'Vitesse & VMA', 'Force & Tonus'],
    description:
      'Montée dynamique sur pente de 6 à 8 % pour développer la puissance musculaire de poussée et l’économie de course.',
    defaultParams: {
      repetitions: 6,
      durationSeconds: 15,
      setsOrRounds: 2,
      intraSetPauseSeconds: 45,
      restBetweenRoundsSeconds: 180,
    },
    intensityHint: 'Retour en marchant / trot très lent',
  },
  {
    presetId: 'preset-allure-seuil',
    name: 'Travail d’allure seuil (Tempo)',
    category: 'running',
    group: 'running',
    targetObjectives: ['Endurance running', 'Vitesse & VMA'],
    description:
      'Maintien d’une allure soutenue mais contrôlée (82–88 % FCM / allure semi-marathon) avec régularité.',
    defaultParams: {
      repetitions: 0,
      durationSeconds: 480,
      setsOrRounds: 3,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 120,
    },
    intensityHint: '3 × 8 min au seuil · Récup 2 min',
  },
  {
    presetId: 'preset-footing-z2',
    name: 'Footing endurance fondamentale (Z2)',
    category: 'running',
    group: 'running',
    targetObjectives: ['Endurance running', 'Perte de poids', 'Remise en forme'],
    description:
      'Course continue à aisance respiratoire (capacité à tenir une conversation) pour développer la filière aérobie.',
    defaultParams: {
      repetitions: 0,
      durationSeconds: 1800,
      setsOrRounds: 1,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 0,
    },
    intensityHint: '65–75 % FCM · Zone 2',
  },

  // --- MOBILITE & PREVENTION EXISTANT ---
  {
    presetId: 'preset-proprioception-cheville',
    name: 'Proprioception cheville unipodale',
    category: 'mobility',
    group: 'mobility',
    targetObjectives: ['Prévention blessures', 'Endurance running'],
    description:
      'Équilibre sur un pied (genou déverrouillé), maintien de la voûte plantaire, progression possible yeux fermés.',
    defaultParams: {
      repetitions: 0,
      durationSeconds: 40,
      setsOrRounds: 3,
      intraSetPauseSeconds: 15,
      restBetweenRoundsSeconds: 45,
    },
    intensityHint: '40 s par pied',
  },
  {
    presetId: 'preset-mobilite-hanches',
    name: 'Mobilité hanches & psoas actif',
    category: 'mobility',
    group: 'mobility',
    targetObjectives: [
      'Prévention blessures',
      'Gainage & Posture',
      'Remise en forme',
    ],
    description:
      'Transitions contrôlées en fente basse et rotations thoraciques pour libérer l’extension de hanche.',
    defaultParams: {
      repetitions: 10,
      durationSeconds: 30,
      setsOrRounds: 2,
      intraSetPauseSeconds: 10,
      restBetweenRoundsSeconds: 30,
    },
    intensityHint: 'Amplitude progressive sans à-coups',
  },

  // =========================================================================
  // 1. HAUT DU CORPS (Pectoraux, Dos, Épaules, Bras) — 12 nouveaux exercices
  // =========================================================================
  {
    presetId: 'preset-upper-pompes-classiques',
    name: 'Pompes classiques (Poids du corps)',
    category: 'strength',
    group: 'upper_body',
    targetObjectives: ['Force & Tonus', 'Gainage & Posture', 'Remise en forme'],
    description:
      'Mains légèrement plus larges que les épaules, corps gainé des talons à la tête. Fléchis les coudes à 45° du buste pour descendre la poitrine près du sol, puis pousse fort en expirant. (Option : sur les genoux).',
    defaultParams: {
      repetitions: 12,
      durationSeconds: 0,
      setsOrRounds: 4,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 60,
    },
    intensityHint: 'Poids du corps',
  },
  {
    presetId: 'preset-upper-pompes-inclinees',
    name: 'Pompes inclinées (Poids du corps)',
    category: 'strength',
    group: 'upper_body',
    targetObjectives: ['Force & Tonus', 'Remise en forme', 'Gainage & Posture'],
    description:
      'Mains posées sur un support surélevé (banc, table basse, mur). Descends la poitrine vers le bord du support en gardant les abdos serrés, puis repousse. Idéal pour débuter ou cibler le bas des pectoraux.',
    defaultParams: {
      repetitions: 12,
      durationSeconds: 0,
      setsOrRounds: 3,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 60,
    },
    intensityHint: 'Poids du corps',
  },
  {
    presetId: 'preset-upper-pompes-diamant',
    name: 'Pompes serrées / diamant (Poids du corps)',
    category: 'strength',
    group: 'upper_body',
    targetObjectives: ['Force & Tonus', 'Gainage & Posture'],
    description:
      'Mains rapprochées sous la poitrine (pouces et index formant un triangle). Fléchis les coudes en les gardant près des côtes pour cibler intensément les triceps et l’intérieur des pectoraux.',
    defaultParams: {
      repetitions: 10,
      durationSeconds: 0,
      setsOrRounds: 3,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 75,
    },
    intensityHint: 'Poids du corps',
  },
  {
    presetId: 'preset-upper-dips-chaise',
    name: 'Dips sur chaise ou banc (Poids du corps)',
    category: 'strength',
    group: 'upper_body',
    targetObjectives: ['Force & Tonus', 'Remise en forme'],
    description:
      'Dos au support, paumes posées sur le bord, jambes fléchies (facile) ou tendues (difficile). Fléchis les coudes vers l’arrière jusqu’à 90° en gardant le dos proche du support, puis remonte.',
    defaultParams: {
      repetitions: 12,
      durationSeconds: 0,
      setsOrRounds: 3,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 60,
    },
    intensityHint: 'Poids du corps',
  },
  {
    presetId: 'preset-upper-pike-pushups',
    name: 'Pike Push-ups / Pompes piquées (Poids du corps)',
    category: 'strength',
    group: 'upper_body',
    targetObjectives: ['Force & Tonus', 'Explosivité', 'Gainage & Posture'],
    description:
      'En position de « V » inversé (fesses hautes, jambes et bras tendus). Fléchis les coudes pour amener le sommet du crâne vers le sol entre les mains, puis repousse pour cibler les épaules (deltoïdes).',
    defaultParams: {
      repetitions: 10,
      durationSeconds: 0,
      setsOrRounds: 3,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 75,
    },
    intensityHint: 'Poids du corps',
  },
  {
    presetId: 'preset-upper-superman-sol',
    name: 'Superman au sol (Poids du corps)',
    category: 'strength',
    group: 'upper_body',
    targetObjectives: [
      'Gainage & Posture',
      'Prévention blessures',
      'Remise en forme',
    ],
    description:
      'Allongé sur le ventre, bras tendus devant toi. Décolle simultanément la poitrine, les bras et les jambes de quelques centimètres en contractant les lombaires et les fessiers. Tiens 2 secondes et relâche.',
    defaultParams: {
      repetitions: 12,
      durationSeconds: 0,
      setsOrRounds: 3,
      intraSetPauseSeconds: 2,
      restBetweenRoundsSeconds: 45,
    },
    intensityHint: 'Poids du corps · Maintien 2 s',
  },
  {
    presetId: 'preset-upper-tirage-poitrine',
    name: 'Tirage poitrine / Rowing assis (Élastique)',
    category: 'strength',
    group: 'upper_body',
    targetObjectives: ['Force & Tonus', 'Gainage & Posture', 'Remise en forme'],
    description:
      'Assis jambes tendues, passe l’élastique sous la plante des pieds. Tire les poignées vers le nombril en serrant fort les omoplates et en gardant le dos droit, puis contrôle le retour.',
    defaultParams: {
      repetitions: 12,
      durationSeconds: 0,
      setsOrRounds: 4,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 60,
    },
    intensityHint: 'Élastique',
  },
  {
    presetId: 'preset-upper-tirage-vertical',
    name: 'Tirage vertical / Lat Pulldown (Élastique)',
    category: 'strength',
    group: 'upper_body',
    targetObjectives: ['Force & Tonus', 'Gainage & Posture'],
    description:
      'Fixe l’élastique en hauteur (haut d’une porte) ou tiens-le bras tendus au-dessus de la tête. Tire les coudes vers les flancs en écartant légèrement les mains pour engager le grand dorsal.',
    defaultParams: {
      repetitions: 12,
      durationSeconds: 0,
      setsOrRounds: 4,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 60,
    },
    intensityHint: 'Élastique',
  },
  {
    presetId: 'preset-upper-band-pull-apart',
    name: 'Écarté arrière / Band Pull-Apart (Élastique)',
    category: 'strength',
    group: 'upper_body',
    targetObjectives: ['Gainage & Posture', 'Prévention blessures', 'Force & Tonus'],
    description:
      'Debout, bras tendus devant toi à hauteur d’épaules, tiens l’élastique en pronation. Écarte les mains sur les côtés jusqu’à ce que la bande touche ta poitrine, en serrant les omoplates.',
    defaultParams: {
      repetitions: 15,
      durationSeconds: 0,
      setsOrRounds: 3,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 45,
    },
    intensityHint: 'Élastique',
  },
  {
    presetId: 'preset-upper-developpe-militaire',
    name: 'Développé militaire debout (Élastique)',
    category: 'strength',
    group: 'upper_body',
    targetObjectives: ['Force & Tonus', 'Gainage & Posture'],
    description:
      'Debout sur le milieu de l’élastique, mains à hauteur d’épaules, paumes vers l’avant. Pousse les mains verticalement au-dessus de la tête jusqu’à l’extension complète sans cambrer le dos.',
    defaultParams: {
      repetitions: 12,
      durationSeconds: 0,
      setsOrRounds: 4,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 60,
    },
    intensityHint: 'Élastique',
  },
  {
    presetId: 'preset-upper-elevations-laterales',
    name: 'Élévations latérales (Élastique)',
    category: 'strength',
    group: 'upper_body',
    targetObjectives: ['Force & Tonus', 'Remise en forme'],
    description:
      'Un pied sur l’élastique, bras le long du corps. Lève les bras tendus (coudes légèrement souples) sur les côtés jusqu’à l’horizontale pour isoler le faisceau moyen des épaules.',
    defaultParams: {
      repetitions: 15,
      durationSeconds: 0,
      setsOrRounds: 3,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 45,
    },
    intensityHint: 'Élastique',
  },
  {
    presetId: 'preset-upper-curl-biceps',
    name: 'Curl biceps (Élastique)',
    category: 'strength',
    group: 'upper_body',
    targetObjectives: ['Force & Tonus', 'Remise en forme'],
    description:
      'Debout les deux pieds sur l’élastique, paumes vers l’avant, coudes collés aux côtes. Fléchis les avant-bras pour amener les mains vers les épaules, puis redescends lentement.',
    defaultParams: {
      repetitions: 12,
      durationSeconds: 0,
      setsOrRounds: 3,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 60,
    },
    intensityHint: 'Élastique',
  },

  // =========================================================================
  // 2. BAS DU CORPS (Quadriceps, Ischio-jambiers, Fessiers, Mollets) — 12
  // =========================================================================
  {
    presetId: 'preset-lower-air-squat',
    name: 'Squat au poids du corps (Air Squat)',
    category: 'strength',
    group: 'lower_body',
    targetObjectives: ['Force & Tonus', 'Perte de poids', 'Remise en forme'],
    description:
      'Pieds largeur d’épaules, pointes légèrement vers l’extérieur. Pousse les fesses vers l’arrière et fléchis les genoux jusqu’à avoir les cuisses parallèles au sol, dos droit, puis remonte en poussant dans les talons.',
    defaultParams: {
      repetitions: 15,
      durationSeconds: 0,
      setsOrRounds: 4,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 60,
    },
    intensityHint: 'Poids du corps',
  },
  {
    presetId: 'preset-lower-squat-elastique',
    name: 'Squat avec élastique (Élastique)',
    category: 'strength',
    group: 'lower_body',
    targetObjectives: ['Force & Tonus', 'Prévention blessures', 'Endurance running'],
    description:
      'Place un mini-élastique juste au-dessus des genoux (ou passe un grand élastique sous les pieds et sur les épaules). Réalise un squat classique en poussant constamment les genoux vers l’extérieur contre la résistance.',
    defaultParams: {
      repetitions: 15,
      durationSeconds: 0,
      setsOrRounds: 4,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 60,
    },
    intensityHint: 'Élastique',
  },
  {
    presetId: 'preset-lower-fentes-avant',
    name: 'Fentes avant alternées (Poids du corps)',
    category: 'strength',
    group: 'lower_body',
    targetObjectives: ['Force & Tonus', 'Endurance running', 'Perte de poids'],
    description:
      'Fais un grand pas en avant et fléchis les deux jambes à 90° (le genou arrière frôle le sol sans le toucher, le genou avant reste aligné avec la cheville). Repousse sur la jambe avant pour revenir debout.',
    defaultParams: {
      repetitions: 16,
      durationSeconds: 0,
      setsOrRounds: 3,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 60,
    },
    intensityHint: 'Poids du corps · 8 par jambe',
  },
  {
    presetId: 'preset-lower-fentes-arriere',
    name: 'Fentes arrière (Poids du corps)',
    category: 'strength',
    group: 'lower_body',
    targetObjectives: ['Force & Tonus', 'Prévention blessures', 'Remise en forme'],
    description:
      'Même principe que la fente avant, mais en reculant un pied. Ce mouvement sollicite davantage les fessiers et soulage la pression sur l’articulation du genou.',
    defaultParams: {
      repetitions: 16,
      durationSeconds: 0,
      setsOrRounds: 3,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 60,
    },
    intensityHint: 'Poids du corps · 8 par jambe',
  },
  {
    presetId: 'preset-lower-squat-bulgare',
    name: 'Squat bulgare (Poids du corps)',
    category: 'strength',
    group: 'lower_body',
    targetObjectives: ['Force & Tonus', 'Explosivité', 'Endurance running'],
    description:
      'Dos à une chaise ou un canapé, pose le dessus d’un pied sur le support derrière toi. Fléchis la jambe avant jusqu’à ce que la cuisse soit parallèle au sol, puis remonte.',
    defaultParams: {
      repetitions: 10,
      durationSeconds: 0,
      setsOrRounds: 3,
      intraSetPauseSeconds: 15,
      restBetweenRoundsSeconds: 75,
    },
    intensityHint: 'Poids du corps · 10 par jambe',
  },
  {
    presetId: 'preset-lower-pont-fessier',
    name: 'Pont fessier / Glute Bridge (Poids du corps ou Élastique)',
    category: 'strength',
    group: 'lower_body',
    targetObjectives: ['Force & Tonus', 'Prévention blessures', 'Gainage & Posture'],
    description:
      'Allongé sur le dos, genoux fléchis, pieds à plat au sol (élastique au-dessus des genoux en option). Pousse dans les talons pour lever le bassin vers le plafond en contractant fort les fessiers en haut.',
    defaultParams: {
      repetitions: 15,
      durationSeconds: 0,
      setsOrRounds: 4,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 45,
    },
    intensityHint: 'Poids du corps ou Élastique',
  },
  {
    presetId: 'preset-lower-hip-thrust-sureleve',
    name: 'Hip Thrust surélevé (Poids du corps ou Élastique)',
    category: 'strength',
    group: 'lower_body',
    targetObjectives: ['Force & Tonus', 'Explosivité', 'Endurance running'],
    description:
      'Haut du dos appuyé contre le bord d’un canapé ou d’un banc, pieds au sol. Descends le bassin vers le sol puis remonte explosivement jusqu’à aligner épaules, hanches et genoux.',
    defaultParams: {
      repetitions: 12,
      durationSeconds: 0,
      setsOrRounds: 4,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 60,
    },
    intensityHint: 'Poids du corps ou Élastique',
  },
  {
    presetId: 'preset-lower-souleve-jambes-tendues',
    name: 'Soulevé de terre jambes tendues (Élastique)',
    category: 'strength',
    group: 'lower_body',
    targetObjectives: ['Force & Tonus', 'Prévention blessures', 'Gainage & Posture'],
    description:
      'Debout sur l’élastique, attrape les extrémités bas sur la bande. Garde le dos plat et les genoux légèrement déverrouillés, penche le buste en avant en poussant les hanches en arrière (étirement des ischios), puis redresse-toi.',
    defaultParams: {
      repetitions: 12,
      durationSeconds: 0,
      setsOrRounds: 4,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 60,
    },
    intensityHint: 'Élastique',
  },
  {
    presetId: 'preset-lower-crab-walk',
    name: 'Marche latérale / Crab Walk (Élastique)',
    category: 'strength',
    group: 'lower_body',
    targetObjectives: ['Prévention blessures', 'Endurance running', 'Force & Tonus'],
    description:
      'Mini-élastique autour des chevilles ou au-dessus des genoux, en position de demi-squat. Fais des pas chassés sur le côté en maintenant une tension constante dans la bande pour cibler le moyen fessier.',
    defaultParams: {
      repetitions: 20,
      durationSeconds: 0,
      setsOrRounds: 3,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 45,
    },
    intensityHint: 'Élastique · 10 pas par sens',
  },
  {
    presetId: 'preset-lower-wall-sit',
    name: 'Chaise contre un mur / Wall Sit (Poids du corps)',
    category: 'strength',
    group: 'lower_body',
    targetObjectives: ['Force & Tonus', 'Endurance running', 'Perte de poids'],
    description:
      'Dos plaqué contre un mur, descends jusqu’à former un angle de 90° aux genoux et aux hanches. Maintiens la position statique en respirant calmement.',
    defaultParams: {
      repetitions: 0,
      durationSeconds: 45,
      setsOrRounds: 3,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 60,
    },
    intensityHint: 'Poids du corps',
  },
  {
    presetId: 'preset-lower-kickback-fessier',
    name: 'Kickback fessier à quatre pattes (Poids du corps ou Élastique)',
    category: 'strength',
    group: 'lower_body',
    targetObjectives: ['Force & Tonus', 'Remise en forme', 'Prévention blessures'],
    description:
      'À quatre pattes (élastique passé autour d’un pied et maintenu sous les mains). Pousse le talon vers l’arrière et le haut jusqu’à l’extension complète de la hanche sans creuser le bas du dos.',
    defaultParams: {
      repetitions: 15,
      durationSeconds: 0,
      setsOrRounds: 3,
      intraSetPauseSeconds: 10,
      restBetweenRoundsSeconds: 45,
    },
    intensityHint: 'Poids du corps ou Élastique · par jambe',
  },
  {
    presetId: 'preset-lower-extensions-mollets',
    name: 'Extensions de mollets debout (Poids du corps)',
    category: 'strength',
    group: 'lower_body',
    targetObjectives: ['Endurance running', 'Prévention blessures', 'Explosivité'],
    description:
      'Debout (ou sur le bord d’une marche pour plus d’amplitude), monte sur la pointe des pieds le plus haut possible, marque une pause d’une seconde, puis redescends lentement.',
    defaultParams: {
      repetitions: 20,
      durationSeconds: 0,
      setsOrRounds: 3,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 45,
    },
    intensityHint: 'Poids du corps · Pause 1 s en haut',
  },

  // =========================================================================
  // 3. ABDOS & GAINAGE (Sangle abdominale profonde et superficielle) — 12
  // =========================================================================
  {
    presetId: 'preset-core-planche-faciale',
    name: 'Planche faciale / Gainage ventral (Poids du corps)',
    category: 'strength',
    group: 'core',
    targetObjectives: ['Gainage & Posture', 'Prévention blessures', 'Remise en forme'],
    description:
      'En appui sur les avant-bras (coudes sous les épaules) et les pointes de pieds. Rétroverse le bassin (rentre le coccyx), serre les fessiers et aspire le nombril pour garder le corps parfaitement aligné.',
    defaultParams: {
      repetitions: 0,
      durationSeconds: 45,
      setsOrRounds: 4,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 45,
    },
    intensityHint: 'Poids du corps',
  },
  {
    presetId: 'preset-core-planche-laterale',
    name: 'Planche latérale / Gainage oblique (Poids du corps)',
    category: 'strength',
    group: 'core',
    targetObjectives: ['Gainage & Posture', 'Prévention blessures'],
    description:
      'En appui sur un avant-bras et le bord externe du pied, corps de profil. Décolle les hanches du sol pour aligner chevilles, bassin et épaules. (Option : genou inférieur au sol).',
    defaultParams: {
      repetitions: 0,
      durationSeconds: 30,
      setsOrRounds: 3,
      intraSetPauseSeconds: 10,
      restBetweenRoundsSeconds: 45,
    },
    intensityHint: 'Poids du corps · 30 s par côté',
  },
  {
    presetId: 'preset-core-dead-bug',
    name: 'Dead Bug / Insecte mort (Poids du corps)',
    category: 'strength',
    group: 'core',
    targetObjectives: ['Gainage & Posture', 'Prévention blessures', 'Remise en forme'],
    description:
      'Allongé sur le dos, bas du dos plaqué au sol, bras tendus vers le plafond et jambes fléchies à 90°. Tends simultanément un bras vers l’arrière et la jambe opposée près du sol en expirant, puis reviens sans décoller les lombaires.',
    defaultParams: {
      repetitions: 12,
      durationSeconds: 0,
      setsOrRounds: 3,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 45,
    },
    intensityHint: 'Poids du corps · Alterné',
  },
  {
    presetId: 'preset-core-bird-dog',
    name: 'Bird-Dog / Chien-oiseau (Poids du corps)',
    category: 'strength',
    group: 'core',
    targetObjectives: ['Gainage & Posture', 'Prévention blessures'],
    description:
      'À quatre pattes, dos neutre et nuque alignée. Tends simultanément un bras devant toi et la jambe opposée vers l’arrière sans basculer le bassin, maintiens 2 secondes puis change de côté.',
    defaultParams: {
      repetitions: 12,
      durationSeconds: 0,
      setsOrRounds: 3,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 45,
    },
    intensityHint: 'Poids du corps · 6 par côté',
  },
  {
    presetId: 'preset-core-crunch-classique',
    name: 'Crunch classique contrôlé (Poids du corps)',
    category: 'strength',
    group: 'core',
    targetObjectives: ['Force & Tonus', 'Gainage & Posture', 'Remise en forme'],
    description:
      'Allongé sur le dos, genoux fléchis, mains légères aux tempes. Enroule le haut du buste en décollant uniquement les omoplates vers le plafond en expirant, sans tirer sur la nuque, puis redescends en contrôle.',
    defaultParams: {
      repetitions: 15,
      durationSeconds: 0,
      setsOrRounds: 3,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 45,
    },
    intensityHint: 'Poids du corps',
  },
  {
    presetId: 'preset-core-crunch-bicyclette',
    name: 'Crunch bicyclette (Poids du corps)',
    category: 'strength',
    group: 'core',
    targetObjectives: ['Gainage & Posture', 'Perte de poids', 'Force & Tonus'],
    description:
      'Allongé sur le dos, épaules décollées, alterne une rotation du buste pour rapprocher un coude du genou opposé pendant que l’autre jambe s’allonge à quelques centimètres du sol, en rythme contrôlé.',
    defaultParams: {
      repetitions: 20,
      durationSeconds: 0,
      setsOrRounds: 3,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 45,
    },
    intensityHint: 'Poids du corps · 10 par côté',
  },
  {
    presetId: 'preset-core-releves-jambes',
    name: 'Relevés de jambes au sol (Poids du corps)',
    category: 'strength',
    group: 'core',
    targetObjectives: ['Force & Tonus', 'Gainage & Posture'],
    description:
      'Allongé sur le dos, mains le long du corps ou sous le bassin, bas du dos plaqué au sol. Monte les jambes tendues (ou légèrement fléchies) à la verticale puis redescends lentement sans toucher le sol ni cambrer.',
    defaultParams: {
      repetitions: 12,
      durationSeconds: 0,
      setsOrRounds: 3,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 60,
    },
    intensityHint: 'Poids du corps',
  },
  {
    presetId: 'preset-core-russian-twist',
    name: 'Russian Twist / Rotation russe (Poids du corps ou Élastique)',
    category: 'strength',
    group: 'core',
    targetObjectives: ['Gainage & Posture', 'Perte de poids', 'Force & Tonus'],
    description:
      'Assis buste incliné à 45°, dos droit, talons au sol ou décollés. Effectue des rotations contrôlées du tronc de droite à gauche en pivotant les épaules pour solliciter les obliques (résistance possible avec élastique).',
    defaultParams: {
      repetitions: 20,
      durationSeconds: 0,
      setsOrRounds: 3,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 45,
    },
    intensityHint: 'Poids du corps ou Élastique',
  },
  {
    presetId: 'preset-core-hollow-body',
    name: 'Hollow Body Hold / Posture de la banane (Poids du corps)',
    category: 'strength',
    group: 'core',
    targetObjectives: ['Gainage & Posture', 'Force & Tonus', 'Prévention blessures'],
    description:
      'Allongé sur le dos, lombaires fermement pressées dans le sol. Décolle les omoplates et les jambes tendues de quelques centimètres, bras tendus derrière les oreilles, et maintiens la tension abdominale.',
    defaultParams: {
      repetitions: 0,
      durationSeconds: 30,
      setsOrRounds: 4,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 45,
    },
    intensityHint: 'Poids du corps',
  },
  {
    presetId: 'preset-core-shoulder-taps',
    name: 'Planche avec toucher d\'épaules / Shoulder Taps (Poids du corps)',
    category: 'strength',
    group: 'core',
    targetObjectives: ['Gainage & Posture', 'Force & Tonus', 'Endurance running'],
    description:
      'En position de planche haute sur les mains, pieds légèrement écartés pour la stabilité. Touche alternativement l’épaule opposée avec une main en gardant les hanches totalement immobiles et parallèles au sol.',
    defaultParams: {
      repetitions: 16,
      durationSeconds: 0,
      setsOrRounds: 3,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 45,
    },
    intensityHint: 'Poids du corps · Anti-rotation',
  },
  {
    presetId: 'preset-core-pallof-press',
    name: 'Pallof Press / Gainage anti-rotation (Élastique)',
    category: 'strength',
    group: 'core',
    targetObjectives: ['Gainage & Posture', 'Prévention blessures', 'Endurance running'],
    description:
      'Debout de profil par rapport au point d’ancrage de l’élastique, tiens la bande à deux mains contre le sternum. Pousse les bras droits devant toi en résistant à la rotation du buste, tiens 2 secondes et ramène.',
    defaultParams: {
      repetitions: 10,
      durationSeconds: 0,
      setsOrRounds: 3,
      intraSetPauseSeconds: 10,
      restBetweenRoundsSeconds: 45,
    },
    intensityHint: 'Élastique · 10 par côté',
  },
  {
    presetId: 'preset-core-crunch-genoux-elastique',
    name: 'Crunch à genoux / Ab Pulldown (Élastique)',
    category: 'strength',
    group: 'core',
    targetObjectives: ['Force & Tonus', 'Gainage & Posture'],
    description:
      'À genoux dos au point d’ancrage haut, tiens l’élastique de chaque côté de la tête. Enroule le buste vers les cuisses en contractant fort les abdominaux sans bouger les hanches, puis remonte en contrôlant.',
    defaultParams: {
      repetitions: 15,
      durationSeconds: 0,
      setsOrRounds: 3,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 60,
    },
    intensityHint: 'Élastique',
  },

  // =========================================================================
  // 4. CARDIO & CONDITIONING (Endurance, Explosivité, Dépense énergétique) — 12
  // =========================================================================
  {
    presetId: 'preset-cardio-jumping-jacks',
    name: 'Jumping Jacks (Poids du corps)',
    category: 'strength',
    group: 'cardio',
    targetObjectives: ['Perte de poids', 'Remise en forme', 'Endurance running'],
    description:
      'Départ pieds joints et bras le long du corps. Saute en écartant simultanément les jambes et en levant les bras au-dessus de la tête, puis reviens souplement sur l’avant-pied en rythme soutenu.',
    defaultParams: {
      repetitions: 0,
      durationSeconds: 40,
      setsOrRounds: 4,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 20,
    },
    intensityHint: 'Poids du corps',
  },
  {
    presetId: 'preset-cardio-montees-genoux',
    name: 'Montées de genoux / High Knees (Poids du corps)',
    category: 'strength',
    group: 'cardio',
    targetObjectives: ['Vitesse & VMA', 'Perte de poids', 'Explosivité'],
    description:
      'Course sur place dynamique en montant alternativement chaque genou à hauteur de hanche. Appuis courts sur l’avant-pied, buste droit et bras actifs à 90° pour élever rapidement la fréquence cardiaque.',
    defaultParams: {
      repetitions: 0,
      durationSeconds: 30,
      setsOrRounds: 4,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 30,
    },
    intensityHint: 'Poids du corps',
  },
  {
    presetId: 'preset-cardio-talons-fesses',
    name: 'Talons-fesses (Poids du corps)',
    category: 'strength',
    group: 'cardio',
    targetObjectives: ['Endurance running', 'Perte de poids', 'Remise en forme'],
    description:
      'Trot dynamique sur place en ramenant rapidement chaque talon vers la fesse correspondante sans projeter le genou vers l’avant. Garde les épaules relâchées et un rythme régulier.',
    defaultParams: {
      repetitions: 0,
      durationSeconds: 30,
      setsOrRounds: 4,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 30,
    },
    intensityHint: 'Poids du corps',
  },
  {
    presetId: 'preset-cardio-mountain-climbers',
    name: 'Mountain Climbers / Grimpeur (Poids du corps)',
    category: 'strength',
    group: 'cardio',
    targetObjectives: ['Perte de poids', 'Gainage & Posture', 'Explosivité'],
    description:
      'En position de planche haute sur les mains, épaules au-dessus des poignets. Ramène alternativement chaque genou vers la poitrine de manière rapide et fluide tout en maintenant le bassin stable et les abdos serrés.',
    defaultParams: {
      repetitions: 0,
      durationSeconds: 30,
      setsOrRounds: 4,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 30,
    },
    intensityHint: 'Poids du corps',
  },
  {
    presetId: 'preset-cardio-burpees',
    name: 'Burpees (Poids du corps)',
    category: 'strength',
    group: 'cardio',
    targetObjectives: ['Perte de poids', 'Explosivité', 'Endurance running'],
    description:
      'Accroupis-toi mains au sol, passe en planche d’un bond (option sans pompe ou avec poitrine au sol), ramène les pieds près des mains puis enchaîne avec un saut vertical bras tendus vers le haut.',
    defaultParams: {
      repetitions: 10,
      durationSeconds: 0,
      setsOrRounds: 4,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 60,
    },
    intensityHint: 'Poids du corps',
  },
  {
    presetId: 'preset-cardio-squat-jumps',
    name: 'Squat Jumps / Squats sautés (Poids du corps)',
    category: 'strength',
    group: 'cardio',
    targetObjectives: ['Explosivité', 'Force & Tonus', 'Perte de poids'],
    description:
      'Descends en squat contrôlé puis pousse explosivement sur les jambes pour décoller du sol. Amortis la réception souplement sur l’avant-pied en fléchissant immédiatement les genoux pour enchaîner.',
    defaultParams: {
      repetitions: 12,
      durationSeconds: 0,
      setsOrRounds: 4,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 60,
    },
    intensityHint: 'Poids du corps',
  },
  {
    presetId: 'preset-cardio-fentes-sautees',
    name: 'Fentes sautées / Jumping Lunges (Poids du corps)',
    category: 'strength',
    group: 'cardio',
    targetObjectives: ['Explosivité', 'Force & Tonus', 'Perte de poids'],
    description:
      'En position de fente, propulse-toi verticalement pour inverser les jambes en l’air et réceptionner de façon stable sur la jambe opposée. Buste droit, genoux alignés et amorti silencieux.',
    defaultParams: {
      repetitions: 12,
      durationSeconds: 0,
      setsOrRounds: 3,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 60,
    },
    intensityHint: 'Poids du corps · 6 par jambe',
  },
  {
    presetId: 'preset-cardio-skaters',
    name: 'Skaters / Patineurs (Poids du corps)',
    category: 'strength',
    group: 'cardio',
    targetObjectives: ['Explosivité', 'Prévention blessures', 'Perte de poids'],
    description:
      'En appui sur une jambe légèrement fléchie, bondis latéralement sur le côté opposé comme un patineur en croisant la jambe libre derrière. Stabilise une fraction de seconde à chaque réception avant de repartir.',
    defaultParams: {
      repetitions: 16,
      durationSeconds: 0,
      setsOrRounds: 4,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 45,
    },
    intensityHint: 'Poids du corps',
  },
  {
    presetId: 'preset-cardio-inchworm',
    name: 'Inchworm / Chenille (Poids du corps)',
    category: 'strength',
    group: 'cardio',
    targetObjectives: ['Remise en forme', 'Gainage & Posture', 'Prévention blessures'],
    description:
      'Debout pieds largeur de hanches, pose les mains au sol jambes quasi tendues puis avance sur les mains jusqu’à la position de planche haute. Marque un temps gainé puis reviens en marchant des mains ou des pieds.',
    defaultParams: {
      repetitions: 8,
      durationSeconds: 0,
      setsOrRounds: 3,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 45,
    },
    intensityHint: 'Poids du corps',
  },
  {
    presetId: 'preset-cardio-shadow-boxing',
    name: 'Shadow Boxing / Boxe dans le vide (Poids du corps)',
    category: 'strength',
    group: 'cardio',
    targetObjectives: ['Perte de poids', 'Endurance running', 'Remise en forme'],
    description:
      'En garde dynamique sur appuis mobiles, enchaîne directs, crochets et esquives à haute cadence tout en gardant les abdos engagés et une respiration expiratoire active sur chaque frappe.',
    defaultParams: {
      repetitions: 0,
      durationSeconds: 45,
      setsOrRounds: 4,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 30,
    },
    intensityHint: 'Poids du corps',
  },
  {
    presetId: 'preset-cardio-toe-taps',
    name: 'Touchers de pointe de pied / Toe Taps (Poids du corps)',
    category: 'strength',
    group: 'cardio',
    targetObjectives: ['Vitesse & VMA', 'Perte de poids', 'Endurance running'],
    description:
      'Face à un support bas (marche, step ou cône), viens toucher alternativement le sommet du support avec l’avant de chaque pied à cadence rapide, bras coordonnés comme en course.',
    defaultParams: {
      repetitions: 0,
      durationSeconds: 30,
      setsOrRounds: 4,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 30,
    },
    intensityHint: 'Poids du corps · Cadence rapide',
  },
  {
    presetId: 'preset-cardio-thrusters-elastique',
    name: 'Thrusters / Squat + Développé rapide (Élastique)',
    category: 'strength',
    group: 'cardio',
    targetObjectives: ['Perte de poids', 'Force & Tonus', 'Explosivité'],
    description:
      'Debout sur l’élastique, mains aux épaules. Descends en squat complet puis remonte de manière dynamique en utilisant l’impulsion des jambes pour pousser immédiatement les bras au-dessus de la tête.',
    defaultParams: {
      repetitions: 12,
      durationSeconds: 0,
      setsOrRounds: 4,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: 60,
    },
    intensityHint: 'Élastique',
  },
];

const STARTER_GROUP_BY_ID = new Map<string, ExerciseGroup>(
  STARTER_EXERCISES.map((ex) => [ex.presetId, ex.group])
);
const STARTER_GROUP_BY_NAME = new Map<string, ExerciseGroup>(
  STARTER_EXERCISES.map((ex) => [ex.name.trim().toLowerCase(), ex.group])
);

export function resolveExerciseGroup(exercise: {
  id?: string;
  name: string;
  category: ExerciseCategory;
  group?: ExerciseGroup;
  description?: string;
  targetObjectives?: string[];
}): ExerciseGroup {
  if (isValidExerciseGroup(exercise.group)) {
    return exercise.group;
  }
  if (exercise.id && STARTER_GROUP_BY_ID.has(exercise.id)) {
    return STARTER_GROUP_BY_ID.get(exercise.id)!;
  }
  const byName = STARTER_GROUP_BY_NAME.get(exercise.name.trim().toLowerCase());
  if (byName) return byName;

  if (exercise.category === 'running') return 'running';
  if (exercise.category === 'mobility') return 'mobility';

  const hay = [
    exercise.name,
    exercise.description ?? '',
    ...(exercise.targetObjectives ?? []),
  ]
    .join(' ')
    .toLowerCase();

  if (
    /jumping|burpee|mountain climber|grimpeur|skater|patineur|inchworm|chenille|shadow boxing|boxe|toe tap|pointe de pied|thruster|squat jump|squats sautés|fentes sautées|montées de genoux|talons-fesses|high knees|cardio|conditioning|hiit/.test(
      hay
    )
  ) {
    return 'cardio';
  }
  if (
    /planche|gainage|abdo|crunch|dead bug|insecte mort|bird-dog|chien-oiseau|russian twist|rotation russe|hollow body|banane|shoulder tap|toucher d'épaules|pallof|relevés de jambes|ab pulldown|oblique|sangle abdominale/.test(
      hay
    )
  ) {
    return 'core';
  }
  if (
    /squat|fente|pont fessier|glute bridge|hip thrust|soulevé de terre|crab walk|marche latérale|wall sit|chaise|kickback|mollet|quadriceps|ischio|fessier/.test(
      hay
    )
  ) {
    return 'lower_body';
  }
  if (
    /pompe|push-up|dips|superman|tirage|rowing|lat pulldown|pull-apart|écarté arrière|développé|élévation|curl|biceps|triceps|pectoraux|épaule|dos/.test(
      hay
    )
  ) {
    return 'upper_body';
  }

  return getDefaultGroupForCategory(exercise.category);
}

export function formatSecondsCompact(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  if (safe === 0) return '0 s';
  if (safe < 60) return `${safe} s`;
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return rem === 0 ? `${mins} min` : `${mins} min ${rem} s`;
}

export function formatExerciseParamsSummary(params: {
  repetitions: number;
  durationSeconds: number;
  setsOrRounds: number;
  intraSetPauseSeconds: number;
  restBetweenRoundsSeconds: number;
}): string {
  const parts: string[] = [];
  parts.push(`${params.setsOrRounds} tour${params.setsOrRounds > 1 ? 's' : ''}`);
  if (params.repetitions > 0 && params.durationSeconds > 0) {
    parts.push(`${params.repetitions} × ${formatSecondsCompact(params.durationSeconds)}`);
  } else if (params.repetitions > 0) {
    parts.push(`${params.repetitions} rép.`);
  } else if (params.durationSeconds > 0) {
    parts.push(formatSecondsCompact(params.durationSeconds));
  }
  if (params.intraSetPauseSeconds > 0) {
    parts.push(`Pause ${formatSecondsCompact(params.intraSetPauseSeconds)}`);
  }
  if (params.restBetweenRoundsSeconds > 0) {
    parts.push(`Repos ${formatSecondsCompact(params.restBetweenRoundsSeconds)}`);
  }
  return parts.join(' · ');
}

export function estimateSingleExerciseSeconds(item: {
  repetitions: number;
  durationSeconds: number;
  setsOrRounds: number;
  intraSetPauseSeconds: number;
  restBetweenRoundsSeconds: number;
}): number {
  const rounds = Math.max(1, item.setsOrRounds);
  const workPerRound =
    item.durationSeconds > 0
      ? item.repetitions > 1 && item.durationSeconds <= 120
        ? item.repetitions * item.durationSeconds
        : item.durationSeconds
      : Math.max(20, item.repetitions * 3);
  const intraPausePerRound =
    item.intraSetPauseSeconds > 0 &&
    item.durationSeconds > 0 &&
    item.repetitions > 1
      ? item.intraSetPauseSeconds * item.repetitions
      : item.intraSetPauseSeconds;
  const totalWorkAndPause = (workPerRound + intraPausePerRound) * rounds;
  const totalRest = Math.max(0, item.restBetweenRoundsSeconds);
  return totalWorkAndPause + totalRest;
}

export function estimateSessionExercisesMinutes(
  items: ScheduledExerciseItem[]
): number {
  if (items.length === 0) return 45;
  const totalSec = items.reduce(
    (sum, item) => sum + estimateSingleExerciseSeconds(item),
    0
  );
  // Add ~60s transition between exercises only when no round-end rest is already set
  const transitionsSec = items.reduce((sum, item, idx) => {
    if (idx >= items.length - 1) return sum;
    return sum + (item.restBetweenRoundsSeconds > 0 ? 0 : 60);
  }, 0);
  const withTransitions = totalSec + transitionsSec;
  const rawMinutes = Math.max(
    VALIDATION_LIMITS.DURATION_MIN,
    Math.ceil(withTransitions / 60)
  );
  return Math.min(VALIDATION_LIMITS.DURATION_MAX, rawMinutes);
}

export function clampExerciseParams(raw: Partial<ExerciseParams>): ExerciseParams {
  const toInt = (val: unknown, fallback: number, min: number, max: number) => {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, Math.round(n)));
  };
  return {
    repetitions: toInt(
      raw.repetitions,
      10,
      VALIDATION_LIMITS.EXERCISE_REPS_MIN,
      VALIDATION_LIMITS.EXERCISE_REPS_MAX
    ),
    durationSeconds: toInt(
      raw.durationSeconds,
      0,
      VALIDATION_LIMITS.EXERCISE_DURATION_MIN,
      VALIDATION_LIMITS.EXERCISE_DURATION_MAX
    ),
    setsOrRounds: toInt(
      raw.setsOrRounds,
      3,
      VALIDATION_LIMITS.EXERCISE_ROUNDS_MIN,
      VALIDATION_LIMITS.EXERCISE_ROUNDS_MAX
    ),
    intraSetPauseSeconds: toInt(
      raw.intraSetPauseSeconds,
      0,
      VALIDATION_LIMITS.EXERCISE_PAUSE_MIN,
      VALIDATION_LIMITS.EXERCISE_PAUSE_MAX
    ),
    restBetweenRoundsSeconds: toInt(
      raw.restBetweenRoundsSeconds,
      60,
      VALIDATION_LIMITS.EXERCISE_REST_MIN,
      VALIDATION_LIMITS.EXERCISE_REST_MAX
    ),
  };
}

export function doesExerciseMatchGoal(
  exercise: {
    targetObjectives: string[];
    category: ExerciseCategory;
    name: string;
    description?: string;
  },
  goalText: string
): boolean {
  const g = goalText.trim().toLowerCase();
  if (!g) return false;

  const haystack = [
    exercise.name,
    exercise.description ?? '',
    ...exercise.targetObjectives,
  ]
    .join(' ')
    .toLowerCase();

  // Direct objective match
  if (
    exercise.targetObjectives.some(
      (obj) =>
        g.includes(obj.toLowerCase()) || obj.toLowerCase().includes(g)
    )
  ) {
    return true;
  }

  // Keyword groups in French
  const tokens = g.split(/[\s,;/+()-]+/).filter((t) => t.length >= 3);
  if (tokens.some((t) => haystack.includes(t))) {
    return true;
  }

  const runningKeywords = [
    'run',
    'course',
    'courir',
    '10km',
    '10 km',
    '5km',
    'semi',
    'marathon',
    'trail',
    'vma',
    'chrono',
    'cardio',
    'endurance',
    'vitesse',
  ];
  const strengthKeywords = [
    'muscle',
    'muscu',
    'renfo',
    'force',
    'tonus',
    'tonif',
    'masse',
    'dos',
    'abdo',
    'gainage',
    'poids',
    'minceur',
    'forme',
    'haut',
    'bas',
    'bras',
    'fessier',
    'jambe',
    'épaule',
    'cardio',
    'explosiv',
  ];
  const mobilityKeywords = [
    'soupl',
    'mobil',
    'blessure',
    'reprise',
    'cheville',
    'genou',
    'posture',
    'rehab',
  ];

  if (
    exercise.category === 'running' &&
    runningKeywords.some((k) => g.includes(k))
  ) {
    return true;
  }
  if (
    exercise.category === 'strength' &&
    strengthKeywords.some((k) => g.includes(k))
  ) {
    return true;
  }
  if (
    exercise.category === 'mobility' &&
    mobilityKeywords.some((k) => g.includes(k))
  ) {
    return true;
  }

  return false;
}

export const PROGRAM_POSITIONS_SECTION_TITLE = 'Positions des exercices :';

function stripExerciseQualifiers(name: string): string {
  return name
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const RUNNING_BLOCK_FALLBACK_DETAILS: Array<{
  match: (id: string, name: string) => boolean;
  description: string;
  intensityHint?: string;
}> = [
  {
    match: (id, name) =>
      id.includes('vma-test') || name.includes('demi-cooper') || name.includes('test vma'),
    description:
      'Maintenez une allure maximale mais régulière pendant 6 minutes (sans partir trop vite), puis relevez la distance parcourue pour calibrer votre VMA.',
    intensityHint: 'Effort maximal continu · 6 min',
  },
  {
    match: (id, name) =>
      id.includes('warmup') || name.includes('échauffement') || name.includes('echauffement'),
    description:
      'Démarrez en endurance très souple avec une foulée relâchée, puis réalisez quelques éducatifs (talons-fesses, montées de genoux) et accélérations progressives.',
    intensityHint: 'Allure facile · mise en route articulaire',
  },
  {
    match: (id, name) =>
      id.includes('cooldown') || name.includes('retour au calme'),
    description:
      'Relâchez progressivement l’allure en trottinant très doucement, respirez amplement et terminez par une mobilisation douce des hanches et des mollets.',
    intensityHint: 'Récupération active · relâchement',
  },
  {
    match: (id, name) =>
      id.includes('interval') || name.includes('fractionné') || name.includes('vma'),
    description:
      'Courez chaque répétition à l’allure cible avec une posture haute et des bras actifs, en respectant strictement la récupération entre les efforts.',
    intensityHint: 'Allure VMA · régularité sur chaque bloc',
  },
  {
    match: (id, name) =>
      id.includes('seuil') || id.includes('threshold') || name.includes('seuil'),
    description:
      'Allure soutenue mais maîtrisée (respiration rythmée sans asphyxie). Gardez une cadence fluide et des épaules détendues sur toute la durée du bloc.',
    intensityHint: 'Zone seuil · effort contrôlé',
  },
  {
    match: (id, name) =>
      id.includes('hill') || name.includes('côte') || name.includes('cote'),
    description:
      'Montée dynamique avec buste légèrement incliné vers l’avant, poussée complète de la cheville et genoux actifs ; descente souple en récupération.',
    intensityHint: 'Puissance musculaire · poussée pied',
  },
];

export function findExerciseLibraryDetails(
  item: { exerciseId?: string; name: string },
  customLibrary: ExerciseLibraryItem[] = []
): { description: string; intensityHint?: string } | null {
  const normalizedName = item.name.trim().toLowerCase();
  const strippedName = stripExerciseQualifiers(item.name);
  const itemId = item.exerciseId?.trim() || '';

  if (itemId) {
    const customById = customLibrary.find((ex) => ex.id === itemId);
    if (customById) {
      return {
        description: customById.description,
        intensityHint: customById.intensityHint,
      };
    }
    const starterById = STARTER_EXERCISES.find((ex) => ex.presetId === itemId);
    if (starterById) {
      return {
        description: starterById.description,
        intensityHint: starterById.intensityHint,
      };
    }
  }

  if (normalizedName) {
    const customByName = customLibrary.find(
      (ex) => ex.name.trim().toLowerCase() === normalizedName
    );
    if (customByName) {
      return {
        description: customByName.description,
        intensityHint: customByName.intensityHint,
      };
    }
    const starterByName = STARTER_EXERCISES.find(
      (ex) => ex.name.trim().toLowerCase() === normalizedName
    );
    if (starterByName) {
      return {
        description: starterByName.description,
        intensityHint: starterByName.intensityHint,
      };
    }

    if (strippedName.length >= 4) {
      const customByStripped = customLibrary.find(
        (ex) => stripExerciseQualifiers(ex.name) === strippedName
      );
      if (customByStripped) {
        return {
          description: customByStripped.description,
          intensityHint: customByStripped.intensityHint,
        };
      }
      const starterByStripped = STARTER_EXERCISES.find(
        (ex) => stripExerciseQualifiers(ex.name) === strippedName
      );
      if (starterByStripped) {
        return {
          description: starterByStripped.description,
          intensityHint: starterByStripped.intensityHint,
        };
      }
    }
  }

  const lowerId = itemId.toLowerCase();
  const runningFallback = RUNNING_BLOCK_FALLBACK_DETAILS.find((entry) =>
    entry.match(lowerId, normalizedName)
  );
  if (runningFallback) {
    return {
      description: runningFallback.description,
      intensityHint: runningFallback.intensityHint,
    };
  }

  return null;
}

export function formatSingleExercisePositionLine(
  item: ScheduledExerciseItem,
  positionIndex: number
): string {
  const summary = formatExerciseParamsSummary(item);
  const noteText = (item.notes ?? '').trim();
  return `${positionIndex + 1}. ${item.name} — ${summary}${
    noteText ? ` · ${noteText}` : ''
  }`;
}

export function formatExercisesPositionsSummary(
  exercises: ScheduledExerciseItem[],
  maxLen?: number
): string {
  if (exercises.length === 0) return '';
  const lines = exercises.map((ex, idx) =>
    formatSingleExercisePositionLine(ex, idx)
  );
  const joined = lines.join('\n');
  if (!maxLen || joined.length <= maxLen) {
    return joined;
  }

  // Fit as many complete lines as possible, or truncate cleanly
  const kept: string[] = [];
  let currentLen = 0;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const sepLen = kept.length > 0 ? 1 : 0;
    if (currentLen + sepLen + line.length <= maxLen - (i < lines.length - 1 ? 2 : 0)) {
      kept.push(line);
      currentLen += sepLen + line.length;
    } else {
      break;
    }
  }
  if (kept.length > 0 && kept.length < lines.length) {
    return `${kept.join('\n')}\n…`.slice(0, maxLen);
  }
  return `${joined.slice(0, Math.max(0, maxLen - 1)).trimEnd()}…`;
}

export function extractGeneralDescriptionWithoutPositions(
  rawText: string
): string {
  const text = (rawText ?? '').trim();
  if (!text) return '';
  const markerIdx = text.indexOf(PROGRAM_POSITIONS_SECTION_TITLE);
  if (markerIdx === -1) return text;
  return text.slice(0, markerIdx).trim();
}

export function composeDescriptionWithPositions(
  rawDescription: string,
  exercises: ScheduledExerciseItem[],
  maxLen = VALIDATION_LIMITS.DESCRIPTION_MAX
): string {
  const baseText = extractGeneralDescriptionWithoutPositions(rawDescription);
  if (exercises.length === 0) {
    return baseText.slice(0, maxLen);
  }

  const cleanBase = baseText.slice(0, maxLen).trimEnd();
  const prefix = cleanBase
    ? `${cleanBase}\n\n${PROGRAM_POSITIONS_SECTION_TITLE}\n`
    : `${PROGRAM_POSITIONS_SECTION_TITLE}\n`;

  const remaining = maxLen - prefix.length;
  if (remaining < 18) {
    return cleanBase;
  }

  const positionsBody = formatExercisesPositionsSummary(exercises, remaining);
  if (!positionsBody) {
    return cleanBase;
  }
  return `${prefix}${positionsBody}`.slice(0, maxLen).trimEnd();
}

