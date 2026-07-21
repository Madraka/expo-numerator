import type { NumeratorError } from "../core/errors/NumeratorError";

export type IbanValue = {
  readonly kind: "iban";
  readonly iban: string;
  readonly countryCode: string;
  readonly checkDigits: string;
  readonly bban: string;
};

export type IbanValidationStatus =
  | "empty"
  | "incomplete"
  | "invalid-characters"
  | "invalid-country"
  | "invalid-length"
  | "invalid-structure"
  | "invalid-checksum"
  | "valid";

export type IbanValidationResult = {
  readonly status: IbanValidationStatus;
  readonly isValidFormat: boolean;
  readonly countryCode: string | null;
  readonly expectedLength: number | null;
  readonly actualLength: number;
  readonly passesChecksum: boolean | null;
  readonly error: NumeratorError | null;
};

export type IbanCountryMeta = {
  readonly countryCode: string;
  readonly ibanLength: number;
  readonly bbanLength: number;
};

export type IbanRegistryInfo = {
  readonly release: number;
  readonly published: string;
  readonly countryCount: number;
  readonly source: "SWIFT ISO 13616 IBAN Registry";
  readonly sourceUrl: string;
};

export type IbanFormatOptions = {
  readonly separator?: string;
};

export type IbanMaskOptions = IbanFormatOptions & {
  readonly maskCharacter?: string;
  readonly visibleStart?: number;
  readonly visibleEnd?: number;
};

export type IbanAccessibilityLabelOptions = {
  readonly ibanLabel?: string;
  readonly endingInLabel?: string;
  readonly separateCharacters?: boolean;
};

export type IbanTextSelection = {
  readonly start: number;
  readonly end: number;
};

export type IbanInputOptions = {
  readonly defaultValue?: string | IbanValue | null;
  readonly formatWhileEditing?: boolean;
  readonly initialValue?: string | IbanValue | null;
  readonly maskCharacter?: string;
  readonly maskOnBlur?: boolean;
  readonly value?: string | IbanValue | null;
};

export type IbanInputState = {
  readonly text: string;
  readonly normalized: string;
  readonly value: IbanValue | null;
  readonly committedValue: IbanValue | null;
  readonly status: IbanValidationStatus;
  readonly countryCode: string | null;
  readonly expectedLength: number | null;
  readonly passesChecksum: boolean | null;
  readonly selection: IbanTextSelection;
  readonly selectionSync: boolean;
  readonly isComplete: boolean;
  readonly isPotentiallyValid: boolean;
  readonly isDirty: boolean;
  readonly isFocused: boolean;
  readonly isTouched: boolean;
  readonly error: NumeratorError | null;
};

export type IbanInputSelectionEvent = {
  readonly nativeEvent: {
    readonly selection: IbanTextSelection;
  };
};

export type IbanInputTextInputProps = {
  readonly value: string;
  readonly selection?: IbanTextSelection;
  readonly onChangeText: (text: string) => void;
  readonly onSelectionChange: (event: IbanInputSelectionEvent) => void;
  readonly onFocus: () => void;
  readonly onBlur: () => void;
};

export type UseIbanInputResult = IbanInputState & {
  readonly inputProps: IbanInputTextInputProps;
  readonly setText: (text: string, selection?: IbanTextSelection) => void;
  readonly setSelection: (selection: IbanTextSelection) => void;
  readonly focus: () => void;
  readonly blur: () => void;
  readonly commit: () => IbanInputState;
  readonly reset: (value?: string | IbanValue | null) => void;
};
