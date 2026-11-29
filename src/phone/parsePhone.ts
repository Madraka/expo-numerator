import {
  getGeneratedPhoneCountriesByCallingCode,
  getGeneratedPhoneCountryMeta,
  getSupportedCallingCodes,
} from "./phoneRegistry";
import type {
  GeneratedPhoneCountryMeta,
  PhoneNumberType,
  PhoneParseOptions,
  PhoneValue,
} from "./phoneTypes";
import { NumeratorError } from "../core/errors/NumeratorError";
import { normalizeCaughtError } from "../core/errors/normalizeCaughtError";
import type { NumeratorResult } from "../core/value/safeConstructors";
import { normalizeDigits } from "../locale/normalizeDigits";

const MAX_E164_DIGITS = 15;

export function parsePhone(
  text: string | PhoneValue,
  options: PhoneParseOptions = {},
): PhoneValue {
  if (isPhoneValue(text)) {
    return text;
  }

  const normalized = normalizePhoneText(text);

  if (normalized === "" || normalized === "+") {
    throw new NumeratorError("INVALID_PHONE_NUMBER", { input: text });
  }

  const parsed = normalized.startsWith("+")
    ? parseInternationalPhone(normalized)
    : parseNationalPhone(normalized, options);

  assertPhoneValueAllowed(parsed, options);

  return Object.freeze(parsed);
}

export function safeParsePhone(
  text: string | PhoneValue,
  options: PhoneParseOptions = {},
): NumeratorResult<PhoneValue> {
  try {
    return Object.freeze({
      ok: true,
      value: parsePhone(text, options),
    });
  } catch (error) {
    return Object.freeze({
      ok: false,
      error: normalizeCaughtError(error, "Phone parse failed."),
    });
  }
}

export function isPossiblePhoneNumber(
  text: string | PhoneValue,
  options: PhoneParseOptions = {},
): boolean {
  const result = safeParsePhone(text, {
    ...options,
    validationMode: "possible",
  });

  return result.ok && result.value.isPossible;
}

export function isValidPhoneNumber(
  text: string | PhoneValue,
  options: PhoneParseOptions = {},
): boolean {
  const result = safeParsePhone(text, {
    ...options,
    validationMode: "strict",
  });

  return result.ok && result.value.isValid;
}

export function isMobileEligiblePhoneNumber(
  text: string | PhoneValue,
  options: PhoneParseOptions = {},
): boolean {
  const result = safeParsePhone(text, {
    ...options,
    validationMode: "mobile",
  });

  return result.ok && result.value.isMobileEligible;
}

export function normalizePhoneText(text: string): string {
  const normalized = normalizeDigits(text);
  let output = "";

  for (const character of Array.from(normalized)) {
    if (/\d/.test(character)) {
      output += character;
    } else if (character === "+" && output.length === 0) {
      output += character;
    }
  }

  return output;
}

export function isPhoneValue(value: unknown): value is PhoneValue {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as { readonly kind?: unknown }).kind === "phone" &&
    typeof (value as { readonly e164?: unknown }).e164 === "string"
  );
}

function parseInternationalPhone(normalized: string): PhoneValue {
  const digits = normalized.slice(1);

  if (!/^\d+$/.test(digits) || digits.length > MAX_E164_DIGITS) {
    throw new NumeratorError("INVALID_PHONE_NUMBER", { input: normalized });
  }

  for (const callingCode of getSupportedCallingCodes()) {
    if (!digits.startsWith(callingCode)) {
      continue;
    }

    const nationalNumber = digits.slice(callingCode.length);
    const countryMetas = getGeneratedPhoneCountriesByCallingCode(callingCode);

    if (countryMetas.length === 0) {
      throw new NumeratorError("PHONE_METADATA_MISSING", {
        countryCallingCode: callingCode,
      });
    }

    return createPhoneValue(callingCode, nationalNumber, countryMetas);
  }

  throw new NumeratorError("UNSUPPORTED_PHONE_REGION", {
    countryCallingCode: digits.slice(0, 3),
  });
}

function parseNationalPhone(
  normalized: string,
  options: PhoneParseOptions,
): PhoneValue {
  const defaultRegion = options.defaultRegion;

  if (defaultRegion === undefined) {
    throw new NumeratorError("INVALID_PHONE_REGION", {
      reason: "defaultRegion is required for national phone input",
    });
  }

  const meta = getGeneratedPhoneCountryMeta(defaultRegion);
  const digits = normalized.replace(/^\+/, "");
  const nationalNumber = getNationalSignificantNumber(digits, meta);

  return createPhoneValue(
    meta.countryCallingCode,
    nationalNumber,
    [meta],
    meta,
  );
}

