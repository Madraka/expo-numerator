import {
  isPaymentCardExpired,
  parsePaymentCardExpiryDigits,
} from "./paymentCardExpiry";
import {
  DEFAULT_PAYMENT_CARD_NUMBER_GROUPING,
  DEFAULT_PAYMENT_CARD_NUMBER_LENGTHS,
  formatPaymentCardNumber,
  getPaymentCardLast4,
  maskPaymentCardNumber,
  passesPaymentCardChecksum,
  sanitizePaymentCardNumberInput,
  validatePaymentCardGrouping,
  validatePaymentCardNumberLengths,
} from "./paymentCardNumber";
import type {
  PaymentCardBrandMatch,
  PaymentCardFieldStatus,
  PaymentCardInputField,
  PaymentCardInputFieldState,
  PaymentCardInputOptions,
  PaymentCardInputPublicState,
  PaymentCardSensitiveDetails,
  PaymentCardTextSelection,
} from "./paymentCardTypes";
import { NumeratorError } from "../core/errors/NumeratorError";
import { normalizeDigits } from "../locale/normalizeDigits";

export const DEFAULT_PAYMENT_CARD_SECURITY_CODE_LENGTHS = Object.freeze([3, 4]);
const MAX_PAYMENT_CARD_SECURITY_CODE_LENGTH = 4;
const CANONICAL_PAYMENT_CARD_EXPIRY_DIGITS = 4;
const MAX_PAYMENT_CARD_EXPIRY_INPUT_DIGITS = 6;

const EMPTY_SELECTION = Object.freeze({ start: 0, end: 0 });
const EMPTY_TOUCHED_FIELDS = Object.freeze({
  number: false,
  expiry: false,
  securityCode: false,
});

export function createPaymentCardInputState(): PaymentCardInputFieldState {
  return Object.freeze({
    numberDigits: "",
    expiryDigits: "",
    securityCodeDigits: "",
    numberText: "",
    expiryText: "",
    numberSelection: EMPTY_SELECTION,
    expirySelection: EMPTY_SELECTION,
    securityCodeSelection: EMPTY_SELECTION,
    selectionSyncField: null,
    focusedField: null,
    touchedFields: EMPTY_TOUCHED_FIELDS,
  });
}

export function applyPaymentCardNumberText(
  state: PaymentCardInputFieldState,
  text: string,
  selection: PaymentCardTextSelection = collapsedSelection(text.length),
  options: PaymentCardInputOptions = {},
): PaymentCardInputFieldState {
  const digits = sanitizePaymentCardNumberInput(text);
  const grouping =
    getResolvedBrandMatch(digits, options)?.grouping ??
    DEFAULT_PAYMENT_CARD_NUMBER_GROUPING;
  validatePaymentCardGrouping(grouping);
  const formatted = formatDigits(digits, grouping);
  const digitsBeforeCaret = sanitizePaymentCardNumberInput(
    text.slice(0, selection.end),
  ).length;
  const caret = getCaretForDigitIndex(formatted, digitsBeforeCaret);

  return freezeState({
    ...state,
    numberDigits: digits,
    numberText: formatted,
    numberSelection: collapsedSelection(caret),
    selectionSyncField: formatted === text ? null : "number",
  });
}

export function applyPaymentCardNumberNativeTextChange(
  state: PaymentCardInputFieldState,
  nativeText: string,
  options: PaymentCardInputOptions = {},
): PaymentCardInputFieldState {
  if (
    nativeText === state.numberText ||
    shouldIgnoreBlurredNativeClear(state, "number", nativeText)
  ) {
    return state;
  }

  return applyPaymentCardNumberText(
    state,
    nativeText,
    getNativeTextCaret(state.numberText, nativeText),
    options,
  );
}

