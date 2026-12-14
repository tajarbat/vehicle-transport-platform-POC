/** VIN helpers (ISO 3779 / North American check digit). */

const TRANSLITERATION: Record<string, number> = {
  A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8,
  J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9,
  S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9,
};
const WEIGHTS = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];

export const VIN_PATTERN = /^[A-HJ-NPR-Z0-9]{17}$/;

function charValue(ch: string): number {
  if (ch >= '0' && ch <= '9') return Number(ch);
  return TRANSLITERATION[ch] ?? 0;
}

export function computeVinCheckDigit(vin: string): string {
  const upper = vin.toUpperCase();
  let sum = 0;
  for (let i = 0; i < 17; i++) sum += charValue(upper.charAt(i)) * (WEIGHTS[i] ?? 0);
  const remainder = sum % 11;
  return remainder === 10 ? 'X' : String(remainder);
}

export function isVinFormatValid(vin: string): boolean {
  return VIN_PATTERN.test(vin.toUpperCase());
}

export function isVinCheckDigitValid(vin: string): boolean {
  return isVinFormatValid(vin) && computeVinCheckDigit(vin) === vin.toUpperCase().charAt(8);
}

/** Returns a copy of the VIN with a corrected check digit (used by the seed generator). */
export function withVinCheckDigit(vin: string): string {
  const upper = vin.toUpperCase();
  const digit = computeVinCheckDigit(upper);
  return upper.slice(0, 8) + digit + upper.slice(9);
}

const WMI_MAKES: Record<string, string> = {
  '1FA': 'Ford', '1FM': 'Ford', '1FT': 'Ford', '2FM': 'Ford', '3FA': 'Ford',
  '1GC': 'Chevrolet', '1G1': 'Chevrolet', '2GN': 'Chevrolet', '3GN': 'Chevrolet', '1GT': 'GMC', '3GT': 'GMC',
  '1C4': 'Jeep', '3C6': 'Ram', '2C3': 'Chrysler', '2C4': 'Chrysler',
  '2HG': 'Honda', '2HK': 'Honda', '5FN': 'Honda', '19X': 'Honda', '5J6': 'Honda',
  '2T1': 'Toyota', '2T3': 'Toyota', '4T1': 'Toyota', '5TD': 'Toyota', '5TF': 'Toyota', 'JTD': 'Toyota',
  '2LM': 'Lincoln', '5YJ': 'Tesla', '7SA': 'Tesla',
  'JM1': 'Mazda', 'JM3': 'Mazda', 'JF2': 'Subaru', 'JN1': 'Nissan', '5N1': 'Nissan',
  'KMH': 'Hyundai', 'KM8': 'Hyundai', 'KND': 'Kia', '5XY': 'Kia',
  'WBA': 'BMW', 'WBX': 'BMW', '5UX': 'BMW', 'WDD': 'Mercedes-Benz', 'W1K': 'Mercedes-Benz', 'W1N': 'Mercedes-Benz',
  'WAU': 'Audi', 'WA1': 'Audi', '3VW': 'Volkswagen', 'WVW': 'Volkswagen', '1V2': 'Volkswagen',
  'YV4': 'Volvo', 'SAL': 'Land Rover', 'WP0': 'Porsche', 'WP1': 'Porsche',
};

const YEAR_CODES = 'ABCDEFGHJKLMNPRSTVWXY123456789';

export interface VinDecodeResult {
  valid: boolean;
  checkDigitValid: boolean;
  make?: string;
  modelYear?: number;
  countryOfOrigin?: string;
}

export function decodeVin(vin: string, referenceYear = new Date().getFullYear()): VinDecodeResult {
  const upper = vin.toUpperCase().trim();
  if (!isVinFormatValid(upper)) return { valid: false, checkDigitValid: false };
  const make = WMI_MAKES[upper.slice(0, 3)];
  const first = upper.charAt(0);
  const countryOfOrigin =
    first === '2' ? 'Canada' : '145'.includes(first) ? 'United States' : first === '3' ? 'Mexico' : first === 'J' ? 'Japan' : first === 'K' ? 'South Korea' : first === 'W' ? 'Germany' : first === 'S' ? 'United Kingdom' : first === 'Y' ? 'Sweden' : undefined;
  const idx = YEAR_CODES.indexOf(upper.charAt(9));
  let modelYear: number | undefined;
  if (idx >= 0) {
    // The code repeats every 30 years; choose the most recent cycle not beyond next model year.
    modelYear = 2010 + idx;
    while (modelYear > referenceYear + 1) modelYear -= 30;
  }
  return { valid: true, checkDigitValid: isVinCheckDigitValid(upper), make, modelYear, countryOfOrigin };
}

export function vinYearCode(year: number): string {
  const idx = (((year - 2010) % 30) + 30) % 30;
  return YEAR_CODES.charAt(idx);
}
