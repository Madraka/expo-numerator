import type {
  NumberInputEdit,
  NumberInputExternalValue,
  NumberInputOptions,
  NumberInputState,
  TextSelection,
} from "./numberInputTypes";
import { compareDecimal } from "../core/decimal/compareDecimal";
import { DEFAULT_MAX_DECIMAL_INPUT_LENGTH } from "../core/decimal/decimalConstants";
import { NumeratorError } from "../core/errors/NumeratorError";
import { percent } from "../core/value/percent";
import type { DecimalInput, NumericValue } from "../core/value/types";
import { unit } from "../core/value/unit";
import { applyGrouping } from "../format/applyGrouping";
import { multiplyDecimalByPowerOfTen } from "../format/decimalMath";
import { formatNumber } from "../format/formatNumber";
import { normalizeDigits } from "../locale/normalizeDigits";
import { getLocaleSymbols } from "../locale/resolveLocale";
import { getCurrencyMeta } from "../money/currencyRegistry";
import { money } from "../money/money";
import { parseNumber } from "../parse/parseNumber";
import { normalizeUnitCode } from "../unit/unitRegistry";

const DEFAULT_SELECTION: TextSelection = Object.freeze({ start: 0, end: 0 });
const INPUT_SPACE_PATTERN = /[\s\u00a0\u202f]/g;
// The Arabic decimal separator is always a decimal, never grouping.
const ARABIC_DECIMAL_PLACEHOLDER = "\u066b";

export function createNumberInputState(
  options: NumberInputOptions = {},
): NumberInputState {
  const externalValue = getInitialExternalValue(options);

  if (externalValue === undefined || externalValue === null) {
    return markCommitted(createState("", DEFAULT_SELECTION, options));
  }

  const state = createStateFromExternalValue(externalValue, options);

  return markCommitted(state);
}

export function applyNumberInputText(
  state: NumberInputState,
  text: string,
  selection: TextSelection = getCollapsedSelection(text.length),
  options: NumberInputOptions = {},
): NumberInputState {
  if (isDigitEntryStrategy(options)) {
    return applyDigitEntryStrategy(state, text, options);
  }

  const sanitized = sanitizeNumberInputText(text, options);

  // An edit that would exceed maxInputLength keeps the previous text rather
  // than silently dropping trailing digits (typing "9" at the start of a full
  // "12345" must not produce "91234"). Pasting into an empty field still
  // truncates to the limit.
  if (state.text.length > 0 && exceedsMaxInputLength(text, options)) {
    return state;
  }

  const formatted = formatTextWhileEditing(sanitized, options);
  const sanitizedCaret = getSanitizedCaret(text, selection.end, options);
  const caret = getFormattedEditingCaret(
    sanitized,
    sanitizedCaret,
    formatted,
    options,
  );

  return createState(
    formatted,
    clampSelection(
      {
        start: Math.min(caret, formatted.length),
        end: Math.min(caret, formatted.length),
      },
      formatted,
    ),
    options,
    state,
    sanitized,
  );
}

export function applyNumberInputEdit(
  state: NumberInputState,
  edit: NumberInputEdit,
  options: NumberInputOptions = {},
): NumberInputState {
  const selection = clampSelection(
    edit.selection ?? state.selection,
    state.text,
  );
  const nextText = `${state.text.slice(0, selection.start)}${edit.replacementText}${state.text.slice(selection.end)}`;
  const rawCaret = selection.start + edit.replacementText.length;

  return applyNumberInputText(
    state,
    nextText,
    getCollapsedSelection(rawCaret),
    options,
  );
}

export function applyNumberInputNativeTextChange(
  state: NumberInputState,
  nativeText: string,
  options: NumberInputOptions = {},
): NumberInputState {
  if (nativeText === state.text) {
    return state;
  }

  return applyNumberInputEdit(
    state,
    repairStaleEndInsertion(
      state,
      inferNativeTextEdit(state.text, nativeText),
      nativeText,
      options,
    ),
    options,
  );
}