export function applyPaymentCardExpiryText(
  state: PaymentCardInputFieldState,
  text: string,
  selection: PaymentCardTextSelection = collapsedSelection(text.length),
): PaymentCardInputFieldState {
  const normalized = normalizeDigits(text);
  const digits = normalizePaymentCardExpiryInput(normalized);
  const formatted = formatExpiryDigits(digits);
  const digitsBeforeCaret = Array.from(
    normalizeDigits(text.slice(0, selection.end)),
  ).filter((character) => /\d/.test(character)).length;
  const caret = getCaretForDigitIndex(formatted, digitsBeforeCaret);

  return freezeState({
    ...state,
    expiryDigits: digits,
    expiryText: formatted,
    expirySelection: collapsedSelection(caret),
    selectionSyncField: formatted === text ? null : "expiry",
  });
}

export function applyPaymentCardExpiryNativeTextChange(
  state: PaymentCardInputFieldState,
  nativeText: string,
): PaymentCardInputFieldState {
  if (nativeText === state.expiryText) {
    return state;
  }

  return applyPaymentCardExpiryText(
    state,
    nativeText,
    getNativeTextCaret(state.expiryText, nativeText),
  );
}

export function applyPaymentCardSecurityCodeText(
  state: PaymentCardInputFieldState,
  text: string,
  selection: PaymentCardTextSelection = collapsedSelection(text.length),
  options: PaymentCardInputOptions = {},
): PaymentCardInputFieldState {
  const lengths = getSecurityCodeLengths(state.numberDigits, options);
  const maxLength = Math.max(...lengths);
  const normalized = normalizeDigits(text);
  const digits = Array.from(normalized, (character) =>
    /\d/.test(character) ? character : "",
  )
    .join("")
    .slice(0, maxLength);
  const nextSelection = clampSelection(selection, digits);

  return freezeState({
    ...state,
    securityCodeDigits: digits,
    securityCodeSelection: nextSelection,
    selectionSyncField: digits === text ? null : "securityCode",
  });
}

export function applyPaymentCardSecurityCodeNativeTextChange(
  state: PaymentCardInputFieldState,
  nativeText: string,
  options: PaymentCardInputOptions = {},
): PaymentCardInputFieldState {
  if (
    nativeText === state.securityCodeDigits ||
    shouldIgnoreBlurredNativeClear(state, "securityCode", nativeText)
  ) {
    return state;
  }

  return applyPaymentCardSecurityCodeText(
    state,
    nativeText,
    getNativeTextCaret(state.securityCodeDigits, nativeText),
    options,
  );
}

export function focusPaymentCardInputField(
  state: PaymentCardInputFieldState,
  field: PaymentCardInputField,
  options: PaymentCardInputOptions = {},
): PaymentCardInputFieldState {
  const grouping =
    getResolvedBrandMatch(state.numberDigits, options)?.grouping ??
    DEFAULT_PAYMENT_CARD_NUMBER_GROUPING;
  const numberText =
    field === "number"
      ? formatDigits(state.numberDigits, grouping)
      : state.numberText;
  const numberSelection =
    field === "number"
      ? collapsedSelection(numberText.length)
      : state.numberSelection;
  const shouldSyncNumberSelection =
    field === "number" &&
    (numberText !== state.numberText ||
      !selectionsEqual(numberSelection, state.numberSelection));

  return freezeState({
    ...state,
    focusedField: field,
    numberText,
    numberSelection,
    selectionSyncField: shouldSyncNumberSelection ? "number" : null,
  });
}

export function blurPaymentCardInputField(
  state: PaymentCardInputFieldState,
  field: PaymentCardInputField,
  options: PaymentCardInputOptions = {},
): PaymentCardInputFieldState {
  const shouldMask =
    field === "number" &&
    (options.maskOnBlur ?? true) &&
    state.numberDigits.length >= 4;
  const numberText = shouldMask
    ? maskPaymentCardNumber(state.numberDigits, {
        maskCharacter: options.maskCharacter,
      })
    : state.numberText;

  return freezeState({
    ...state,
    focusedField: state.focusedField === field ? null : state.focusedField,
    touchedFields: Object.freeze({
      ...state.touchedFields,
      [field]: true,
    }),
    numberText,
    numberSelection: shouldMask
      ? collapsedSelection(numberText.length)
      : state.numberSelection,
    selectionSyncField: null,
  });
}

