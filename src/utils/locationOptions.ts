export const DEFAULT_COUNTRY = 'France';

export const DEFAULT_COUNTRIES: string[] = [
  'France',
  'Allemagne',
  'Belgique',
  'Canada',
  'Espagne',
  'Italie',
  'Luxembourg',
  'Portugal',
  'Royaume-Uni',
  'Suisse',
];

export const DEFAULT_CITIES_BY_COUNTRY: Record<string, string[]> = {
  France: [
    'Aix-en-Provence',
    'Amiens',
    'Angers',
    'Annecy',
    'Avignon',
    'Bayonne',
    'Besançon',
    'Biarritz',
    'Bordeaux',
    'Brest',
    'Caen',
    'Clermont-Ferrand',
    'Dijon',
    'Grenoble',
    'La Rochelle',
    'Le Havre',
    'Lille',
    'Limoges',
    'Lyon',
    'Marseille',
    'Metz',
    'Montpellier',
    'Mulhouse',
    'Nancy',
    'Nantes',
    'Nice',
    'Nîmes',
    'Orléans',
    'Paris',
    'Pau',
    'Perpignan',
    'Reims',
    'Rennes',
    'Rouen',
    'Saint-Étienne',
    'Strasbourg',
    'Toulon',
    'Toulouse',
    'Tours',
    'Villeurbanne',
  ],
  Belgique: ['Anvers', 'Bruges', 'Bruxelles', 'Charleroi', 'Gand', 'Liège', 'Namur'],
  Suisse: ['Bâle', 'Berne', 'Fribourg', 'Genève', 'Lausanne', 'Neuchâtel', 'Zurich'],
  Luxembourg: ['Differdange', 'Dudelange', 'Esch-sur-Alzette', 'Luxembourg'],
  Espagne: ['Barcelone', 'Bilbao', 'Madrid', 'Malaga', 'Séville', 'Valence'],
  Italie: ['Bologne', 'Florence', 'Milan', 'Naples', 'Rome', 'Turin', 'Venise'],
  Allemagne: ['Berlin', 'Cologne', 'Francfort', 'Hambourg', 'Munich', 'Stuttgart'],
  Portugal: ['Braga', 'Coimbra', 'Faro', 'Lisbonne', 'Porto'],
  'Royaume-Uni': ['Birmingham', 'Édimbourg', 'Liverpool', 'Londres', 'Manchester'],
  Canada: ['Montréal', 'Ottawa', 'Québec', 'Toronto', 'Vancouver'],
};

