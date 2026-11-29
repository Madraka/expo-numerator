import { getIbanCountrySpec } from "./ibanRegistry";
import type {
  IbanAccessibilityLabelOptions,
  IbanFormatOptions,
  IbanMaskOptions,
  IbanValidationResult,
  IbanValidationStatus,
  IbanValue,
} from "./ibanTypes";
import { NumeratorError } from "../core/errors/NumeratorError";
import { normalizeCaughtError } from "../core/errors/normalizeCaughtError";
import type { NumeratorResult } from "../core/value/safeConstructors";
import { normalizeDigits } from "../locale/normalizeDigits";

export const MAX_IBAN_LENGTH = 34;
export const DEFAULT_IBAN_GROUP_SIZE = 4;

export function normalizeIban(text: string): string {
  const candidate = readIbanCandidate(text);

  if (candidate.invalidCharacters) {
    throw invalidIban("characters", candidate.normalized.length);
  }

  if (candidate.normalized.length === 0) {
    throw invalidIban("empty", 0);
  }

  if (candidate.normalized.length > MAX_IBAN_LENGTH) {
    throw invalidIban("length", candidate.normalized.length);
  }

  return candidate.normalized;
}

export function sanitizeIbanInputText(text: string): string {
  if (typeof text !== "string") {
    return "";
  }

  const normalized = stripIbanPrefix(
    normalizeDigits(text.slice(0, MAX_RAW_IBAN_INPUT_LENGTH).normalize("NFKC")),
  );

  return Array.from(normalized, (character) =>
    /[A-Za-z0-9]/.test(character) ? character.toUpperCase() : "",
  )
    .join("")
    .slice(0, MAX_IBAN_LENGTH);
}

export function formatIban(
  input: string | IbanValue,
  options: IbanFormatOptions = {},
): string {
  const normalized = normalizeIban(getIbanText(input));
  const separator = validateSeparator(options.separator ?? " ");

  return groupIbanCharacters(normalized, separator);
}

export function validateIban(text: string): IbanValidationResult {
  const candidate = readIbanCandidate(text);
  const normalized = candidate.normalized;
  const actualLength = normalized.length;

  if (candidate.invalidCharacters) {
    return result(
      "invalid-characters",
      actualLength,
      getCountryCode(normalized),
      null,
      null,
      invalidIban("characters", actualLength),
    );
  }

  if (actualLength === 0) {
    return result("empty", 0, null, null, null, null);
  }

  if (actualLength > MAX_IBAN_LENGTH) {
    return result(
      "invalid-length",
      actualLength,
      getCountryCode(normalized),
      null,
      null,
      invalidIban("length", actualLength),
    );
  }

  if (
    !/^[A-Z]/.test(normalized) ||
    (actualLength >= 2 && !/^[A-Z]{2}/.test(normalized))
  ) {
    return invalidStructure(actualLength, getCountryCode(normalized), null);
  }

  if (actualLength < 2) {
    return result("incomplete", actualLength, null, null, null, null);
  }

  const countryCode = normalized.slice(0, 2);
  const countrySpec = getIbanCountrySpec(countryCode);

  if (countrySpec === null) {
    return result(
      "invalid-country",
      actualLength,
      countryCode,
      null,
      null,
      new NumeratorError("INVALID_IBAN_COUNTRY", { countryCode }),
    );
  }

  const expectedLength = countrySpec.ibanLength;

  if (actualLength >= 3 && !/^\d$/.test(normalized[2] ?? "")) {
    return invalidStructure(actualLength, countryCode, expectedLength);
  }

  if (actualLength >= 4 && !/^\d$/.test(normalized[3] ?? "")) {
    return invalidStructure(actualLength, countryCode, expectedLength);
  }

  if (actualLength < expectedLength) {
    return result(
      "incomplete",
      actualLength,
      countryCode,
      expectedLength,
      null,
      null,
    );
  }

  if (actualLength > expectedLength) {
    return result(
      "invalid-length",
      actualLength,
      countryCode,
      expectedLength,
      null,
      invalidIban("length", actualLength, countryCode, expectedLength),
    );
  }

  if (
    !new RegExp(`^(?:${countrySpec.bbanPattern})$`).test(normalized.slice(4))
  ) {
    return invalidStructure(actualLength, countryCode, expectedLength);
  }

  const checksum = passesNormalizedIbanChecksum(normalized);

  if (!checksum) {
    return result(
      "invalid-checksum",
      actualLength,
      countryCode,
      expectedLength,
      false,
      invalidIban("checksum", actualLength, countryCode, expectedLength),
    );
  }

  return result("valid", actualLength, countryCode, expectedLength, true, null);
}