export function setPaymentCardInputSelection(
  state: PaymentCardInputFieldState,
  field: PaymentCardInputField,
  selection: PaymentCardTextSelection,
): PaymentCardInputFieldState {
  const text = getFieldText(state, field);
  const key = `${field}Selection` as const;
  const nextSelection = clampSelection(selection, text);

  if (state.selectionSyncField === field) {
    return selectionsEqual(state[key], nextSelection)
      ? freezeState({ ...state, selectionSyncField: null })
      : state;
  }

  if (selectionsEqual(state[key], nextSelection)) {
    return state;
  }

  return freezeState({
    ...state,
    [key]: nextSelection,
  });
}

export function clearPaymentCardInputState(): PaymentCardInputFieldState {
  return createPaymentCardInputState();
}

export function commitPaymentCardInputState(
  state: PaymentCardInputFieldState,
  options: PaymentCardInputOptions = {},
): PaymentCardInputFieldState {
  const shouldMask =
    (options.maskOnBlur ?? true) && state.numberDigits.length >= 4;
  const numberText = shouldMask
    ? maskPaymentCardNumber(state.numberDigits, {
        maskCharacter: options.maskCharacter,
      })
    : state.numberText;

  return freezeState({
    ...state,
    focusedField: null,
    touchedFields: Object.freeze({
      number: true,
      expiry: true,
      securityCode: true,
    }),
    numberText,
    numberSelection: shouldMask
      ? collapsedSelection(numberText.length)
      : state.numberSelection,
    selectionSyncField: null,
  });
}

export function getPaymentCardInputPublicState(
  state: PaymentCardInputFieldState,
  options: PaymentCardInputOptions = {},
): PaymentCardInputPublicState {
  const brandMatch = getResolvedBrandMatch(state.numberDigits, options);
  const numberLengths = validatePaymentCardNumberLengths(
    brandMatch?.numberLengths ??
      options.acceptedNumberLengths ??
      DEFAULT_PAYMENT_CARD_NUMBER_LENGTHS,
  );
  const checksum =
    state.numberDigits.length === 0
      ? null
      : passesPaymentCardChecksum(state.numberDigits);
  const numberCommitted =
    state.touchedFields.number && state.focusedField !== "number";
  const requiresCommitForGenericLength =
    brandMatch?.numberLengths === undefined &&
    options.acceptedNumberLengths === undefined;
  const numberStatus = getNumberStatus(
    state.numberDigits.length,
    numberLengths,
    checksum,
    numberCommitted,
    requiresCommitForGenericLength,
  );
  const expiry = parsePaymentCardExpiryDigits(state.expiryDigits);
  const expired =
    expiry === null
      ? null
      : isPaymentCardExpired(expiry, { asOf: options.now ?? new Date() });
  const expiryStatus = getExpiryStatus(
    state.expiryDigits,
    expiry,
    expired,
    state.touchedFields.expiry,
    state.focusedField === "expiry" && isTypingFourDigitYear(state.expiryText),
  );
  const securityCodeLengths = getSecurityCodeLengths(
    state.numberDigits,
    options,
  );
  const securityCodeStatus = getSecurityCodeStatus(
    state.securityCodeDigits.length,
    securityCodeLengths,
    state.touchedFields.securityCode,
  );
  const error = getInputError(numberStatus, expiryStatus, securityCodeStatus);
  const isStructurallyValid =
    numberStatus === "complete" &&
    expiryStatus === "complete" &&
    securityCodeStatus === "complete";
  const canExposeLast4 =
    numberStatus === "complete" &&
    state.touchedFields.number &&
    state.focusedField !== "number";

  return Object.freeze({
    number: Object.freeze({
      status: numberStatus,
      digitCount: state.numberDigits.length,
      last4: canExposeLast4 ? getPaymentCardLast4(state.numberDigits) : null,
      passesChecksum:
        numberCommitted || numberStatus === "complete" ? checksum : null,
      ...(brandMatch === null ? {} : { brand: brandMatch.brand }),
    }),
    expiry: Object.freeze({
      status: expiryStatus,
      month: expiry?.expiryMonth ?? null,
      year: expiry?.expiryYear ?? null,
      expired,
    }),
    securityCode: Object.freeze({
      status: securityCodeStatus,
      digitCount: state.securityCodeDigits.length,
    }),
    isComplete: isStructurallyValid,
    isStructurallyValid,
    focusedField: state.focusedField,
    error,
  });
}