export function setNumberInputSelection(
  state: NumberInputState,
  selection: TextSelection,
): NumberInputState {
  return {
    ...state,
    selection: clampSelection(selection, state.text),
  };
}

export function focusNumberInputState(
  state: NumberInputState,
  options: NumberInputOptions = {},
): NumberInputState {
  const editableText = getFocusEditableText(state.text, options);

  if (editableText === state.text) {
    return {
      ...state,
      isFocused: true,
    };
  }

  // Blur formatting adds grouping separators. Remove them when editing
  // resumes so later edits cannot reinterpret a grouping separator as the
  // decimal separator (for example "1,234" + "5" becoming 1.2345).
  return createState(
    editableText,
    getCollapsedSelection(editableText.length),
    options,
    { ...state, isFocused: true },
  );
}

/**
 * Re-synchronizes a controlled input with its external `value`. When the
 * incoming value is numerically equal to the value being edited and no other
 * option changed, the current editable state is kept as-is so in-progress text
 * ("10.", "-"), focus, and the caret survive the parent echoing the value back.
 */
export function syncControlledNumberInputState(
  current: NumberInputState,
  options: NumberInputOptions,
  optionsChanged: boolean,
): NumberInputState {
  // A parent that stores the raw text (`value={text} onChangeText={setText}`)
  // echoes partial input such as "-" or "1." verbatim; keep editing state.
  if (
    !optionsChanged &&
    typeof options.value === "string" &&
    options.value === current.text
  ) {
    return current;
  }

  const next = createNumberInputState(options);

  if (
    !optionsChanged &&
    current.isValid &&
    next.isValid &&
    numericValuesEqual(next.value, current.value)
  ) {
    return current;
  }

  return {
    ...next,
    isFocused: current.isFocused,
  };
}

function getFocusEditableText(
  text: string,
  options: NumberInputOptions,
): string {
  if (options.formatWhileEditing === true || isDigitEntryStrategy(options)) {
    return text;
  }

  const symbols = getLocaleSymbols({ locale: options.locale });
  const groupingSeparator = symbols.grouping.separator;

  if (groupingSeparator === symbols.decimal || groupingSeparator === "") {
    return text;
  }

  return text
    .split(groupingSeparator)
    .join("")
    .replace(INPUT_SPACE_PATTERN, "");
}

export function toggleNumberInputSign(
  state: NumberInputState,
  options: NumberInputOptions = {},
): NumberInputState {
  if (options.allowNegative === false) {
    return state;
  }

  const symbols = getLocaleSymbols({ locale: options.locale });
  const hasMinus = state.text.startsWith(symbols.minusSign);
  const text = hasMinus
    ? state.text.slice(symbols.minusSign.length)
    : `${symbols.minusSign}${state.text}`;
  const delta = hasMinus ? -symbols.minusSign.length : symbols.minusSign.length;

  return createState(
    text,
    clampSelection(
      {
        start: Math.max(0, state.selection.start + delta),
        end: Math.max(0, state.selection.end + delta),
      },
      text,
    ),
    options,
    state,
  );
}

export function formatNumberInputOnBlur(
  state: NumberInputState,
  options: NumberInputOptions = {},
): NumberInputState {
  if (options.formatOnBlur === false || state.value === null) {
    return {
      ...state,
      isFocused: false,
    };
  }

  const text = formatEditableTextFromValue(state.value, options, false);
  return createState(text, getCollapsedSelection(text.length), options, {
    ...state,
    isFocused: false,
  });
}

export function commitNumberInputState(
  state: NumberInputState,
): NumberInputState {
  return {
    ...state,
    committedValue: state.value,
    isDirty: false,
  };
}

export function resetNumberInputState(
  state: NumberInputState,
  options: NumberInputOptions = {},
  value?: NumberInputExternalValue | null,
): NumberInputState {
  const resetValue = arguments.length >= 3 ? value : state.committedValue;

  if (resetValue === null || resetValue === undefined) {
    return markCommitted(
      createState("", DEFAULT_SELECTION, options, {
        ...state,
        committedValue: null,
      }),
    );
  }

  return markCommitted(
    createStateFromExternalValue(resetValue, options, state),
  );
}