export function parseIban(text: string | IbanValue): IbanValue {
  if (isIbanValue(text)) {
    return text;
  }

  const normalized = normalizeIban(text);
  const validation = validateIban(normalized);

  if (validation.status !== "valid") {
    throw validation.error ?? invalidIban(validation.status, normalized.length);
  }

  return Object.freeze({
    kind: "iban",
    iban: normalized,
    countryCode: normalized.slice(0, 2),
    checkDigits: normalized.slice(2, 4),
    bban: normalized.slice(4),
  });
}

export function safeParseIban(
  text: string | IbanValue,
): NumeratorResult<IbanValue> {
  try {
    return Object.freeze({ ok: true, value: parseIban(text) });
  } catch (error) {
    return Object.freeze({
      ok: false,
      error: normalizeCaughtError(error, "IBAN parse failed."),
    });
  }
}

export function isValidIban(text: string | IbanValue): boolean {
  return isIbanValue(text) || validateIban(text).status === "valid";
}

export function passesIbanChecksum(text: string): boolean {
  const normalized = normalizeIban(text);

  if (!/^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(normalized)) {
    return false;
  }

  return passesNormalizedIbanChecksum(normalized);
}

export function getIbanLast4(text: string | IbanValue): string {
  return parseIban(text).iban.slice(-4);
}

export function maskIban(
  text: string | IbanValue,
  options: IbanMaskOptions = {},
): string {
  const value = parseIban(text).iban;
  const visibleStart = options.visibleStart ?? 4;
  const visibleEnd = options.visibleEnd ?? 4;

  validateVisibleCharacters(visibleStart, "visibleStart");
  validateVisibleCharacters(visibleEnd, "visibleEnd");

  if (visibleStart + visibleEnd >= value.length) {
    throw invalidIban("maskVisibility", value.length);
  }

  const maskCharacter = validateMaskCharacter(options.maskCharacter ?? "•");
  const masked = `${value.slice(0, visibleStart)}${maskCharacter.repeat(
    value.length - visibleStart - visibleEnd,
  )}${value.slice(-visibleEnd)}`;

  return groupIbanCharacters(
    masked,
    validateSeparator(options.separator ?? " "),
  );
}

export function formatIbanAccessibilityLabel(
  text: string | IbanValue,
  options: IbanAccessibilityLabelOptions = {},
): string {
  const value = parseIban(text);
  const last4 = value.iban.slice(-4);
  const ending =
    options.separateCharacters === false ? last4 : Array.from(last4).join(" ");

  return `${options.ibanLabel ?? "IBAN"}, ${value.countryCode}, ${
    options.endingInLabel ?? "ending in"
  } ${ending}`;
}

export function isIbanValue(value: unknown): value is IbanValue {
  if (
    typeof value === "object" &&
    value !== null &&
    (value as { readonly kind?: unknown }).kind === "iban" &&
    typeof (value as { readonly iban?: unknown }).iban === "string" &&
    typeof (value as { readonly countryCode?: unknown }).countryCode ===
      "string" &&
    typeof (value as { readonly checkDigits?: unknown }).checkDigits ===
      "string" &&
    typeof (value as { readonly bban?: unknown }).bban === "string"
  ) {
    const candidate = value as IbanValue;

    return (
      candidate.countryCode === candidate.iban.slice(0, 2) &&
      candidate.checkDigits === candidate.iban.slice(2, 4) &&
      candidate.bban === candidate.iban.slice(4) &&
      validateIban(candidate.iban).status === "valid"
    );
  }

  return false;
}

