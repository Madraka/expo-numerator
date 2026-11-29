import type { BaseParseOptions } from "./parseOptions";
import { normalizeDecimal } from "../core/decimal/normalizeDecimal";
import { NumeratorError } from "../core/errors/NumeratorError";
import type { DecimalValue } from "../core/value/types";
import type { LocaleSymbols } from "../locale/localeRegistry";
import { normalizeDigits } from "../locale/normalizeDigits";
import { getLocaleSymbols, resolveLocale } from "../locale/resolveLocale";
import { validateGrouping } from "../locale/validateGrouping";

type ParseLocalizedDecimalOptions = BaseParseOptions;

const COMPACT_SPACE_PATTERN = /[\s\u00a0\u202f\u2009]/g;
const COMMON_SEPARATOR_PATTERN = /[.,]/g;
const SPACE_LIKE_PATTERN = /^[\s\u00a0\u202f\u2009]$/;
// Bidi controls that Intl and CLDR insert around signs for RTL locales.
const BIDI_MARK_PATTERN = /[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
const MINUS_SIGNS = ["-", "\u2212", "\u2010"];

export function parseLocalizedDecimal(
  text: string,
  options: ParseLocalizedDecimalOptions = {},
): DecimalValue {
  if (typeof text !== "string") {
    throwParseFailed(text, "Input must be a string.");
  }

  const locale = resolveLocale({ locale: options.locale });
  const symbols = getLocaleSymbols(locale);
  const normalized = normalizeSpaceGrouping(
    normalizeDigits(text).replace(BIDI_MARK_PATTERN, "").trim(),
    symbols,
  );

  if (normalized.length === 0) {
    throwParseFailed(text, "Input is empty.");
  }

  if (normalized.includes(symbols.percentSign)) {
    throw new NumeratorError("INVALID_PERCENT", { value: text, locale });
  }

  return options.mode === "loose"
    ? parseLooseDecimal(
        toLooseText(normalized, symbols),
        toLooseSymbols(symbols),
        text,
      )
    : parseStrictDecimal(normalized, symbols, text);
}

/**
 * Locales that group with a space accept any space-like character as the
 * group separator: platforms and users write ASCII space, NBSP (U+00A0),
 * narrow NBSP (U+202F) or thin space interchangeably for fr-FR and ru-RU.
 */
function normalizeSpaceGrouping(text: string, symbols: LocaleSymbols): string {
  if (!SPACE_LIKE_PATTERN.test(symbols.group)) {
    return text;
  }

  return text.replace(/[ \u00a0\u202f\u2009]/g, symbols.group);
}

/**
 * Loose parsing reasons about "." and ","; map non-ASCII locale separators
 * (Arabic U+066B / U+066C) onto them so loose mode accepts what strict mode
 * accepts.
 */
function toLooseText(text: string, symbols: LocaleSymbols): string {
  if (toLooseSymbols(symbols) === symbols) {
    return text;
  }

  return text.split(symbols.decimal).join(".").split(symbols.group).join(",");
}

function toLooseSymbols(symbols: LocaleSymbols): LocaleSymbols {
  const decimal = symbols.decimal;
  const group = symbols.group;

  if ([".", ","].includes(decimal) && [".", ",", " "].includes(group)) {
    return symbols;
  }

  return Object.freeze({
    ...symbols,
    decimal: ".",
    group: ",",
    grouping: { ...symbols.grouping, separator: "," },
  });
}

function parseStrictDecimal(
  normalized: string,
  symbols: LocaleSymbols,
  original: string,
): DecimalValue {
  const { sign, magnitude } = extractSign(normalized, symbols);

  if (magnitude.length === 0) {
    throwParseFailed(original, "Missing numeric magnitude.");
  }

  const decimalParts = magnitude.split(symbols.decimal);

  if (decimalParts.length > 2) {
    throwParseFailed(original, "Multiple decimal separators.");
  }

  const [integerPart = "", fractionPart = ""] = decimalParts;

  if (integerPart.length === 0 || !isStrictInteger(integerPart, symbols)) {
    throwParseFailed(original, "Invalid integer part.");
  }

  if (fractionPart.includes(symbols.group)) {
    throw new NumeratorError("INVALID_GROUPING", {
      value: original,
      locale: symbols.locale,
    });
  }

  if (fractionPart.length > 0 && !/^\d+$/.test(fractionPart)) {
    throwParseFailed(original, "Invalid fraction part.");
  }

  if (
    integerPart.includes(symbols.group) &&
    !validateGrouping(`${sign}${magnitude}`, { symbols })
  ) {
    throw new NumeratorError("INVALID_GROUPING", {
      value: original,
      locale: symbols.locale,
    });
  }

  const canonicalInteger = integerPart.split(symbols.group).join("");
  const canonical =
    fractionPart.length > 0
      ? `${sign}${canonicalInteger}.${fractionPart}`
      : `${sign}${canonicalInteger}`;

  return normalizeParsedDecimal(canonical, original);
}

function parseLooseDecimal(
  normalized: string,
  symbols: LocaleSymbols,
  original: string,
): DecimalValue {
  const compact = normalized.replace(COMPACT_SPACE_PATTERN, "");
  const { sign, magnitude } = extractSign(compact, symbols);

  if (magnitude.length === 0) {
    throwParseFailed(original, "Missing numeric magnitude.");
  }

  const decimalSeparator = chooseLooseDecimalSeparator(
    magnitude,
    symbols,
    original,
  );
  const parts =
    decimalSeparator === null
      ? [magnitude]
      : splitAtLast(magnitude, decimalSeparator);

  if (parts.length !== 1 && parts.length !== 2) {
    throwParseFailed(original, "Invalid separator layout.");
  }

  const [rawInteger = "", rawFraction = ""] = parts;

  assertLooseGrouping(rawInteger, symbols, original);

  const integer = rawInteger.replace(COMMON_SEPARATOR_PATTERN, "");

  if (!/^\d+$/.test(integer)) {
    throwParseFailed(original, "Invalid integer part.");
  }

  if (rawFraction.length > 0 && !/^\d+$/.test(rawFraction)) {
    throwParseFailed(original, "Invalid fraction part.");
  }

  const canonical =
    rawFraction.length > 0
      ? `${sign}${integer}.${rawFraction}`
      : `${sign}${integer}`;

  return normalizeParsedDecimal(canonical, original);
}

function extractSign(
  text: string,
  symbols: LocaleSymbols,
): { sign: "" | "-" | "+"; magnitude: string } {
  const localeMinus = symbols.minusSign.replace(BIDI_MARK_PATTERN, "");
  const minus = [localeMinus, ...MINUS_SIGNS].find(
    (candidate) => candidate.length > 0 && text.startsWith(candidate),
  );

  if (minus !== undefined) {
    return { sign: "-", magnitude: text.slice(minus.length) };
  }

  const localePlus = symbols.plusSign.replace(BIDI_MARK_PATTERN, "");
  const plus = [localePlus, "+"].find(
    (candidate) => candidate.length > 0 && text.startsWith(candidate),
  );

  if (plus !== undefined) {
    return { sign: "+", magnitude: text.slice(plus.length) };
  }

  return { sign: "", magnitude: text };
}

function isStrictInteger(integerPart: string, symbols: LocaleSymbols): boolean {
  return integerPart
    .split(symbols.group)
    .every((group) => group.length > 0 && /^\d+$/.test(group));
}

function chooseLooseDecimalSeparator(
  magnitude: string,
  symbols: LocaleSymbols,
  original: string,
): string | null {
  const candidates = unique([symbols.decimal, ".", ","]);
  const positions = candidates
    .map((separator) => ({
      separator,
      index: magnitude.lastIndexOf(separator),
    }))
    .filter((candidate) => candidate.index >= 0)
    .sort((a, b) => b.index - a.index);

  if (positions.length === 0) {
    return null;
  }

  const winner = positions[0]!;
  const after = magnitude.length - winner.index - winner.separator.length;
  const before = winner.index;
  const separatorCount = countOccurrences(magnitude, winner.separator);

  // A separator that occurs more than once can only be grouping: "1.234.567"
  // is 1234567, never 1234.567. A different separator before it would put a
  // decimal ahead of grouping, which is not a valid layout.
  if (separatorCount > 1) {
    if (positions.length > 1) {
      throwParseFailed(original, "Decimal separator before grouping.");
    }

    return null;
  }

  if (
    positions.length === 1 &&
    separatorCount === 1 &&
    winner.separator === symbols.group &&
    winner.separator !== symbols.decimal &&
    after === symbols.grouping.primary &&
    before >= 1
  ) {
    return null;
  }

  return winner.separator;
}

/**
 * In loose mode any of "." or "," may group the integer part, but the groups
 * must still have the locale's sizes ("1.2.3,4" is rejected, "1,00,000" in
 * en-IN and "1.234.567" are accepted).
 */
function assertLooseGrouping(
  rawInteger: string,
  symbols: LocaleSymbols,
  original: string,
): void {
  const groups = rawInteger.split(COMMON_SEPARATOR_PATTERN);

  if (groups.length < 2) {
    return;
  }

  const primary = symbols.grouping.primary;
  const secondary = symbols.grouping.secondary ?? primary;
  const last = groups[groups.length - 1]!;
  const middle = groups.slice(1, -1);
  const first = groups[0]!;

  if (
    last.length !== primary ||
    middle.some((group) => group.length !== secondary) ||
    first.length === 0 ||
    first.length > Math.max(primary, secondary)
  ) {
    throw new NumeratorError("INVALID_GROUPING", {
      value: original,
      locale: symbols.locale,
    });
  }
}

function splitAtLast(text: string, separator: string): [string, string] {
  const index = text.lastIndexOf(separator);
  return [text.slice(0, index), text.slice(index + separator.length)];
}

function countOccurrences(text: string, token: string): number {
  return text.split(token).length - 1;
}

function unique(values: string[]): string[] {
  return [...new Set(values.filter((value) => value.length > 0))];
}

function normalizeParsedDecimal(
  canonical: string,
  original: string,
): DecimalValue {
  try {
    return normalizeDecimal(canonical);
  } catch (error) {
    if (error instanceof NumeratorError) {
      throwParseFailed(original, error.message);
    }

    throw error;
  }
}

function throwParseFailed(value: unknown, reason: string): never {
  throw new NumeratorError("PARSE_FAILED", { value, reason });
}
