export const TOOTH_NUMBERING_SYSTEMS = ['FDI', 'UNIVERSAL', 'PALMER'] as const;
export type ToothNumberingSystem = (typeof TOOTH_NUMBERING_SYSTEMS)[number];

export const TOOTH_SURFACES = ['M', 'O', 'D', 'B', 'L', 'I', 'ALL'] as const;
export type ToothSurface = (typeof TOOTH_SURFACES)[number];

// Canonical FDI adult teeth in clockwise clinical display order (UR -> UL -> LL -> LR)
export const ADULT_FDI_TEETH = [
  '18',
  '17',
  '16',
  '15',
  '14',
  '13',
  '12',
  '11',
  '21',
  '22',
  '23',
  '24',
  '25',
  '26',
  '27',
  '28',
  '48',
  '47',
  '46',
  '45',
  '44',
  '43',
  '42',
  '41',
  '31',
  '32',
  '33',
  '34',
  '35',
  '36',
  '37',
  '38',
] as const;

// Canonical FDI primary (deciduous) teeth
export const PRIMARY_FDI_TEETH = [
  '55',
  '54',
  '53',
  '52',
  '51',
  '61',
  '62',
  '63',
  '64',
  '65',
  '85',
  '84',
  '83',
  '82',
  '81',
  '71',
  '72',
  '73',
  '74',
  '75',
] as const;

export const ALL_FDI_TEETH = [...ADULT_FDI_TEETH, ...PRIMARY_FDI_TEETH] as const;
export type FdiToothCode = (typeof ALL_FDI_TEETH)[number];

const FDI_TO_UNIVERSAL_ADULT: Record<string, string> = {
  '18': '1',
  '17': '2',
  '16': '3',
  '15': '4',
  '14': '5',
  '13': '6',
  '12': '7',
  '11': '8',
  '21': '9',
  '22': '10',
  '23': '11',
  '24': '12',
  '25': '13',
  '26': '14',
  '27': '15',
  '28': '16',
  '38': '17',
  '37': '18',
  '36': '19',
  '35': '20',
  '34': '21',
  '33': '22',
  '32': '23',
  '31': '24',
  '41': '25',
  '42': '26',
  '43': '27',
  '44': '28',
  '45': '29',
  '46': '30',
  '47': '31',
  '48': '32',
};

const FDI_TO_UNIVERSAL_PRIMARY: Record<string, string> = {
  '55': 'A',
  '54': 'B',
  '53': 'C',
  '52': 'D',
  '51': 'E',
  '61': 'F',
  '62': 'G',
  '63': 'H',
  '64': 'I',
  '65': 'J',
  '75': 'K',
  '74': 'L',
  '73': 'M',
  '72': 'N',
  '71': 'O',
  '81': 'P',
  '82': 'Q',
  '83': 'R',
  '84': 'S',
  '85': 'T',
};

const PRIMARY_PALMER_LETTERS = ['A', 'B', 'C', 'D', 'E'] as const;

export function isValidFdiToothCode(code: string): code is FdiToothCode {
  return (ALL_FDI_TEETH as readonly string[]).includes(code);
}

export function fdiToUniversal(fdi: string): string {
  return FDI_TO_UNIVERSAL_ADULT[fdi] ?? FDI_TO_UNIVERSAL_PRIMARY[fdi] ?? fdi;
}

export function fdiToPalmer(fdi: string): string {
  if (!isValidFdiToothCode(fdi)) return fdi;
  const quadrant = Number(fdi[0]);
  const pos = Number(fdi[1]);
  const symbol = quadrant <= 4 ? String(pos) : (PRIMARY_PALMER_LETTERS[pos - 1] ?? String(pos));

  switch (quadrant) {
    case 1:
    case 5:
      return `${symbol}┘`;
    case 2:
    case 6:
      return `└${symbol}`;
    case 3:
    case 7:
      return `┌${symbol}`;
    case 4:
    case 8:
      return `${symbol}┐`;
    default:
      return fdi;
  }
}

export function formatToothCode(fdi: string, system: ToothNumberingSystem = 'FDI'): string {
  switch (system) {
    case 'FDI':
      return fdi;
    case 'UNIVERSAL':
      return fdiToUniversal(fdi);
    case 'PALMER':
      return fdiToPalmer(fdi);
  }
}