export function getPaymentCardInputPublicStateSignature(
  state: PaymentCardInputPublicState,
): string {
  return JSON.stringify(state);
}

export function readPaymentCardSensitiveDetails(
  state: PaymentCardInputFieldState,
  options: PaymentCardInputOptions = {},
): PaymentCardSensitiveDetails | null {
  const publicState = getPaymentCardInputPublicState(state, options);
  const expiry = parsePaymentCardExpiryDigits(state.expiryDigits);

  if (!publicState.isStructurallyValid || expiry === null) {
    return null;
  }

  return Object.freeze({
    number: state.numberDigits,
    expiryMonth: expiry.expiryMonth,
    expiryYear: expiry.expiryYear,
    securityCode: state.securityCodeDigits,
  });
}

function getResolvedBrandMatch(
  digits: string,
  options: PaymentCardInputOptions,
): PaymentCardBrandMatch | null {
  if (options.brandResolver === undefined || digits.length === 0) {
    return null;
  }

  let match: PaymentCardBrandMatch | null;

  try {
    match = options.brandResolver(digits.slice(0, 8));
  } catch {
    throw invalidNumber("brandResolver", digits.length);
  }

  if (match === null) {
    return null;
  }

  if (typeof match.brand !== "string" || match.brand.trim().length === 0) {
    throw invalidNumber("brand", digits.length);
  }

  if (match.numberLengths !== undefined) {
    validatePaymentCardNumberLengths(match.numberLengths);
  }

  if (match.grouping !== undefined) {
    validatePaymentCardGrouping(match.grouping);
  }

  if (match.securityCodeLengths !== undefined) {
    validateSecurityCodeLengths(match.securityCodeLengths);
  }

  return Object.freeze({
    brand: match.brand.trim(),
    ...(match.numberLengths === undefined
      ? {}
      : { numberLengths: Object.freeze([...match.numberLengths]) }),
    ...(match.grouping === undefined
      ? {}
      : { grouping: Object.freeze([...match.grouping]) }),
    ...(match.securityCodeLengths === undefined
      ? {}
      : {
          securityCodeLengths: Object.freeze([...match.securityCodeLengths]),
        }),
  });
}

function getSecurityCodeLengths(
  numberDigits: string,
  options: PaymentCardInputOptions,
): readonly number[] {
  const brandLengths = getResolvedBrandMatch(
    numberDigits,
    options,
  )?.securityCodeLengths;

  return validateSecurityCodeLengths(
    brandLengths ??
      options.acceptedSecurityCodeLengths ??
      DEFAULT_PAYMENT_CARD_SECURITY_CODE_LENGTHS,
  );
}

function validateSecurityCodeLengths(
  lengths: readonly number[],
): readonly number[] {
  const normalized = [...new Set(lengths)].sort((left, right) => left - right);

  if (
    normalized.length === 0 ||
    normalized.some(
      (length) =>
        !Number.isInteger(length) ||
        length < 1 ||
        length > MAX_PAYMENT_CARD_SECURITY_CODE_LENGTH,
    )
  ) {
    throw new NumeratorError("INVALID_PAYMENT_CARD_SECURITY_CODE", {
      reason: "acceptedLengths",
    });
  }

  return Object.freeze(normalized);
}

