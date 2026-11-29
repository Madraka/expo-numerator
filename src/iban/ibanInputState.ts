import {
  MAX_IBAN_LENGTH,
  formatIban,
  maskIban,
  parseIban,
  sanitizeIbanInputText,
  validateIban,
} from "./iban";
import type {
  IbanInputOptions,
  IbanInputState,
  IbanTextSelection,
  IbanValidationResult,
  IbanValue,
} from "./ibanTypes";
import { NumeratorError } from "../core/errors/NumeratorError";

const EMPTY_SELECTION = Object.freeze({ start: 0, end: 0 });

export function createIbanInputState(
  options: IbanInputOptions = {},
): IbanInputState {
  const externalValue = getInitialValue(options);

  if (externalValue === null || externalValue === undefined) {
    return createState({
      normalized: "",
      text: "",
      selection: EMPTY_SELECTION,
      selectionSync: false,
      committedValue: null,
      isFocused: false,
      isTouched: false,
    });
  }

  const normalized = sanitizeIbanInputText(getIbanValueText(externalValue));
  const text = formatEditableIban(normalized, options);
  const state = createState({
    normalized,
    text,
    selection: collapsedSelection(text.length),
    selectionSync: false,
    committedValue: null,
    isFocused: false,
    isTouched: true,
  });

  return Object.freeze({
    ...state,
    committedValue: state.value,
    isDirty: false,
  });
}

/**
 * Re-synchronizes a controlled IBAN input with its external `value`. When the
 * incoming value has the same canonical characters as the text being edited,
 * the editable state (focus, touched, caret, partial draft) is kept, so
 * echoing `onValueChange` or `onChangeText` back through `value` cannot loop or
 * move the caret. A `null` value only clears the input when the current draft
 * already parses to a complete IBAN.
 */
export function syncControlledIbanInputState(
  current: IbanInputState,
  options: IbanInputOptions,
): IbanInputState {
  const external = options.value;

  if (external === null || external === undefined) {
    if (current.value === null) {
      return current;
    }
  } else if (
    sanitizeIbanInputText(getIbanValueText(external)) === current.normalized
  ) {
    return current;
  }

  const next = createIbanInputState(options);

  return Object.freeze({
    ...next,
    isFocused: current.isFocused,
  });
}

export function applyIbanInputText(
  state: IbanInputState,
  text: string,
  selection: IbanTextSelection = collapsedSelection(text.length),
  options: IbanInputOptions = {},
): IbanInputState {
  const normalized = sanitizeIbanInputText(text).slice(0, MAX_IBAN_LENGTH);
  const formatted = formatEditableIban(normalized, options);
  const characterIndex = countIbanCharacters(text.slice(0, selection.end));
  const caret = getCaretForCharacterIndex(formatted, characterIndex);

  return createState({
    normalized,
    text: formatted,
    selection: collapsedSelection(caret),
    selectionSync: formatted !== text,
    committedValue: state.committedValue,
    isFocused: state.isFocused,
    isTouched: state.isTouched,
  });
}

export function applyIbanInputNativeTextChange(
  state: IbanInputState,
  nativeText: string,
  options: IbanInputOptions = {},
): IbanInputState {
  if (nativeText === state.text) {
    return state;
  }

  return applyIbanInputText(
    state,
    nativeText,
    getNativeTextCaret(state.text, nativeText),
    options,
  );
}

export function setIbanInputSelection(
  state: IbanInputState,
  selection: IbanTextSelection,
): IbanInputState {
  const nextSelection = clampSelection(selection, state.text);

  if (state.selectionSync) {
    return selectionsEqual(state.selection, nextSelection)
      ? Object.freeze({ ...state, selectionSync: false })
      : state;
  }

  if (selectionsEqual(state.selection, nextSelection)) {
    return state;
  }

  return Object.freeze({ ...state, selection: nextSelection });
}

export function focusIbanInputState(
  state: IbanInputState,
  options: IbanInputOptions = {},
): IbanInputState {
  const text = formatEditableIban(state.normalized, options);
  const selection = collapsedSelection(text.length);

  return Object.freeze({
    ...state,
    text,
    selection,
    selectionSync:
      text !== state.text || !selectionsEqual(selection, state.selection),
    isFocused: true,
  });
}

export function blurIbanInputState(
  state: IbanInputState,
  options: IbanInputOptions = {},
): IbanInputState {
  const validated = createState({
    normalized: state.normalized,
    text: formatEditableIban(state.normalized, options),
    selection: state.selection,
    selectionSync: false,
    committedValue: state.committedValue,
    isFocused: false,
    isTouched: true,
  });
  const text =
    (options.maskOnBlur ?? false) && validated.value !== null
      ? maskIban(validated.value, { maskCharacter: options.maskCharacter })
      : validated.text;

  return Object.freeze({
    ...validated,
    text,
    selection: collapsedSelection(text.length),
  });
}

