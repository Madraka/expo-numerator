import type {
  PaymentCardMaskOptions,
  PaymentCardNumberFormatOptions,
} from "./paymentCardTypes";
import { NumeratorError } from "../core/errors/NumeratorError";
import { normalizeDigits } from "../locale/normalizeDigits";

export const MAX_PAYMENT_CARD_NUMBER_LENGTH = 19;
const MIN_PAYMENT_CARD_NUMBER_LENGTH = 12;
export const DEFAULT_PAYMENT_CARD_NUMBER_LENGTHS = Object.freeze(
  Array.from(
    {
      length:
        MAX_PAYMENT_CARD_NUMBER_LENGTH - MIN_PAYMENT_CARD_NUMBER_LENGTH + 1,
    },
    (_, index) => index + MIN_PAYMENT_CARD_NUMBER_LENGTH,
  ),
);
export const DEFAULT_PAYMENT_CARD_NUMBER_GROUPING = Object.freeze([
  4, 4, 4, 4, 3,
]);

// Generous cap on raw text (spaces, hyphens, full-width forms included).
const MAX_RAW_CARD_INPUT_LENGTH = 256;

export function normalizePaymentCardNumber(number: string): string {
  if (typeof number !== "string") {
    throw invalidNumber("type", 0);
  }

  // Reject absurd input before doing per-character work on it.
  if (number.length > MAX_RAW_CARD_INPUT_LENGTH) {
    throw invalidNumber("length", 0);
  }

  const normalized = normalizeDigits(number.normalize("NFKC"));

  if (!/^[\d\s-]*$/.test(normalized)) {
    throw invalidNumber("characters", countAsciiDigits(normalized));
  }

  const digits = normalized.replace(/[\s-]/g, "");

  if (digits.length === 0 || digits.length > MAX_PAYMENT_CARD_NUMBER_LENGTH) {
    throw invalidNumber("length", digits.length);
  }

  return digits;
}

export function sanitizePaymentCardNumberInput(number: string): string {
  const raw =
    typeof number === "string"
      ? number.slice(0, MAX_RAW_CARD_INPUT_LENGTH)
      : "";

  return Array.from(normalizeDigits(raw.normalize("NFKC")), (character) =>
    /\d/.test(character) ? character : "",
  )
    .join("")
    .slice(0, MAX_PAYMENT_CARD_NUMBER_LENGTH);
}

export function formatPaymentCardNumber(
  number: string,
  options: PaymentCardNumberFormatOptions = {},
): string {
  const digits = normalizePaymentCardNumber(number);
  const grouping = validateGrouping(
    options.grouping ?? DEFAULT_PAYMENT_CARD_NUMBER_GROUPING,
  );

  return groupPaymentCardDigits(digits, grouping).join(" ");
}

export function maskPaymentCardNumber(
  number: string,
  options: PaymentCardMaskOptions = {},
): string {
  const digits = normalizePaymentCardNumber(number);
  const visibleEnd = options.visibleEnd ?? 4;

  if (!Number.isInteger(visibleEnd) || visibleEnd < 0 || visibleEnd > 4) {
    throw invalidNumber("visibleEnd", digits.length);
  }

  const maskCharacter = validateMaskCharacter(options.maskCharacter ?? "•");
  const visibleDigits = visibleEnd === 0 ? "" : digits.slice(-visibleEnd);

  if ((options.style ?? "compact") === "compact") {
    return visibleEnd === 0
      ? maskCharacter.repeat(4)
      : `${maskCharacter.repeat(4)} ${visibleDigits}`;
  }

  const hiddenLength = Math.max(0, digits.length - visibleEnd);
  const masked = `${maskCharacter.repeat(hiddenLength)}${visibleDigits}`;

  if (options.grouping === undefined) {
    // Group from the right so the visible digits stay one group for 14-, 15-
    // and 19-digit numbers ("••• •••• •••• 0005", not "•••• •••• •••0 005").
    return groupFromEnd(masked, 4).join(" ");
  }

  return groupPaymentCardDigits(
    masked,
    validateGrouping(options.grouping),
  ).join(" ");
}

export function getPaymentCardLast4(number: string): string {
  const digits = normalizePaymentCardNumber(number);

  if (digits.length < 4) {
    throw invalidNumber("last4", digits.length);
  }

  return digits.slice(-4);
}

export function passesPaymentCardChecksum(number: string): boolean {
  const digits = normalizePaymentCardNumber(number);

  if (
    digits.length < MIN_PAYMENT_CARD_NUMBER_LENGTH ||
    digits.length > MAX_PAYMENT_CARD_NUMBER_LENGTH
  ) {
    return false;
  }

  let sum = 0;
  let double = false;

  for (let index = digits.length - 1; index >= 0; index -= 1) {
    let digit = Number(digits[index]);

    if (double) {
      digit *= 2;
      if (digit > 9) {
        digit -= 9;
      }
    }

    sum += digit;
    double = !double;
  }

  return sum % 10 === 0;
}

export function validatePaymentCardNumberLengths(
  lengths: readonly number[] = DEFAULT_PAYMENT_CARD_NUMBER_LENGTHS,
): readonly number[] {
  const normalized = [...new Set(lengths)].sort((left, right) => left - right);

  if (
    normalized.length === 0 ||
    normalized.some(
      (length) =>
        !Number.isInteger(length) ||
        length < MIN_PAYMENT_CARD_NUMBER_LENGTH ||
        length > MAX_PAYMENT_CARD_NUMBER_LENGTH,
    )
  ) {
    throw invalidNumber("acceptedLengths", 0);
  }

  return Object.freeze(normalized);
}

export function validatePaymentCardGrouping(
  grouping: readonly number[],
): readonly number[] {
  return validateGrouping(grouping);
}

function validateGrouping(grouping: readonly number[]): readonly number[] {
  if (
    grouping.length === 0 ||
    grouping.some((size) => !Number.isInteger(size) || size <= 0) ||
    grouping.reduce((total, size) => total + size, 0) >
      MAX_PAYMENT_CARD_NUMBER_LENGTH
  ) {
    throw invalidNumber("grouping", 0);
  }

  return grouping;
}

function validateMaskCharacter(character: string): string {
  if (
    typeof character !== "string" ||
    Array.from(character).length !== 1 ||
    /[\d\s]/.test(character)
  ) {
    throw invalidNumber("maskCharacter", 0);
  }

  return character;
}

function groupFromEnd(text: string, size: number): string[] {
  const characters = Array.from(text);
  const groups: string[] = [];

  for (let end = characters.length; end > 0; end -= size) {
    groups.unshift(characters.slice(Math.max(0, end - size), end).join(""));
  }

  return groups;
}

function groupPaymentCardDigits(
  digits: string,
  grouping: readonly number[],
): string[] {
  const groups: string[] = [];
  let offset = 0;

  for (const size of grouping) {
    if (offset >= digits.length) {
      break;
    }

    groups.push(digits.slice(offset, offset + size));
    offset += size;
  }

  if (offset < digits.length) {
    groups.push(digits.slice(offset));
  }

  return groups;
}

function countAsciiDigits(value: string): number {
  return Array.from(value).filter((character) => /\d/.test(character)).length;
}

function invalidNumber(reason: string, digitCount: number): NumeratorError {
  return new NumeratorError("INVALID_PAYMENT_CARD_NUMBER", {
    reason,
    digitCount,
  });
}