function getNationalSignificantNumber(
  digits: string,
  meta: GeneratedPhoneCountryMeta,
): string {
  if (shouldStripDefaultCallingCode(digits, meta)) {
    return digits.slice(meta.countryCallingCode.length);
  }

  if (
    meta.nationalPrefixMode === "leading-zero" &&
    digits.startsWith("0") &&
    isPossibleLength(digits.length - 1, meta)
  ) {
    return digits.slice(1);
  }

  if (
    meta.nationalPrefixMode === "leading-eight" &&
    digits.startsWith("8") &&
    isPossibleLength(digits.length - 1, meta)
  ) {
    return digits.slice(1);
  }

  return digits;
}

/**
 * Mirrors libphonenumber's `maybeExtractCountryCode` for national input that
 * starts with the default region's calling code: the code is only stripped
 * when the full digits are not a valid national number but the remainder is,
 * or when the full digits are too long. Otherwise an Indian mobile such as
 * "9123456789" would be misread as "+91 23456789".
 */
function shouldStripDefaultCallingCode(
  digits: string,
  meta: GeneratedPhoneCountryMeta,
): boolean {
  const callingCode = meta.countryCallingCode;

  if (!digits.startsWith(callingCode) || digits.length === callingCode.length) {
    return false;
  }

  const potential = stripNationalPrefix(digits.slice(callingCode.length), meta);
  const fullMatches = matchesNationalNumber(digits, meta);
  const potentialMatches = matchesNationalNumber(potential, meta);
  const maxLength = Math.max(...meta.possibleLengths);

  return (!fullMatches && potentialMatches) || digits.length > maxLength;
}

function stripNationalPrefix(
  digits: string,
  meta: GeneratedPhoneCountryMeta,
): string {
  const prefix =
    meta.nationalPrefixMode === "leading-zero"
      ? "0"
      : meta.nationalPrefixMode === "leading-eight"
        ? "8"
        : null;

  if (
    prefix !== null &&
    digits.startsWith(prefix) &&
    isPossibleLength(digits.length - prefix.length, meta)
  ) {
    return digits.slice(prefix.length);
  }

  return digits;
}

function matchesNationalNumber(
  nationalNumber: string,
  meta: GeneratedPhoneCountryMeta,
): boolean {
  return (
    isPossibleLength(nationalNumber.length, meta) &&
    matchesPattern(nationalNumber, meta.validPattern)
  );
}

function createPhoneValue(
  countryCallingCode: string,
  nationalNumber: string,
  countryMetas: readonly GeneratedPhoneCountryMeta[],
  preferredMeta?: GeneratedPhoneCountryMeta,
): PhoneValue {
  if (!/^\d+$/.test(nationalNumber)) {
    throw new NumeratorError("INVALID_PHONE_NUMBER", { nationalNumber });
  }

  if (countryCallingCode.length + nationalNumber.length > MAX_E164_DIGITS) {
    throw new NumeratorError("INVALID_PHONE_NUMBER", {
      countryCallingCode,
      nationalNumber,
    });
  }

  const orderedMetas = orderByMainCountry(countryMetas);
  const possibleMetas = orderedMetas.filter((meta) =>
    isPossibleLength(nationalNumber.length, meta),
  );
  const preferredType =
    preferredMeta === undefined
      ? undefined
      : getPhoneNumberType(nationalNumber, preferredMeta);
  const selectedMeta =
    preferredMeta !== undefined && preferredType !== undefined
      ? preferredMeta
      : getRegionMetaForNumber(nationalNumber, orderedMetas);
  const type =
    selectedMeta === undefined
      ? undefined
      : selectedMeta === preferredMeta
        ? preferredType
        : getPhoneNumberType(nationalNumber, selectedMeta);
  const isValid = selectedMeta !== undefined && type !== undefined;
  // `possibleRegions` keeps its documented meaning: every region sharing the
  // calling code whose general pattern accepts the number (NANP ambiguity
  // stays visible), with the resolved region first.
  const generalMatchRegions = orderedMetas
    .filter((meta) => matchesNationalNumber(nationalNumber, meta))
    .map((meta) => meta.region);
  const fallbackMeta =
    preferredMeta ?? possibleMetas[0] ?? orderedMetas[0] ?? undefined;
  const regionMeta = selectedMeta ?? fallbackMeta;

  return {
    kind: "phone",
    e164: `+${countryCallingCode}${nationalNumber}`,
    countryCallingCode,
    nationalNumber,
    region: regionMeta?.region,
    possibleRegions: moveToFront(
      generalMatchRegions.length > 0
        ? generalMatchRegions
        : possibleMetas.map((meta) => meta.region),
      regionMeta?.region,
    ),
    type,
    isPossible: possibleMetas.length > 0,
    isValid,
    isMobileEligible: type === "MOBILE" || type === "FIXED_LINE_OR_MOBILE",
  };
}