function createStateFromExternalValue(
  value: NumberInputExternalValue,
  options: NumberInputOptions,
  previous?: NumberInputState,
): NumberInputState {
  const text = formatEditableTextFromExternalValue(value, options);
  const error = getExternalValueCompatibilityError(value, options);

  if (error !== null) {
    return createInvalidState(
      text,
      getCollapsedSelection(text.length),
      options,
      error,
      previous,
    );
  }

  return createState(
    text,
    getCollapsedSelection(text.length),
    options,
    previous,
  );
}

function isDigitEntryStrategy(options: NumberInputOptions): boolean {
  return (
    options.entryStrategy === "minorUnits" ||
    options.entryStrategy === "integerMajor"
  );
}

function applyDigitEntryStrategy(
  state: NumberInputState,
  text: string,
  options: NumberInputOptions,
): NumberInputState {
  const parseText = getDigitEntryParseText(text, options);
  const displayText =
    parseText.length === 0 ? "" : getDigitEntryDisplayText(parseText, options);

  return createState(
    displayText,
    getCollapsedSelection(displayText.length),
    options,
    state,
    parseText,
  );
}

function getDigitEntryParseText(
  text: string,
  options: NumberInputOptions,
): string {
  const symbols = getLocaleSymbols({ locale: options.locale });
  const normalized = normalizeInputCharacters(text);
  const maxInputLength =
    options.maxInputLength ?? DEFAULT_MAX_DECIMAL_INPUT_LENGTH;
  const digits = Array.from(normalized)
    .filter((character) => /\d/.test(character))
    .join("")
    .slice(0, maxInputLength);
  const hasMinus =
    options.allowNegative !== false &&
    (normalized.includes(symbols.minusSign) || normalized.includes("-"));

  if (digits.length === 0) {
    return hasMinus ? symbols.minusSign : "";
  }

  const value =
    options.entryStrategy === "minorUnits"
      ? createMinorUnitDecimal(digits, getInputFractionScale(options))
      : digits;

  return hasMinus ? `${symbols.minusSign}${value}` : value;
}

function getDigitEntryDisplayText(
  parseText: string,
  options: NumberInputOptions,
): string {
  const isPartialNegative =
    parseText === getLocaleSymbols({ locale: options.locale }).minusSign;

  if (isPartialNegative) {
    return parseText;
  }

  return stripSignBidiMark(
    formatNumber(parseText, {
      ...getModeFormatOptions(options),
      ...getDigitEntryFormatDigits(options),
      useGrouping: options.useGrouping,
    }),
    options,
  );
}

/**
 * Editable text never carries the RTL sign mark that display formatting adds
 * ("\u061c-5" in ar-EG): caret math and sign toggling work on the bare sign.
 */
function stripSignBidiMark(text: string, options: NumberInputOptions): string {
  const mark = getLocaleSymbols({ locale: options.locale }).signBidiMark;

  return mark !== undefined && text.startsWith(mark)
    ? text.slice(mark.length)
    : text;
}

function getDigitEntryFormatDigits(
  options: NumberInputOptions,
): Pick<NumberInputOptions, "maximumFractionDigits" | "minimumFractionDigits"> {
  if (options.entryStrategy === "integerMajor") {
    return {
      maximumFractionDigits: 0,
      minimumFractionDigits: 0,
    };
  }

  if (options.entryStrategy === "minorUnits") {
    const scale = getInputFractionScale(options);

    return {
      maximumFractionDigits: scale,
      minimumFractionDigits: scale,
    };
  }

  return {
    maximumFractionDigits: options.maximumFractionDigits,
    minimumFractionDigits: options.minimumFractionDigits,
  };
}

function createMinorUnitDecimal(digits: string, scale: number): string {
  if (scale <= 0) {
    return digits;
  }

  const padded = digits.padStart(scale + 1, "0");
  const integer = padded.slice(0, -scale).replace(/^0+(?=\d)/, "");
  const fraction = padded.slice(-scale);

  return `${integer}.${fraction}`;
}

