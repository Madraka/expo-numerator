import {
  formatGroupedDigits,
  getFormattingMeta,
  formatNationalSignificantNumber,
  formatPhone,
} from "./formatPhone";
import { normalizePhoneText, parsePhone } from "./parsePhone";
import { getGeneratedPhoneCountryMeta } from "./phoneRegistry";
import type {
  PhoneInputOptions,
  PhoneInputState,
  PhoneRegionCode,
  PhoneTextSelection,
  PhoneValue,
} from "./phoneTypes";
import { NumeratorError } from "../core/errors/NumeratorError";

const DEFAULT_SELECTION: PhoneTextSelection = Object.freeze({
  start: 0,
  end: 0,
});
const DEFAULT_MAX_PHONE_INPUT_LENGTH = 18;

export function createPhoneInputState(
  options: PhoneInputOptions = {},
): PhoneInputState {
  const externalValue = getInitialExternalValue(options);
  const country = getInputCountry(options);

  if (externalValue === undefined || externalValue === null) {
    return markCommitted(createState("", DEFAULT_SELECTION, options, country));
  }

  const value =
    typeof externalValue === "string" ? externalValue : externalValue.e164;
  const state = createState(
    value,
    getCollapsedSelection(value.length),
    options,
    country,
  );

  return markCommitted({
    ...state,
    text: state.value
      ? formatPhone(state.value, { format: "national" })
      : state.text,
    selection: getCollapsedSelection(
      state.value
        ? formatPhone(state.value, { format: "national" }).length
        : state.text.length,
    ),
  });
}

export function applyPhoneInputText(
  state: PhoneInputState,
  text: string,
  selection: PhoneTextSelection = getCollapsedSelection(text.length),
  options: PhoneInputOptions = {},
): PhoneInputState {
  const country = state.country ?? getInputCountry(options);
  const sanitized = sanitizePhoneInputText(text, options);
  const formatted = formatEditablePhoneText(sanitized, country, options);
  const caret = getFormattedPhoneEditingCaret(
    sanitized,
    getSanitizedPhoneCaret(text, selection.end, options),
    formatted,
    country,
    options,
  );
  const next = createState(
    formatted,
    getCollapsedSelection(caret),
    options,
    country,
    state,
    sanitized,
  );

  if (options.formatWhileEditing === false) {
    return {
      ...next,
      selection: clampSelection(selection, next.text),
    };
  }

  return {
    ...next,
    selection: getCollapsedSelection(caret),
  };
}

export function applyPhoneInputNativeTextChange(
  state: PhoneInputState,
  text: string,
  options: PhoneInputOptions = {},
): PhoneInputState {
  return applyPhoneInputText(
    state,
    text,
    getCollapsedSelection(text.length),
    options,
  );
}

export function setPhoneInputCountry(
  state: PhoneInputState,
  country: PhoneRegionCode,
  options: PhoneInputOptions = {},
): PhoneInputState {
  return createState(
    state.text,
    getCollapsedSelection(state.text.length),
    options,
    country,
    state,
  );
}

/**
 * Re-synchronizes a controlled phone input with its external `value`. When the
 * incoming value names the same number as the one being edited (or echoes the
 * current text), the editable text, focus, and caret are kept so a parent that
 * stores `onValueChange` output does not rebuild and corrupt in-progress text.
 */
export function syncControlledPhoneInputState(
  current: PhoneInputState,
  options: PhoneInputOptions,
): PhoneInputState {
  const external = emptyStringAsNull(options.value);

  if (typeof external === "string" && external === current.text) {
    return current;
  }

  const incomingE164 =
    external === null || external === undefined
      ? null
      : typeof external === "string"
        ? external
        : external.e164;

  if (incomingE164 === (current.value?.e164 ?? null)) {
    return current;
  }

  const next = createPhoneInputState(options);

  if (next.value !== null && next.value.e164 === current.value?.e164) {
    return current;
  }

  return {
    ...next,
    isFocused: current.isFocused,
  };
}

export function setPhoneInputSelection(
  state: PhoneInputState,
  selection: PhoneTextSelection,
): PhoneInputState {
  return {
    ...state,
    selection: clampSelection(selection, state.text),
  };
}