export const DEFAULT_FRENCH_DEPARTMENTS: string[] = [
  '01 - Ain',
  '02 - Aisne',
  '03 - Allier',
  '04 - Alpes-de-Haute-Provence',
  '05 - Hautes-Alpes',
  '06 - Alpes-Maritimes',
  '07 - Ardèche',
  '08 - Ardennes',
  '09 - Ariège',
  '10 - Aube',
  '11 - Aude',
  '12 - Aveyron',
  '13 - Bouches-du-Rhône',
  '14 - Calvados',
  '15 - Cantal',
  '16 - Charente',
  '17 - Charente-Maritime',
  '18 - Cher',
  '19 - Corrèze',
  '2A - Corse-du-Sud',
  '2B - Haute-Corse',
  '21 - Côte-d’Or',
  '22 - Côtes-d’Armor',
  '23 - Creuse',
  '24 - Dordogne',
  '25 - Doubs',
  '26 - Drôme',
  '27 - Eure',
  '28 - Eure-et-Loir',
  '29 - Finistère',
  '30 - Gard',
  '31 - Haute-Garonne',
  '32 - Gers',
  '33 - Gironde',
  '34 - Hérault',
  '35 - Ille-et-Vilaine',
  '36 - Indre',
  '37 - Indre-et-Loire',
  '38 - Isère',
  '39 - Jura',
  '40 - Landes',
  '41 - Loir-et-Cher',
  '42 - Loire',
  '43 - Haute-Loire',
  '44 - Loire-Atlantique',
  '45 - Loiret',
  '46 - Lot',
  '47 - Lot-et-Garonne',
  '48 - Lozère',
  '49 - Maine-et-Loire',
  '50 - Manche',
  '51 - Marne',
  '52 - Haute-Marne',
  '53 - Mayenne',
  '54 - Meurthe-et-Moselle',
  '55 - Meuse',
  '56 - Morbihan',
  '57 - Moselle',
  '58 - Nièvre',
  '59 - Nord',
  '60 - Oise',
  '61 - Orne',
  '62 - Pas-de-Calais',
  '63 - Puy-de-Dôme',
  '64 - Pyrénées-Atlantiques',
  '65 - Hautes-Pyrénées',
  '66 - Pyrénées-Orientales',
  '67 - Bas-Rhin',
  '68 - Haut-Rhin',
  '69 - Rhône',
  '70 - Haute-Saône',
  '71 - Saône-et-Loire',
  '72 - Sarthe',
  '73 - Savoie',
  '74 - Haute-Savoie',
  '75 - Paris',
  '76 - Seine-Maritime',
  '77 - Seine-et-Marne',
  '78 - Yvelines',
  '79 - Deux-Sèvres',
  '80 - Somme',
  '81 - Tarn',
  '82 - Tarn-et-Garonne',
  '83 - Var',
  '84 - Vaucluse',
  '85 - Vendée',
  '86 - Vienne',
  '87 - Haute-Vienne',
  '88 - Vosges',
  '89 - Yonne',
  '90 - Territoire de Belfort',
  '91 - Essonne',
  '92 - Hauts-de-Seine',
  '93 - Seine-Saint-Denis',
  '94 - Val-de-Marne',
  '95 - Val-d’Oise',
  '971 - Guadeloupe',
  '972 - Martinique',
  '973 - Guyane',
  '974 - La Réunion',
  '976 - Mayotte',
];

export interface CoachLocationPrefs {
  selectedCountry: string;
  birthDate?: string;
  countries: string[];
  citiesByCountry: Record<string, string[]>;
  departmentsByCountry: Record<string, string[]>;
}

export function getDefaultCoachLocationPrefs(): CoachLocationPrefs {
  return {
    selectedCountry: DEFAULT_COUNTRY,
    birthDate: '',
    countries: [...DEFAULT_COUNTRIES],
    citiesByCountry: Object.fromEntries(
      Object.entries(DEFAULT_CITIES_BY_COUNTRY).map(([k, v]) => [k, [...v]])
    ),
    departmentsByCountry: {
      France: [...DEFAULT_FRENCH_DEPARTMENTS],
    },
  };
}

export function loadCoachLocationPrefs(uid: string): CoachLocationPrefs {
  const defaults = getDefaultCoachLocationPrefs();
  if (!uid || typeof window === 'undefined') {
    return defaults;
  }
  try {
    const raw = window.localStorage.getItem(`gfn_coach_location_prefs_${uid}`);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<CoachLocationPrefs>;
    return {
      selectedCountry:
        typeof parsed.selectedCountry === 'string'
          ? parsed.selectedCountry
          : defaults.selectedCountry,
      birthDate:
        typeof parsed.birthDate === 'string'
          ? parsed.birthDate
          : defaults.birthDate,
      countries: Array.isArray(parsed.countries)
        ? parsed.countries.filter((c): c is string => typeof c === 'string' && Boolean(c.trim()))
        : defaults.countries,
      citiesByCountry:
        parsed.citiesByCountry && typeof parsed.citiesByCountry === 'object'
          ? parsed.citiesByCountry
          : defaults.citiesByCountry,
      departmentsByCountry:
        parsed.departmentsByCountry && typeof parsed.departmentsByCountry === 'object'
          ? parsed.departmentsByCountry
          : defaults.departmentsByCountry,
    };
  } catch {
    return defaults;
  }
}