function getInputFractionScale(options: NumberInputOptions): number {
  if (
    options.entryStrategy === "minorUnits" &&
    options.currency !== undefined
  ) {
    try {
      return getCurrencyMeta(options.currency).minorUnit;
    } catch {
      return 2;
    }
  }

  if (options.maximumFractionDigits !== undefined) {
    return Math.max(0, Math.trunc(options.maximumFractionDigits));
  }

  if (options.currency !== undefined) {
    try {
      return getCurrencyMeta(options.currency).minorUnit;
    } catch {
      return 2;
    }
  }

  return 2;
}

export function sanitizeNumberInputText(
  text: string,
  options: NumberInputOptions = {},
): string {
  const symbols = getLocaleSymbols({ locale: options.locale });
  const normalized = normalizeInputCharacters(text);
  const maxInputLength =
    options.maxInputLength ?? DEFAULT_MAX_DECIMAL_INPUT_LENGTH;
  const minusSigns = new Set([symbols.minusSign, "-", "\u2212"]);
  let hasMinus = false;
  let hasDiscardedFraction = false;
  let output = "";

  const characters = Array.from(normalized);

  for (let index = 0; index < characters.length; index += 1) {
    const character = characters[index]!;

    if (/\d/.test(character)) {
      if (!hasDiscardedFraction) {
        output += character;
      }
    } else if (options.allowNegative !== false && minusSigns.has(character)) {
      hasMinus = true;
    } else if (options.allowDecimal !== false) {
      const decimalSeparator = getEditableDecimalSeparator(
        characters,
        index,
        options,
      );

      if (decimalSeparator !== null) {
        output += decimalSeparator;
      }
    } else if (
      getEditableDecimalSeparator(characters, index, {
        ...options,
        allowDecimal: true,
      }) !== null
    ) {
      // Integer inputs (IntegerInput, zero-decimal currencies) must not glue
      // fraction digits onto the integer: "12.99" is 12, never 1299.
      hasDiscardedFraction = true;
    }

    if (output.length >= maxInputLength) {
      break;
    }
  }

  const constrained = constrainDecimalSeparators(output, options);
  return hasMinus ? `${symbols.minusSign}${constrained}` : constrained;
}

/**
 * NFKC maps full-width IME input ("１２３．４５", "，") to ASCII and native
 * digits become ASCII; the Arabic thousands separator U+066C is dropped and
 * the Arabic decimal separator U+066B is kept as an unambiguous decimal.
 */
function normalizeInputCharacters(text: string): string {
  return normalizeDigits(text.normalize("NFKC"))
    .replace(/\u066c/g, "")
    .replace(INPUT_SPACE_PATTERN, "");
}

function exceedsMaxInputLength(
  text: string,
  options: NumberInputOptions,
): boolean {
  const maxInputLength =
    options.maxInputLength ?? DEFAULT_MAX_DECIMAL_INPUT_LENGTH;
  const uncapped = sanitizeNumberInputText(text, {
    ...options,
    maxInputLength: Number.MAX_SAFE_INTEGER,
  });

  return uncapped.replace(/^-/, "").length > maxInputLength;
}

function getEditableDecimalSeparator(
  characters: readonly string[],
  index: number,
  options: NumberInputOptions,
): string | null {
  const symbols = getLocaleSymbols({ locale: options.locale });
  const character = characters[index]!;
  const decimalSeparators = new Set([
    symbols.decimal,
    ".",
    ",",
    ARABIC_DECIMAL_PLACEHOLDER,
  ]);

  if (!decimalSeparators.has(character)) {
    return null;
  }

  const groupingSeparator = symbols.grouping.separator;

  if (
    options.useGrouping !== false &&
    character === groupingSeparator &&
    character !== symbols.decimal &&
    !isLikelyDecimalSeparator(characters, index, options)
  ) {
    return null;
  }

  return symbols.decimal;
}