export function focusPhoneInputState(state: PhoneInputState): PhoneInputState {
  return {
    ...state,
    isFocused: true,
  };
}

export function blurPhoneInputState(
  state: PhoneInputState,
  options: PhoneInputOptions = {},
): PhoneInputState {
  if (state.value === null) {
    return {
      ...state,
      isFocused: false,
    };
  }

  const text = formatPhone(state.value, {
    format: "national",
    region: state.country ?? options.defaultRegion,
  });

  return createState(
    text,
    getCollapsedSelection(text.length),
    options,
    state.country,
    {
      ...state,
      isFocused: false,
    },
  );
}

export function commitPhoneInputState(state: PhoneInputState): PhoneInputState {
  return {
    ...state,
    committedValue: state.value,
    isDirty: false,
  };
}

export function resetPhoneInputState(
  state: PhoneInputState,
  options: PhoneInputOptions = {},
  value?: string | PhoneValue | null,
): PhoneInputState {
  const resetValue = arguments.length >= 3 ? value : state.committedValue;

  if (resetValue === null || resetValue === undefined) {
    return markCommitted(
      createState("", DEFAULT_SELECTION, options, state.country, {
        ...state,
        committedValue: null,
      }),
    );
  }

  return markCommitted(
    createState(
      typeof resetValue === "string" ? resetValue : resetValue.e164,
      DEFAULT_SELECTION,
      options,
      state.country,
      state,
    ),
  );
}

export function sanitizePhoneInputText(
  text: string,
  options: PhoneInputOptions = {},
): string {
  return normalizePhoneText(text).slice(
    0,
    options.maxInputLength ?? DEFAULT_MAX_PHONE_INPUT_LENGTH,
  );
}

function createState(
  text: string,
  selection: PhoneTextSelection,
  options: PhoneInputOptions,
  country: PhoneRegionCode | null,
  previous?: PhoneInputState,
  parseText = text,
): PhoneInputState {
  const committedValue = previous?.committedValue ?? null;
  const isFocused = previous?.isFocused ?? false;

  if (isPartialPhoneInput(parseText)) {
    return {
      text,
      value: null,
      committedValue,
      country,
      selection: clampSelection(selection, text),
      isValid: true,
      isDirty: committedValue !== null,
      isFocused,
      error: null,
    };
  }

  try {
    const value = parsePhone(parseText, {
      defaultRegion: country ?? options.defaultRegion,
      includeNonGeographic: options.includeNonGeographic,
      metadataProfile: options.metadataProfile,
      validationMode: options.validationMode ?? "possible",
    });

    return {
      text,
      value,
      committedValue,
      country: value.region ?? country,
      selection: clampSelection(selection, text),
      isValid: true,
      isDirty: !phoneValuesEqual(value, committedValue),
      isFocused,
      error: null,
    };
  } catch (error) {
    const partialValid = isPossiblePartialPhone(parseText, country);
    let normalizedError: NumeratorError | null;

    if (partialValid) {
      normalizedError = null;
    } else if (error instanceof NumeratorError) {
      normalizedError = error;
    } else {
      normalizedError = new NumeratorError("INVALID_PHONE_NUMBER");
    }

    return {
      text,
      value: null,
      committedValue,
      country,
      selection: clampSelection(selection, text),
      isValid: partialValid,
      isDirty: committedValue !== null || parseText.length > 0,
      isFocused,
      error: normalizedError,
    };
  }
}

function formatEditablePhoneText(
  sanitized: string,
  country: PhoneRegionCode | null,
  options: PhoneInputOptions,
): string {
  if (
    options.formatWhileEditing === false ||
    sanitized === "" ||
    sanitized === "+"
  ) {
    return sanitized;
  }

  if (sanitized.startsWith("+")) {
    return sanitized;
  }

  if (country === null) {
    return sanitized;
  }

  try {
    const meta = getGeneratedPhoneCountryMeta(country);
    const prefix = getTypedNationalPrefix(sanitized, meta);

    if (prefix === null) {
      return formatEditableNationalDigits(sanitized, meta);
    }

    // Keep the trunk prefix the user typed visible while the number is still
    // partial, so the text does not flicker between "30 12" and "030 123" and
    // the caret stays on the digit that was typed.
    const body = formatEditableNationalDigits(
      sanitized.slice(prefix.length),
      meta,
    );

    if (body === "" || body.startsWith(prefix)) {
      return body === "" ? prefix : body;
    }

    return `${prefix}${prefix === "8" ? " " : ""}${body}`;
  } catch {
    return sanitized;
  }
}

