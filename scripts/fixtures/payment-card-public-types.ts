import type {
  PaymentCardInputHandle,
  PaymentCardInputProps,
} from "../../src/payment-card";

declare const handle: PaymentCardInputHandle;

const validatedState = handle.validate();

const validFieldProps: PaymentCardInputProps["numberInputProps"] = {
  accessibilityLabel: "Card number",
  placeholder: "Card number",
  testID: "card-number",
};

const controlledValue: PaymentCardInputProps["numberInputProps"] = {
  // @ts-expect-error Raw controlled values are intentionally not public.
  value: "not-a-real-card",
};

const rawChange: PaymentCardInputProps["numberInputProps"] = {
  // @ts-expect-error Raw text callbacks are intentionally not public.
  onChangeText: (_text: string) => undefined,
};

const insecureCvc: PaymentCardInputProps["securityCodeInputProps"] = {
  // @ts-expect-error CVC secure entry cannot be disabled by field props.
  secureTextEntry: false,
};

const changedAutofill: PaymentCardInputProps["numberInputProps"] = {
  // @ts-expect-error Native autofill semantics are package-owned.
  autoComplete: "off",
};

const fullscreenOverride: PaymentCardInputProps["numberInputProps"] = {
  // @ts-expect-error Extracted full-screen editing is package-owned.
  disableFullscreenUI: false,
};

const selectionOverride: PaymentCardInputProps["numberInputProps"] = {
  // @ts-expect-error Native caret synchronization is package-owned.
  selection: { start: 0, end: 0 },
};

const shortcutOverride: PaymentCardInputProps["securityCodeInputProps"] = {
  // @ts-expect-error Sensitive clipboard shortcuts follow allowClipboardActions.
  disableKeyboardShortcuts: false,
};

void validFieldProps;
void controlledValue;
void rawChange;
void insecureCvc;
void changedAutofill;
void fullscreenOverride;
void selectionOverride;
void shortcutOverride;
void validatedState;