function isLikelyDecimalSeparator(
  characters: readonly string[],
  index: number,
  options: NumberInputOptions,
): boolean {
  const symbols = getLocaleSymbols({ locale: options.locale });
  const character = characters[index];
  const suffixDigits = countAdjacentDigits(characters, index + 1, 1);

  if (character === symbols.decimal) {
    return true;
  }

  if (characters.some((candidate) => candidate === symbols.decimal)) {
    return false;
  }

  if (
    characters.filter((candidate) => candidate === character).length > 1 ||
    suffixDigits > symbols.grouping.primary
  ) {
    return false;
  }

  if (suffixDigits === 0) {
    return true;
  }

  if (suffixDigits < symbols.grouping.primary) {
    return true;
  }

  return false;
}

function countAdjacentDigits(
  characters: readonly string[],
  start: number,
  direction: 1 | -1,
): number {
  let count = 0;

  for (
    let index = start;
    index >= 0 && index < characters.length;
    index += direction
  ) {
    if (!/\d/.test(characters[index]!)) {
      break;
    }

    count += 1;
  }

  return count;
}

function createState(
  text: string,
  selection: TextSelection,
  options: NumberInputOptions,
  previous?: NumberInputState,
  parseText = text,
): NumberInputState {
  const committedValue = previous?.committedValue ?? null;
  const isFocused = previous?.isFocused ?? false;

  if (isPartialNumberInput(parseText, options)) {
    return {
      text,
      value: null,
      committedValue,
      selection: clampSelection(selection, text),
      isValid: true,
      isDirty: !numericValuesEqual(null, committedValue),
      isFocused,
      error: null,
    };
  }

  try {
    const parsed = parseNumber(parseText, {
      locale: options.locale,
      mode: options.parseMode ?? "loose",
    });
    const value = createModeValue(parsed, options);

    return {
      text,
      value,
      committedValue,
      selection: clampSelection(selection, text),
      isValid: true,
      isDirty: !numericValuesEqual(value, committedValue),
      isFocused,
      error: null,
    };
  } catch (error) {
    return {
      text,
      value: null,
      committedValue,
      selection: clampSelection(selection, text),
      isValid: false,
      isDirty: !numericValuesEqual(null, committedValue),
      isFocused,
      error:
        error instanceof NumeratorError
          ? error
          : new NumeratorError("PARSE_FAILED"),
    };
  }
}

function createInvalidState(
  text: string,
  selection: TextSelection,
  options: NumberInputOptions,
  error: NumeratorError,
  previous?: NumberInputState,
): NumberInputState {
  const committedValue = previous?.committedValue ?? null;
  const isFocused = previous?.isFocused ?? false;

  return {
    text,
    value: null,
    committedValue,
    selection: clampSelection(selection, text),
    isValid: false,
    isDirty: !numericValuesEqual(null, committedValue),
    isFocused,
    error,
  };
}

function markCommitted(state: NumberInputState): NumberInputState {
  return {
    ...state,
    committedValue: state.value,
    isDirty: false,
  };
}

function getInitialExternalValue(
  options: NumberInputOptions,
): NumberInputExternalValue | null | undefined {
  if (options.value !== undefined) {
    return toEmptyAwareExternalValue(options.value);
  }

  if (options.defaultValue !== undefined) {
    return toEmptyAwareExternalValue(options.defaultValue);
  }

  return toEmptyAwareExternalValue(options.initialValue);
}

/** A string-controlled input commonly starts as `value=""`: treat it as empty. */
function toEmptyAwareExternalValue(
  value: NumberInputExternalValue | null | undefined,
): NumberInputExternalValue | null | undefined {
  return typeof value === "string" && value.trim() === "" ? null : value;
}

function formatEditableTextFromExternalValue(
  value: NumberInputExternalValue,
  options: NumberInputOptions,
): string {
  return formatEditableTextFromDecimal(
    getEditableDecimalInput(value, options),
    options,
    true,
  );
}