/**
 * Returns the national trunk prefix ("0", or "8" for RU/KZ) when the typed
 * digits start with it. Countries without a trunk prefix (for example Italy,
 * where the leading 0 belongs to the number) never lose a digit.
 */
function getTypedNationalPrefix(
  sanitized: string,
  meta: ReturnType<typeof getGeneratedPhoneCountryMeta>,
): string | null {
  const prefix =
    meta.nationalPrefixMode === "leading-zero"
      ? "0"
      : meta.nationalPrefixMode === "leading-eight"
        ? "8"
        : null;

  return prefix !== null && sanitized.startsWith(prefix) ? prefix : null;
}

function formatEditableNationalDigits(
  digits: string,
  regionMeta: ReturnType<typeof getGeneratedPhoneCountryMeta>,
): string {
  // Territories without their own formats (CA, GG, …) format like their main
  // country, the same way formatPhone does.
  const meta = getFormattingMeta(regionMeta);
  const completeFormat = meta.availableFormats?.find(
    (availableFormat) =>
      (!availableFormat.leadingDigits?.length ||
        availableFormat.leadingDigits.some((pattern) =>
          new RegExp(`^(?:${pattern})`).test(digits),
        )) &&
      new RegExp(`^(?:${availableFormat.pattern})$`).test(digits),
  );

  // A complete number uses the same format the formatter would pick, instead
  // of the first partial format whose group lengths happen to fit.
  if (completeFormat !== undefined && isCompleteNationalNumber(digits, meta)) {
    return formatNationalSignificantNumber(digits, meta);
  }

  const matchingFormat = meta.availableFormats?.find((availableFormat) => {
    if (
      availableFormat.leadingDigits?.length &&
      !availableFormat.leadingDigits.some((pattern) =>
        new RegExp(`^(?:${pattern})`).test(digits),
      )
    ) {
      return false;
    }

    const groups = getAvailableFormatGroups(availableFormat.pattern);

    return groups.length > 0 && digits.length <= sumGroups(groups);
  });

  if (matchingFormat !== undefined) {
    const groups = getAvailableFormatGroups(matchingFormat.pattern);

    if (digits.length === sumGroups(groups)) {
      return formatNationalSignificantNumber(digits, meta);
    }

    return formatGroupedDigits(digits, groups);
  }

  return formatGroupedDigits(digits, meta.nationalGroups);
}

function isCompleteNationalNumber(
  digits: string,
  meta: ReturnType<typeof getGeneratedPhoneCountryMeta>,
): boolean {
  return (
    meta.possibleLengths.includes(digits.length) &&
    new RegExp(`^(?:${meta.validPattern})$`).test(digits)
  );
}

function getAvailableFormatGroups(pattern: string): readonly number[] {
  return [...pattern.matchAll(/\\d\{(\d+)(?:,(\d+))?\}|\\d/g)].map((match) =>
    Number(match[1] ?? 1),
  );
}

function sumGroups(groups: readonly number[]): number {
  return groups.reduce((sum, group) => sum + group, 0);
}

function getFormattedPhoneEditingCaret(
  sanitized: string,
  sanitizedCaret: number,
  formatted: string,
  country: PhoneRegionCode | null,
  options: PhoneInputOptions,
): number {
  if (options.formatWhileEditing === false || sanitized === formatted) {
    return Math.min(sanitizedCaret, formatted.length);
  }

  const target = getVisiblePhoneDigitCaret(
    sanitized,
    sanitizedCaret,
    country,
    formatted,
  );

  if (target <= 0) {
    return sanitized.startsWith("+") && formatted.startsWith("+") ? 1 : 0;
  }

  let seen = 0;

  for (let index = 0; index < formatted.length; index += 1) {
    if (/\d/.test(formatted[index]!)) {
      seen += 1;
    }

    if (seen === target) {
      return index + 1;
    }
  }

  return formatted.length;
}