export function saveCoachLocationPrefs(
  uid: string,
  prefs: CoachLocationPrefs
): void {
  if (!uid || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      `gfn_coach_location_prefs_${uid}`,
      JSON.stringify(prefs)
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function sortLocationAlphanumeric(items: string[]): string[] {
  return [...items].sort((a, b) =>
    a.localeCompare(b, 'fr', { numeric: true, sensitivity: 'base' })
  );
}

const DIAL_CODES_BY_COUNTRY: Record<string, string> = {
  france: '+33',
  allemagne: '+49',
  germany: '+49',
  belgique: '+32',
  belgium: '+32',
  canada: '+1',
  espagne: '+34',
  spain: '+34',
  italie: '+39',
  italy: '+39',
  luxembourg: '+352',
  portugal: '+351',
  'royaume-uni': '+44',
  'royaume uni': '+44',
  'united kingdom': '+44',
  uk: '+44',
  angleterre: '+44',
  suisse: '+41',
  switzerland: '+41',
  'etats-unis': '+1',
  'etats unis': '+1',
  usa: '+1',
  'united states': '+1',
  monaco: '+377',
  andorre: '+376',
  'pays-bas': '+31',
  'pays bas': '+31',
  hollande: '+31',
  netherlands: '+31',
  autriche: '+43',
  austria: '+43',
  irlande: '+353',
  ireland: '+353',
  danemark: '+45',
  suede: '+46',
  norvege: '+47',
  finlande: '+358',
  islande: '+354',
  pologne: '+48',
  grece: '+30',
  hongrie: '+36',
  roumanie: '+40',
  bulgarie: '+359',
  croatie: '+385',
  slovenie: '+386',
  slovaquie: '+421',
  tchequie: '+420',
  'republique tcheque': '+420',
  malte: '+356',
  chypre: '+357',
  estonie: '+372',
  lettonie: '+371',
  lituanie: '+370',
  russie: '+7',
  ukraine: '+380',
  turquie: '+90',
  maroc: '+212',
  algerie: '+213',
  tunisie: '+216',
  egypte: '+20',
  senegal: '+221',
  "cote d'ivoire": '+225',
  'cote divoire': '+225',
  cameroun: '+237',
  mali: '+223',
  guinee: '+224',
  gabon: '+241',
  congo: '+242',
  madagascar: '+261',
  maurice: '+230',
  'ile maurice': '+230',
  'afrique du sud': '+27',
  israel: '+972',
  liban: '+961',
  'emirats arabes unis': '+971',
  dubai: '+971',
  qatar: '+974',
  'arabie saoudite': '+966',
  inde: '+91',
  chine: '+86',
  japon: '+81',
  'coree du sud': '+82',
  thailande: '+66',
  vietnam: '+84',
  indonesie: '+62',
  malaisie: '+60',
  singapour: '+65',
  australie: '+61',
  'nouvelle-zelande': '+64',
  'nouvelle zelande': '+64',
  bresil: '+55',
  argentine: '+54',
  mexique: '+52',
  chili: '+56',
  colombie: '+57',
  perou: '+51',
};

function normalizeCountryKey(country: string): string {
  return country
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, "'")
    .replace(/\s+/g, ' ');
}

export function getPhoneDialCodeForCountry(country: string): string {
  const key = normalizeCountryKey(country);
  if (!key) return '';
  return DIAL_CODES_BY_COUNTRY[key] ?? '';
}

export function stripPhoneDialCode(
  phone: string,
  expectedDialCode?: string
): string {
  const trimmed = phone.trim();
  if (!trimmed) return '';
  if (expectedDialCode && trimmed.startsWith(expectedDialCode)) {
    return trimmed.slice(expectedDialCode.length).trimStart();
  }
  const match = trimmed.match(/^\+\d{1,4}(?:\s+|$)(.*)$/);
  if (match) {
    return match[1].trimStart();
  }
  return trimmed;
}