function formatEditableTextFromValue(
  value: NumericValue,
  options: NumberInputOptions,
  keepUngrouped: boolean,
): string {
  return formatEditableTextFromDecimal(
    getValueDecimalInput(value),
    options,
    keepUngrouped,
  );
}

function formatEditableTextFromDecimal(
  value: DecimalInput,
  options: NumberInputOptions,
  keepUngrouped: boolean,
): string {
  return stripSignBidiMark(
    formatNumber(value, {
      ...getModeFormatOptions(options),
      // Editable text stays in ASCII digits so caret and sanitize logic hold.
      numberingSystem: "latn",
      useGrouping: keepUngrouped
        ? (options.useGrouping ?? false)
        : options.useGrouping,
    }),
    options,
  );
}

function formatTextWhileEditing(
  text: string,
  options: NumberInputOptions,
): string {
  if (
    options.formatWhileEditing !== true ||
    options.useGrouping === false ||
    isPartialNumberInput(text, options)
  ) {
    return text;
  }

  const symbols = getLocaleSymbols({ locale: options.locale });
  const isNegative = text.startsWith(symbols.minusSign);
  const sign = isNegative ? symbols.minusSign : "";
  const unsigned = isNegative ? text.slice(symbols.minusSign.length) : text;
  const decimalIndex = unsigned.indexOf(symbols.decimal);
  const integer =
    decimalIndex >= 0 ? unsigned.slice(0, decimalIndex) : unsigned;
  const fraction = decimalIndex >= 0 ? unsigned.slice(decimalIndex) : "";

  if (integer.length === 0) {
    return text;
  }

  // Grouping redundant leading zeros would show "0,001,234"; keep one zero.
  const significantInteger = integer.replace(/^0+(?=\d)/, "");

  return `${sign}${applyGrouping(significantInteger, symbols.grouping)}${fraction}`;
}

function getFormattedEditingCaret(
  sanitized: string,
  sanitizedCaret: number,
  formatted: string,
  options: NumberInputOptions,
): number {
  if (sanitized === formatted) {
    return sanitizedCaret;
  }

  const target = countEditableCharacters(
    sanitized.slice(0, sanitizedCaret),
    options,
  );

  if (target === 0) {
    return 0;
  }

  let seen = 0;

  for (let index = 0; index < formatted.length; index += 1) {
    if (isEditableCharacter(formatted[index]!, options)) {
      seen += 1;
    }

    if (seen === target) {
      return index + 1;
    }
  }

  return formatted.length;
}

function getEditableDecimalInput(
  value: NumberInputExternalValue,
  options: NumberInputOptions,
): DecimalInput {
  if (typeof value === "object" && value !== null && "kind" in value) {
    return getValueDecimalInput(value);
  }

  if (options.mode === "percent") {
    return multiplyDecimalByPowerOfTen(value, 2);
  }

  return value;
}

function getValueDecimalInput(value: NumericValue): DecimalInput {
  if (value.kind === "money") {
    return value.amount;
  }

  if (value.kind === "percent") {
    return multiplyDecimalByPowerOfTen(value.value, 2);
  }

  if (value.kind === "unit") {
    return value.value;
  }

  return value;
}

function getExternalValueCompatibilityError(
  value: NumberInputExternalValue,
  options: NumberInputOptions,
): NumeratorError | null {
  if (typeof value !== "object" || value === null || !("kind" in value)) {
    return null;
  }

  if (options.mode !== undefined && value.kind !== options.mode) {
    return new NumeratorError("VALUE_OUT_OF_RANGE", {
      expectedMode: options.mode,
      reason: "External value kind does not match the input mode.",
      receivedKind: value.kind,
    });
  }

  if (value.kind === "money" && options.currency !== undefined) {
    try {
      const expectedCurrency = getCurrencyMeta(options.currency).code;
      const receivedCurrency = getCurrencyMeta(value.currency).code;

      if (expectedCurrency !== receivedCurrency) {
        return new NumeratorError("INVALID_CURRENCY", {
          currency: expectedCurrency,
          detectedCurrency: receivedCurrency,
        });
      }
    } catch (error) {
      return error instanceof NumeratorError
        ? error
        : new NumeratorError("INVALID_CURRENCY", {
            currency: options.currency,
          });
    }
  }

  if (value.kind === "unit" && options.unit !== undefined) {
    const expectedUnit = normalizeUnitCode(options.unit);
    const receivedUnit = normalizeUnitCode(value.unit);

    if (expectedUnit === null || receivedUnit === null) {
      return new NumeratorError("INVALID_UNIT", {
        expected: options.unit,
        received: value.unit,
      });
    }

    if (expectedUnit !== receivedUnit) {
      return new NumeratorError("INVALID_UNIT", {
        expected: expectedUnit,
        received: receivedUnit,
      });
    }
  }

  return null;
}