function moveToFront<T>(values: readonly T[], first: T | undefined): T[] {
  if (first === undefined || !values.includes(first)) {
    return [...values];
  }

  return [first, ...values.filter((value) => value !== first)];
}

/** libphonenumber lists the main country of a shared calling code first. */
function orderByMainCountry(
  countryMetas: readonly GeneratedPhoneCountryMeta[],
): readonly GeneratedPhoneCountryMeta[] {
  return [...countryMetas].sort(
    (left, right) =>
      Number(right.mainCountryForCode === true) -
      Number(left.mainCountryForCode === true),
  );
}

/**
 * Mirrors libphonenumber's `getRegionCodeForNumberFromRegionList`: a region
 * with leading digits wins when they match; otherwise the first region (main
 * country first) for which the number has a known type wins. Matching only the
 * general pattern is not enough, because shared calling codes overlap.
 */
function getRegionMetaForNumber(
  nationalNumber: string,
  orderedMetas: readonly GeneratedPhoneCountryMeta[],
): GeneratedPhoneCountryMeta | undefined {
  for (const meta of orderedMetas) {
    if (meta.leadingDigits !== undefined) {
      if (matchesLeadingDigits(nationalNumber, meta.leadingDigits)) {
        return meta;
      }
    } else if (getPhoneNumberType(nationalNumber, meta) !== undefined) {
      return meta;
    }
  }

  return undefined;
}

function assertPhoneValueAllowed(
  value: PhoneValue,
  options: PhoneParseOptions,
): void {
  const validationMode = options.validationMode ?? "mobile";

  if (value.region === "001" && options.includeNonGeographic !== true) {
    throw new NumeratorError("UNSUPPORTED_PHONE_REGION", {
      region: value.region,
      countryCallingCode: value.countryCallingCode,
    });
  }

  if (validationMode === "possible" && value.isPossible) {
    return;
  }

  if (validationMode === "strict" && value.isValid) {
    return;
  }

  if (validationMode === "mobile" && value.isValid && value.isMobileEligible) {
    return;
  }

  throw new NumeratorError("INVALID_PHONE_NUMBER", {
    e164: value.e164,
    validationMode,
    type: value.type,
  });
}

/**
 * Mirrors libphonenumber's `getNumberTypeHelper`. Returns `undefined` (the
 * libphonenumber UNKNOWN type) when the number matches no type pattern, which
 * also makes the number invalid for that region.
 */
function getPhoneNumberType(
  nationalNumber: string,
  meta: GeneratedPhoneCountryMeta,
): PhoneNumberType | undefined {
  if (!matchesNationalNumber(nationalNumber, meta)) {
    return undefined;
  }

  for (const phoneType of [
    "PREMIUM_RATE",
    "TOLL_FREE",
    "SHARED_COST",
    "VOIP",
    "PERSONAL_NUMBER",
    "PAGER",
    "UAN",
    "VOICEMAIL",
  ] as const) {
    const pattern = meta.typePatterns?.[phoneType];

    if (pattern && matchesPattern(nationalNumber, pattern)) {
      return phoneType;
    }
  }

  const fixedLinePattern = meta.typePatterns?.FIXED_LINE;
  const mobilePattern = meta.typePatterns?.MOBILE ?? meta.mobilePattern;
  const matchesMobile =
    mobilePattern !== undefined &&
    matchesPattern(nationalNumber, mobilePattern);

  if (
    fixedLinePattern !== undefined &&
    matchesPattern(nationalNumber, fixedLinePattern)
  ) {
    return fixedLinePattern === mobilePattern || matchesMobile
      ? "FIXED_LINE_OR_MOBILE"
      : "FIXED_LINE";
  }

  if (matchesMobile) {
    return "MOBILE";
  }

  return undefined;
}

function isPossibleLength(
  length: number,
  meta: GeneratedPhoneCountryMeta,
): boolean {
  return meta.possibleLengths.includes(length);
}

function matchesPattern(value: string, pattern: string): boolean {
  return new RegExp(`^(?:${pattern})$`).test(value);
}

function matchesLeadingDigits(value: string, pattern: string): boolean {
  return new RegExp(`^(?:${pattern})`).test(value);
}