function getNumberStatus(
  digitCount: number,
  acceptedLengths: readonly number[],
  checksum: boolean | null,
  committed: boolean,
  requiresCommitForGenericLength: boolean,
): PaymentCardFieldStatus {
  if (digitCount === 0) {
    return "empty";
  }

  const lengthAccepted = acceptedLengths.includes(digitCount);
  const minLength = Math.min(...acceptedLengths);
  const maxLength = Math.max(...acceptedLengths);

  if (committed) {
    return lengthAccepted && checksum === true ? "complete" : "invalid";
  }

  if (lengthAccepted && checksum === true) {
    const hasLongerAcceptedLength = acceptedLengths.some(
      (length) => length > digitCount,
    );

    return requiresCommitForGenericLength && hasLongerAcceptedLength
      ? "potentiallyValid"
      : "complete";
  }

  if (digitCount >= maxLength) {
    return "invalid";
  }

  return digitCount < minLength ? "incomplete" : "potentiallyValid";
}

function getExpiryStatus(
  digits: string,
  expiry: ReturnType<typeof parsePaymentCardExpiryDigits>,
  expired: boolean | null,
  touched: boolean,
  typingFourDigitYear: boolean,
): PaymentCardFieldStatus {
  if (digits.length === 0) {
    return "empty";
  }

  if (expiry !== null && expired === false) {
    return "complete";
  }

  // "12/20" is the first half of "12/2030" while the field is focused, not an
  // expired 12/2020 card; decide only once typing stops.
  if (typingFourDigitYear && expired === true) {
    return "incomplete";
  }

  if (digits.length === CANONICAL_PAYMENT_CARD_EXPIRY_DIGITS || touched) {
    return "invalid";
  }

  return "incomplete";
}

function getSecurityCodeStatus(
  digitCount: number,
  acceptedLengths: readonly number[],
  touched: boolean,
): PaymentCardFieldStatus {
  if (digitCount === 0) {
    return "empty";
  }

  if (acceptedLengths.includes(digitCount)) {
    return "complete";
  }

  if (touched || digitCount >= Math.max(...acceptedLengths)) {
    return "invalid";
  }

  return "incomplete";
}

function getInputError(
  numberStatus: PaymentCardFieldStatus,
  expiryStatus: PaymentCardFieldStatus,
  securityCodeStatus: PaymentCardFieldStatus,
): NumeratorError | null {
  if (numberStatus === "invalid") {
    return invalidNumber("input", 0);
  }

  if (expiryStatus === "invalid") {
    return new NumeratorError("INVALID_PAYMENT_CARD_EXPIRY", {
      reason: "input",
    });
  }

  if (securityCodeStatus === "invalid") {
    return new NumeratorError("INVALID_PAYMENT_CARD_SECURITY_CODE", {
      reason: "input",
    });
  }

  return null;
}

function formatDigits(digits: string, grouping: readonly number[]): string {
  return digits.length === 0
    ? ""
    : formatPaymentCardNumber(digits, { grouping });
}

function isTypingFourDigitYear(expiryText: string): boolean {
  return /^\d{2}\s*\/\s*20$/.test(expiryText.trim());
}