function createModeValue(
  value: ReturnType<typeof parseNumber>,
  options: NumberInputOptions,
): NumericValue {
  if (options.mode === "money") {
    return money(value, options.currency ?? "");
  }

  if (options.mode === "percent") {
    return percent(multiplyDecimalByPowerOfTen(value.value, -2));
  }

  if (options.mode === "unit") {
    return unit(value, options.unit ?? "");
  }

  return value;
}

function getModeFormatOptions(options: NumberInputOptions): NumberInputOptions {
  if (options.mode !== "money" || options.currency === undefined) {
    return options;
  }

  try {
    const meta = getCurrencyMeta(options.currency);

    return {
      ...options,
      minimumFractionDigits: options.minimumFractionDigits ?? meta.minorUnit,
      maximumFractionDigits: options.maximumFractionDigits ?? meta.minorUnit,
    };
  } catch {
    return options;
  }
}

/** The public callback state, without hook-only fields. */
export function toPublicNumberInputState(
  input: NumberInputState,
): NumberInputState {
  return {
    text: input.text,
    value: input.value,
    committedValue: input.committedValue,
    selection: input.selection,
    isValid: input.isValid,
    isDirty: input.isDirty,
    isFocused: input.isFocused,
    error: input.error,
  };
}

/** Numeric equality used by the input components to skip no-op callbacks. */
export function numberInputValuesEqual(
  left: NumericValue | null,
  right: NumericValue | null,
): boolean {
  return numericValuesEqual(left, right);
}

function numericValuesEqual(
  left: NumericValue | null,
  right: NumericValue | null,
): boolean {
  if (left === right) {
    return true;
  }

  if (left === null || right === null || left.kind !== right.kind) {
    return false;
  }

  // Compare numerically: "10.0" and "10.00" are the same amount, and a
  // controlled parent echoing either form must not reset the editable text.
  switch (left.kind) {
    case "decimal":
      return (
        right.kind === "decimal" &&
        compareDecimal(left.value, right.value) === 0
      );
    case "percent":
      return (
        right.kind === "percent" &&
        compareDecimal(left.value, right.value) === 0
      );
    case "money":
      return (
        right.kind === "money" &&
        left.currency === right.currency &&
        compareDecimal(left.amount, right.amount) === 0
      );
    case "unit":
      return (
        right.kind === "unit" &&
        left.unit === right.unit &&
        compareDecimal(left.value, right.value) === 0
      );
  }
}

function constrainDecimalSeparators(
  text: string,
  options: NumberInputOptions,
): string {
  if (options.allowDecimal === false) {
    return text.replace(/[.,]/g, "");
  }

  const symbols = getLocaleSymbols({ locale: options.locale });
  const decimalSeparator = getLastDecimalSeparator(text, symbols.decimal);

  if (decimalSeparator === null) {
    return text;
  }

  const index = text.lastIndexOf(decimalSeparator);
  const integer = text.slice(0, index).replace(/[.,]/g, "");
  const rawFraction = text
    .slice(index + decimalSeparator.length)
    .replace(/[.,]/g, "");
  const fraction =
    options.maximumFractionDigits === undefined
      ? rawFraction
      : rawFraction.slice(0, options.maximumFractionDigits);

  return `${integer}${symbols.decimal}${fraction}`;
}

