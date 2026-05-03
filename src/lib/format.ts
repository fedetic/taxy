// src/lib/format.ts
// Money formatting and parsing utilities for Dutch locale.
// D-06: Amount inputs use Dutch comma notation ("123,45").
//       All amounts stored as INTEGER eurocents in DB.
// Uses decimal.js to avoid float rounding errors.

import Decimal from 'decimal.js';

/**
 * Parse a Dutch-locale amount string ("1.234,56" or "1234,56" or "1234.56")
 * into an integer number of eurocents.
 *
 * Rules:
 *  - Replace thousands-separator dots before the decimal comma: "1.234,56" → "1234.56"
 *  - Replace decimal comma with dot: "1234,56" → "1234.56"
 *  - Multiply by 100, round to nearest integer.
 *  - Throws if the result is NaN or negative.
 */
export function parseDutchAmountToCents(input: string): number {
  const trimmed = input.trim();
  if (!trimmed) throw new Error('Bedrag is verplicht');

  // Remove thousands-separator dots (must come before replacing decimal comma)
  // A dot is a thousands separator if followed by exactly 3 digits and either
  // end-of-string or a comma.  Simple heuristic: remove dots that are not the
  // only non-digit character.
  const withoutThousands = trimmed.replace(/\.(?=\d{3}(?:[,]|$))/g, '');

  // Replace decimal comma with dot
  const normalized = withoutThousands.replace(',', '.');

  let d: Decimal;
  try {
    d = new Decimal(normalized);
  } catch {
    throw new Error(`Ongeldig bedrag: "${input}"`);
  }

  if (d.isNegative()) throw new Error('Bedrag moet positief zijn');
  if (d.isNaN()) throw new Error(`Ongeldig bedrag: "${input}"`);

  return d.mul(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
}

/**
 * Format an integer number of eurocents as a Dutch locale currency string.
 * Examples:
 *   formatCents(123456)  → "€ 1.234,56"
 *   formatCents(-50)     → "€ -0,50"
 *   formatCents(0)       → "€ 0,00"
 */
export function formatCents(cents: number): string {
  const euros = cents / 100;
  return new Intl.NumberFormat('nl-NL', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(euros);
}