function formatExpiryDigits(digits: string): string {
  if (digits.length <= 2) {
    return digits;
  }

  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

function normalizePaymentCardExpiryInput(normalized: string): string {
  const trimmed = normalized.trim();
  const yearFirst = /^(\d{4})\s*[-/.]\s*(\d{1,2})$/.exec(trimmed);

  if (yearFirst !== null) {
    return `${padExpiryMonth(yearFirst[2] ?? "")}${(yearFirst[1] ?? "").slice(
      -2,
    )}`;
  }

  const monthFirst = /^(\d{1,2})\s*[-/.]\s*(\d{2}|\d{4})$/.exec(trimmed);

  if (monthFirst !== null) {
    return `${padExpiryMonth(monthFirst[1] ?? "")}${(monthFirst[2] ?? "").slice(
      -2,
    )}`;
  }

  const digits = Array.from(normalized, (character) =>
    /\d/.test(character) ? character : "",
  ).join("");

  if (digits.length === 6) {
    return `${digits.slice(0, 2)}${digits.slice(-2)}`;
  }

  return digits.slice(0, MAX_PAYMENT_CARD_EXPIRY_INPUT_DIGITS);
}

function shouldIgnoreBlurredNativeClear(
  state: PaymentCardInputFieldState,
  field: "number" | "securityCode",
  nativeText: string,
): boolean {
  if (
    nativeText.length !== 0 ||
    state.focusedField === field ||
    !state.touchedFields[field]
  ) {
    return false;
  }

  return field === "number"
    ? state.numberDigits.length > 0
    : state.securityCodeDigits.length > 0;
}

function padExpiryMonth(month: string): string {
  return month.length === 1 ? `0${month}` : month;
}

function getCaretForDigitIndex(text: string, digitIndex: number): number {
  if (digitIndex <= 0) {
    return 0;
  }

  let count = 0;

  for (let index = 0; index < text.length; index += 1) {
    if (/\d/.test(text[index] ?? "")) {
      count += 1;
      if (count === digitIndex) {
        return index + 1;
      }
    }
  }

  return text.length;
}

function getFieldText(
  state: PaymentCardInputFieldState,
  field: PaymentCardInputField,
): string {
  if (field === "number") {
    return state.numberText;
  }

  if (field === "expiry") {
    return state.expiryText;
  }

  return state.securityCodeDigits;
}

function clampSelection(
  selection: PaymentCardTextSelection,
  text: string,
): PaymentCardTextSelection {
  const start = Math.min(Math.max(0, selection.start), text.length);
  const end = Math.min(Math.max(start, selection.end), text.length);

  return Object.freeze({ start, end });
}

function collapsedSelection(position: number): PaymentCardTextSelection {
  return Object.freeze({ start: position, end: position });
}

function selectionsEqual(
  left: PaymentCardTextSelection,
  right: PaymentCardTextSelection,
): boolean {
  return left.start === right.start && left.end === right.end;
}

function getNativeTextCaret(
  previousText: string,
  nativeText: string,
): PaymentCardTextSelection {
  const prefixLength = getCommonPrefixLength(previousText, nativeText);
  const suffixLength = getCommonSuffixLength(
    previousText,
    nativeText,
    prefixLength,
  );
  const replacementLength = nativeText.length - prefixLength - suffixLength;

  return collapsedSelection(prefixLength + replacementLength);
}

function getCommonPrefixLength(left: string, right: string): number {
  const max = Math.min(left.length, right.length);
  let index = 0;

  while (index < max && left[index] === right[index]) {
    index += 1;
  }

  return index;
}

function getCommonSuffixLength(
  left: string,
  right: string,
  prefixLength: number,
): number {
  const max = Math.min(left.length, right.length) - prefixLength;
  let offset = 0;

  while (
    offset < max &&
    left[left.length - 1 - offset] === right[right.length - 1 - offset]
  ) {
    offset += 1;
  }

  return offset;
}

function freezeState(
  state: PaymentCardInputFieldState,
): PaymentCardInputFieldState {
  return Object.freeze({
    ...state,
    numberSelection: Object.freeze({ ...state.numberSelection }),
    expirySelection: Object.freeze({ ...state.expirySelection }),
    securityCodeSelection: Object.freeze({ ...state.securityCodeSelection }),
    touchedFields: Object.freeze({ ...state.touchedFields }),
  });
}

function invalidNumber(reason: string, digitCount: number): NumeratorError {
  return new NumeratorError("INVALID_PAYMENT_CARD_NUMBER", {
    reason,
    digitCount,
  });
}