function getLastDecimalSeparator(
  text: string,
  localeDecimal: string,
): string | null {
  const separators = [localeDecimal, ".", ","];
  const candidates = [...new Set(separators)].map((separator) => ({
    separator,
    index: text.lastIndexOf(separator),
  }));
  const winner = candidates.sort((a, b) => b.index - a.index)[0];

  return winner && winner.index >= 0 ? winner.separator : null;
}

function inferNativeTextEdit(
  previousText: string,
  nativeText: string,
): NumberInputEdit {
  const prefixLength = getCommonPrefixLength(previousText, nativeText);
  const suffixLength = getCommonSuffixLength(
    previousText,
    nativeText,
    prefixLength,
  );

  return {
    replacementText: nativeText.slice(
      prefixLength,
      nativeText.length - suffixLength,
    ),
    selection: {
      start: prefixLength,
      end: previousText.length - suffixLength,
    },
  };
}

function repairStaleEndInsertion(
  state: NumberInputState,
  edit: NumberInputEdit,
  nativeText: string,
  options: NumberInputOptions,
): NumberInputEdit {
  if (
    options.formatWhileEditing !== true ||
    options.useGrouping === false ||
    state.selection.start !== state.selection.end ||
    state.selection.end !== state.text.length ||
    edit.selection === undefined ||
    edit.selection.start !== edit.selection.end ||
    edit.selection.end >= state.text.length ||
    edit.replacementText.length === 0 ||
    nativeText.length <= state.text.length
  ) {
    return edit;
  }

  const inserted = sanitizeNumberInputText(edit.replacementText, {
    ...options,
    allowNegative: false,
  });

  if (inserted.length === 0) {
    return edit;
  }

  return {
    ...edit,
    selection: state.selection,
  };
}

function getCommonPrefixLength(a: string, b: string): number {
  const max = Math.min(a.length, b.length);
  let index = 0;

  while (index < max && a[index] === b[index]) {
    index += 1;
  }

  return index;
}

function getCommonSuffixLength(
  a: string,
  b: string,
  prefixLength: number,
): number {
  const max = Math.min(a.length, b.length) - prefixLength;
  let offset = 0;

  while (
    offset < max &&
    a[a.length - 1 - offset] === b[b.length - 1 - offset]
  ) {
    offset += 1;
  }

  return offset;
}

function getSanitizedCaret(
  rawText: string,
  rawCaret: number,
  options: NumberInputOptions,
): number {
  return sanitizeNumberInputText(rawText.slice(0, rawCaret), options).length;
}

function countEditableCharacters(
  text: string,
  options: NumberInputOptions,
): number {
  return Array.from(text).filter((character) =>
    isEditableCharacter(character, options),
  ).length;
}

function isEditableCharacter(
  character: string,
  options: NumberInputOptions,
): boolean {
  const symbols = getLocaleSymbols({ locale: options.locale });

  return (
    /\d/.test(character) ||
    character === symbols.decimal ||
    character === symbols.minusSign
  );
}

function isPartialNumberInput(
  text: string,
  options: NumberInputOptions,
): boolean {
  const symbols = getLocaleSymbols({ locale: options.locale });
  return (
    text.length === 0 ||
    text === symbols.minusSign ||
    text === symbols.plusSign ||
    text === symbols.decimal ||
    text === `${symbols.minusSign}${symbols.decimal}` ||
    text === `${symbols.plusSign}${symbols.decimal}`
  );
}

function clampSelection(selection: TextSelection, text: string): TextSelection {
  const start = clampIndex(selection.start, text.length);
  const end = clampIndex(selection.end, text.length);

  return {
    start: Math.min(start, end),
    end: Math.max(start, end),
  };
}

function clampIndex(index: number, max: number): number {
  if (!Number.isFinite(index)) {
    return max;
  }

  return Math.max(0, Math.min(Math.trunc(index), max));
}

function getCollapsedSelection(index: number): TextSelection {
  return { start: index, end: index };
}