function getVisiblePhoneDigitCaret(
  sanitized: string,
  sanitizedCaret: number,
  country: PhoneRegionCode | null,
  formatted: string,
): number {
  const beforeCaret = sanitized.slice(0, sanitizedCaret);
  let digitCount = countPhoneDigits(beforeCaret);
  const prefix = getCountryTrunkPrefix(country);

  if (
    prefix !== null &&
    !sanitized.startsWith("+") &&
    sanitized.startsWith(prefix) &&
    !formatted.startsWith(prefix) &&
    sanitizedCaret > 0
  ) {
    digitCount -= 1;
  }

  if (
    prefix !== null &&
    !sanitized.startsWith("+") &&
    !sanitized.startsWith(prefix) &&
    formatted.startsWith(prefix) &&
    sanitizedCaret > 0
  ) {
    digitCount += 1;
  }

  return Math.max(0, digitCount);
}

function getCountryTrunkPrefix(country: PhoneRegionCode | null): string | null {
  if (country === null) {
    return null;
  }

  try {
    return getTypedNationalPrefix(
      getGeneratedPhoneCountryMeta(country).nationalPrefixMode ===
        "leading-eight"
        ? "8"
        : "0",
      getGeneratedPhoneCountryMeta(country),
    );
  } catch {
    return null;
  }
}

function getSanitizedPhoneCaret(
  rawText: string,
  rawCaret: number,
  options: PhoneInputOptions,
): number {
  return sanitizePhoneInputText(rawText.slice(0, rawCaret), options).length;
}

function countPhoneDigits(text: string): number {
  return Array.from(text).filter((character) => /\d/.test(character)).length;
}

function isPartialPhoneInput(text: string): boolean {
  return text === "" || text === "+";
}

function isPossiblePartialPhone(
  text: string,
  country: PhoneRegionCode | null,
): boolean {
  const digits = text.startsWith("+") ? text.slice(1) : text.replace(/\D/g, "");

  if (digits.length === 0 || digits.length <= 3) {
    return true;
  }

  if (country === null) {
    return digits.length <= DEFAULT_MAX_PHONE_INPUT_LENGTH;
  }

  try {
    const meta = getGeneratedPhoneCountryMeta(country);
    const maxLength = Math.max(...meta.possibleLengths);
    return digits.length <= maxLength + meta.countryCallingCode.length;
  } catch {
    return false;
  }
}

function markCommitted(state: PhoneInputState): PhoneInputState {
  return {
    ...state,
    committedValue: state.value,
    isDirty: false,
  };
}

function getInitialExternalValue(
  options: PhoneInputOptions,
): string | PhoneValue | null | undefined {
  // `value: undefined` means uncontrolled, matching React's own inputs.
  if (options.value !== undefined) {
    return emptyStringAsNull(options.value);
  }

  if (options.defaultValue !== undefined) {
    return emptyStringAsNull(options.defaultValue);
  }

  return emptyStringAsNull(options.initialValue);
}

function emptyStringAsNull(
  value: string | PhoneValue | null | undefined,
): string | PhoneValue | null | undefined {
  return typeof value === "string" && value.trim() === "" ? null : value;
}

function getInputCountry(options: PhoneInputOptions): PhoneRegionCode | null {
  return (
    options.country ?? options.defaultCountry ?? options.defaultRegion ?? null
  );
}

function phoneValuesEqual(
  left: PhoneValue | null,
  right: PhoneValue | null,
): boolean {
  return left?.e164 === right?.e164;
}

function clampSelection(
  selection: PhoneTextSelection,
  text: string,
): PhoneTextSelection {
  const start = Math.max(0, Math.min(selection.start, text.length));
  const end = Math.max(0, Math.min(selection.end, text.length));

  return {
    start: Math.min(start, end),
    end: Math.max(start, end),
  };
}

function getCollapsedSelection(offset: number): PhoneTextSelection {
  return {
    start: offset,
    end: offset,
  };
}
