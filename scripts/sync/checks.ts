/** Checks for data we don't trust. Each returns the clean value or throws a CheckError. */

/** One row is bad. It's skipped. */
export class CheckError extends Error {}

/** The whole reply is bad. Nothing from it is used. */
export class SourceError extends Error {}

const HIDDEN = /[\p{Cc}\p{Cf}\p{Co}\p{Cs}]/u;
// Letters from any alphabet count, so a link can't hide behind non-Latin text.
const LINK =
  /:\/\/|www\.|[\p{L}\p{N}_-]\.(com|net|org|gg|io|co|cc|ru|xyz|top|me|app|link|shop)(?![\p{L}\p{N}_])/iu;

const length = (value: string) => [...value].length;

export function shortString(value: unknown, max: number, pattern?: RegExp): string {
  if (typeof value !== 'string') throw new CheckError('is not text');
  if (length(value) > max) throw new CheckError('is too long');
  if (pattern && !pattern.test(value)) throw new CheckError('has an unexpected format');
  return value;
}

/** Plain names only: no HTML, links, or invisible and text-reversing characters. */
export function plainText(value: unknown): string {
  const text = shortString(value, 120).normalize('NFKC');
  if (HIDDEN.test(text)) throw new CheckError('contains hidden characters');
  if (/[<>]/.test(text)) throw new CheckError('contains HTML');
  if (LINK.test(text)) throw new CheckError('contains a link');
  const tidy = text.trim().replace(/\s+/g, ' ');
  if (!tidy) throw new CheckError('is empty');
  return tidy;
}

export function wholeNumber(value: unknown, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value)) throw new CheckError('is not a whole number');
  if (value < min || value > max) throw new CheckError('is out of range');
  return value;
}

export const externalId = (value: unknown) => wholeNumber(value, 0, 10 ** 12);
export const unixTime = (value: unknown) => wholeNumber(value, 1_500_000_000, 4_000_000_000);

export function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new CheckError('is not an object');
  return value as Record<string, unknown>;
}