export function commitIbanInputState(
  state: IbanInputState,
  options: IbanInputOptions = {},
): IbanInputState {
  const next = blurIbanInputState(state, options);
  const committedValue = next.value ?? state.committedValue;

  return Object.freeze({
    ...next,
    committedValue,
    isDirty:
      next.value === null
        ? next.normalized.length > 0 || committedValue !== null
        : false,
  });
}

export function resetIbanInputState(
  state: IbanInputState,
  options: IbanInputOptions = {},
  value?: string | IbanValue | null,
): IbanInputState {
  const resetValue = arguments.length >= 3 ? value : state.committedValue;
  const nextOptions = { ...options, value: resetValue ?? null };

  return createIbanInputState(nextOptions);
}

function createState(input: {
  readonly normalized: string;
  readonly text: string;
  readonly selection: IbanTextSelection;
  readonly selectionSync: boolean;
  readonly committedValue: IbanValue | null;
  readonly isFocused: boolean;
  readonly isTouched: boolean;
}): IbanInputState {
  const initialValidation = validateIban(input.normalized);
  const validation = getInputValidation(
    initialValidation,
    input.normalized,
    input.isTouched,
  );
  const value =
    validation.status === "valid" ? parseIban(input.normalized) : null;
  const isPotentiallyValid =
    validation.status === "empty" ||
    validation.status === "incomplete" ||
    validation.status === "valid";

  return Object.freeze({
    text: input.text,
    normalized: input.normalized,
    value,
    committedValue: input.committedValue,
    status: validation.status,
    countryCode: validation.countryCode,
    expectedLength: validation.expectedLength,
    passesChecksum: validation.passesChecksum,
    selection: clampSelection(input.selection, input.text),
    selectionSync: input.selectionSync,
    isComplete: validation.status === "valid",
    isPotentiallyValid,
    isDirty: getDirtyState(input.normalized, value, input.committedValue),
    isFocused: input.isFocused,
    isTouched: input.isTouched,
    error: validation.error,
  });
}

function getInputValidation(
  validation: IbanValidationResult,
  normalized: string,
  touched: boolean,
): IbanValidationResult {
  if (
    !touched ||
    validation.status !== "incomplete" ||
    normalized.length === 0
  ) {
    return validation;
  }

  return Object.freeze({
    ...validation,
    status: "invalid-length" as const,
    isValidFormat: false,
    error: new NumeratorError("INVALID_IBAN", {
      reason: "length",
      actualLength: normalized.length,
      countryCode: validation.countryCode,
      expectedLength: validation.expectedLength,
    }),
  });
}

function getInitialValue(
  options: IbanInputOptions,
): string | IbanValue | null | undefined {
  // `value: undefined` means uncontrolled, matching React's own inputs.
  if (options.value !== undefined) {
    return options.value;
  }

  if (options.defaultValue !== undefined) {
    return options.defaultValue;
  }

  return options.initialValue;
}

function getIbanValueText(value: string | IbanValue): string {
  return typeof value === "string" ? value : value.iban;
}

function formatEditableIban(
  normalized: string,
  options: IbanInputOptions,
): string {
  if (normalized.length === 0 || options.formatWhileEditing === false) {
    return normalized;
  }

  return formatIban(normalized);
}

function getDirtyState(
  normalized: string,
  value: IbanValue | null,
  committedValue: IbanValue | null,
): boolean {
  if (value !== null) {
    return !ibanValuesEqual(value, committedValue);
  }

  return normalized.length > 0 || committedValue !== null;
}

function ibanValuesEqual(
  left: IbanValue | null,
  right: IbanValue | null,
): boolean {
  return left?.iban === right?.iban;
}

function countIbanCharacters(text: string): number {
  return sanitizeIbanInputText(text).length;
}

function getCaretForCharacterIndex(
  text: string,
  characterIndex: number,
): number {
  if (characterIndex <= 0) {
    return 0;
  }

  let count = 0;

  for (let index = 0; index < text.length; index += 1) {
    if (/[A-Z0-9]/.test(text[index] ?? "")) {
      count += 1;
      if (count === characterIndex) {
        return index + 1;
      }
    }
  }

  return text.length;
}

function clampSelection(
  selection: IbanTextSelection,
  text: string,
): IbanTextSelection {
  const start = Math.min(Math.max(0, selection.start), text.length);
  const end = Math.min(Math.max(start, selection.end), text.length);

  return Object.freeze({ start, end });
}

function collapsedSelection(position: number): IbanTextSelection {
  return Object.freeze({ start: position, end: position });
}

function selectionsEqual(
  left: IbanTextSelection,
  right: IbanTextSelection,
): boolean {
  return left.start === right.start && left.end === right.end;
}

function getNativeTextCaret(
  previousText: string,
  nativeText: string,
): IbanTextSelection {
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