function passesNormalizedIbanChecksum(iban: string): boolean {
  const rearranged = `${iban.slice(4)}${iban.slice(0, 4)}`;
  let remainder = 0;

  for (const character of rearranged) {
    if (/\d/.test(character)) {
      remainder = (remainder * 10 + Number(character)) % 97;
    } else {
      const value = character.charCodeAt(0) - 55;
      remainder = (remainder * 100 + value) % 97;
    }
  }

  return remainder === 1;
}

// Generous cap on raw text before per-character work (spacing included).
const MAX_RAW_IBAN_INPUT_LENGTH = 256;

/**
 * Paper statements print "IBAN GB82 WEST …" (ISO 13616 paper format); drop
 * that label when it is followed by a country code and check digits.
 */
function stripIbanPrefix(text: string): string {
  return text.replace(/^\s*IBAN[\s:]*(?=[A-Za-z]{2}\s*\d)/i, "");
}

function readIbanCandidate(text: string): {
  readonly normalized: string;
  readonly invalidCharacters: boolean;
} {
  if (typeof text !== "string") {
    return { normalized: "", invalidCharacters: true };
  }

  if (text.length > MAX_RAW_IBAN_INPUT_LENGTH) {
    return { normalized: "", invalidCharacters: true };
  }

  const normalizedDigits = stripIbanPrefix(
    normalizeDigits(text.normalize("NFKC")),
  );
  let normalized = "";
  let invalidCharacters = false;

  for (const character of Array.from(normalizedDigits)) {
    if (/[A-Za-z0-9]/.test(character)) {
      normalized += character.toUpperCase();
    } else if (!/[\s-]/u.test(character)) {
      invalidCharacters = true;
    }
  }

  return { normalized, invalidCharacters };
}

function result(
  status: IbanValidationStatus,
  actualLength: number,
  countryCode: string | null,
  expectedLength: number | null,
  passesChecksum: boolean | null,
  error: NumeratorError | null,
): IbanValidationResult {
  return Object.freeze({
    status,
    isValidFormat: status === "valid",
    countryCode,
    expectedLength,
    actualLength,
    passesChecksum,
    error,
  });
}

function invalidStructure(
  actualLength: number,
  countryCode: string | null,
  expectedLength: number | null,
): IbanValidationResult {
  return result(
    "invalid-structure",
    actualLength,
    countryCode,
    expectedLength,
    null,
    invalidIban("structure", actualLength, countryCode, expectedLength),
  );
}

function invalidIban(
  reason: string,
  actualLength: number,
  countryCode: string | null = null,
  expectedLength: number | null = null,
): NumeratorError {
  return new NumeratorError("INVALID_IBAN", {
    reason,
    actualLength,
    countryCode,
    expectedLength,
  });
}

function getIbanText(input: string | IbanValue): string {
  return typeof input === "string" ? input : input.iban;
}

function getCountryCode(normalized: string): string | null {
  return normalized.length >= 2 && /^[A-Z]{2}/.test(normalized)
    ? normalized.slice(0, 2)
    : null;
}

function groupIbanCharacters(value: string, separator: string): string {
  const groups: string[] = [];

  for (
    let offset = 0;
    offset < value.length;
    offset += DEFAULT_IBAN_GROUP_SIZE
  ) {
    groups.push(value.slice(offset, offset + DEFAULT_IBAN_GROUP_SIZE));
  }

  return groups.join(separator);
}

function validateSeparator(separator: string): string {
  if (
    typeof separator !== "string" ||
    separator.length === 0 ||
    /[A-Za-z0-9]/.test(separator)
  ) {
    throw invalidIban("separator", 0);
  }

  return separator;
}

function validateMaskCharacter(character: string): string {
  if (
    typeof character !== "string" ||
    Array.from(character).length !== 1 ||
    /[A-Za-z0-9\s]/.test(character)
  ) {
    throw invalidIban("maskCharacter", 0);
  }

  return character;
}

function validateVisibleCharacters(value: number, reason: string): void {
  if (!Number.isInteger(value) || value < 0 || value > 4) {
    throw invalidIban(reason, 0);
  }
}
