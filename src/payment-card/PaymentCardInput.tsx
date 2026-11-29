import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
} from "react";
import type { ComponentRef, ComponentType, Ref } from "react";
import type {
  StyleProp,
  TextInput,
  TextInputProps,
  ViewProps,
  ViewStyle,
} from "react-native";

import { getPaymentCardInputPublicStateSignature } from "./paymentCardInputState";
import { supportsPaymentCardKeyboardShortcutControl } from "./paymentCardNativeSupport";
import { MAX_PAYMENT_CARD_NUMBER_LENGTH } from "./paymentCardNumber";
import type {
  PaymentCardInputField,
  PaymentCardInputOptions,
  PaymentCardInputPublicState,
  PaymentCardSensitiveDetails,
} from "./paymentCardTypes";
import { usePaymentCardInput } from "./usePaymentCardInput";

// `ComponentRef<typeof TextInput>` resolves to `TextInputInstance` on React
// Native 0.87+ (Strict TypeScript API) and to the class instance on older
// versions, so the forwarded ref type stays portable across peer versions.
type TextInputInstance = ComponentRef<typeof TextInput>;

declare const require: (moduleName: string) => unknown;

type TextInputComponent = ComponentType<
  TextInputProps & { readonly ref?: Ref<TextInputInstance> }
>;
type ViewComponent = ComponentType<ViewProps>;

let cachedNativeComponents: {
  readonly TextInput: TextInputComponent;
  readonly View: ViewComponent;
  readonly reactNativeVersion?: {
    readonly major?: unknown;
    readonly minor?: unknown;
  };
} | null = null;

type ProtectedTextInputProp =
  | "autoCapitalize"
  | "autoComplete"
  | "autoCorrect"
  | "children"
  | "clearTextOnFocus"
  | "contextMenuHidden"
  | "defaultValue"
  | "disableFullscreenUI"
  | "disableKeyboardShortcuts"
  | "importantForAutofill"
  | "inputMode"
  | "keyboardType"
  | "maxLength"
  | "multiline"
  | "onBlur"
  | "onChange"
  | "onChangeText"
  | "onEndEditing"
  | "onFocus"
  | "onKeyPress"
  | "onSelectionChange"
  | "onSubmitEditing"
  | "secureTextEntry"
  | "selection"
  | "selectionState"
  | "selectTextOnFocus"
  | "spellCheck"
  | "textContentType"
  | "value";

export type PaymentCardFieldTextInputProps = Omit<
  TextInputProps,
  ProtectedTextInputProp
>;

export type PaymentCardInputHandle = {
  readonly focus: (field?: PaymentCardInputField) => void;
  readonly blur: () => void;
  readonly clear: () => void;
  readonly validate: () => PaymentCardInputPublicState;
  readonly readSensitiveDetails: () => PaymentCardSensitiveDetails | null;
};

export type PaymentCardInputProps = PaymentCardInputOptions & {
  readonly allowClipboardActions?: boolean;
  readonly containerStyle?: StyleProp<ViewStyle>;
  readonly expiryInputProps?: PaymentCardFieldTextInputProps;
  readonly numberInputProps?: PaymentCardFieldTextInputProps;
  readonly onInputStateChange?: (state: PaymentCardInputPublicState) => void;
  readonly securityCodeInputProps?: PaymentCardFieldTextInputProps;
  readonly testID?: string;
};

export const PaymentCardInput = forwardRef<
  PaymentCardInputHandle,
  PaymentCardInputProps
>(function PaymentCardInput(props, ref) {
  const {
    acceptedNumberLengths,
    acceptedSecurityCodeLengths,
    allowClipboardActions = false,
    brandResolver,
    containerStyle,
    expiryInputProps,
    maskCharacter,
    maskOnBlur,
    now,
    numberInputProps,
    onInputStateChange,
    securityCodeInputProps,
    testID,
  } = props;
  const options = useMemo(
    () => ({
      acceptedNumberLengths,
      acceptedSecurityCodeLengths,
      brandResolver,
      maskCharacter,
      maskOnBlur,
      now,
    }),
    [
      acceptedNumberLengths,
      acceptedSecurityCodeLengths,
      brandResolver,
      maskCharacter,
      maskOnBlur,
      now,
    ],
  );
  const input = usePaymentCardInput(options);
  const numberRef = useRef<TextInputInstance>(null);
  const expiryRef = useRef<TextInputInstance>(null);
  const securityCodeRef = useRef<TextInputInstance>(null);
  const callbackRef = useRef(onInputStateChange);
  const publishedStateSignatureRef = useRef<string | null>(null);

  useEffect(() => {
    callbackRef.current = onInputStateChange;
  }, [onInputStateChange]);

  useEffect(() => {
    const signature = getPaymentCardInputPublicStateSignature(
      input.publicState,
    );

    if (signature === publishedStateSignatureRef.current) {
      return;
    }

    publishedStateSignatureRef.current = signature;
    callbackRef.current?.(input.publicState);
  }, [input.publicState]);

  useImperativeHandle(
    ref,
    () => ({
      focus(field = "number") {
        getFieldRef(field).current?.focus();
      },
      blur() {
        numberRef.current?.blur();
        expiryRef.current?.blur();
        securityCodeRef.current?.blur();
      },
      clear: input.clear,
      validate: input.validate,
      readSensitiveDetails: input.readSensitiveDetails,
    }),
    [input.clear, input.readSensitiveDetails, input.validate],
  );

  function getFieldRef(field: PaymentCardInputField) {
    if (field === "expiry") {
      return expiryRef;
    }

    if (field === "securityCode") {
      return securityCodeRef;
    }

    return numberRef;
  }

  const { TextInput, View, reactNativeVersion } = getNativeComponents();
  const sensitiveKeyboardShortcutProps =
    !allowClipboardActions &&
    supportsPaymentCardKeyboardShortcutControl(reactNativeVersion)
      ? { disableKeyboardShortcuts: true }
      : {};

  return React.createElement(
    View,
    { style: containerStyle, testID },
    React.createElement(TextInput, {
      ...numberInputProps,
      ref: numberRef,
      accessibilityLabel: numberInputProps?.accessibilityLabel ?? "Card number",
      autoCapitalize: "none",
      autoComplete: "cc-number",
      autoCorrect: false,
      contextMenuHidden: !allowClipboardActions,
      disableFullscreenUI: true,
      ...sensitiveKeyboardShortcutProps,
      importantForAutofill: "yes",
      inputMode: "numeric",
      maxLength: MAX_PAYMENT_CARD_NUMBER_LENGTH * 2 - 1,
      multiline: false,
      onBlur: () => input.blur("number"),
      onChangeText: (text) => input.setText("number", text),
      onFocus: () => input.focus("number"),
      onSelectionChange: (event) => input.onSelectionChange("number", event),
      selection:
        input.state.selectionSyncField === "number"
          ? input.state.numberSelection
          : undefined,
      spellCheck: false,
      value: input.state.numberText,
    }),
    React.createElement(TextInput, {
      ...expiryInputProps,
      ref: expiryRef,
      accessibilityLabel:
        expiryInputProps?.accessibilityLabel ?? "Expiration date",
      autoCapitalize: "none",
      autoComplete: "cc-exp",
      autoCorrect: false,
      disableFullscreenUI: true,
      importantForAutofill: "yes",
      inputMode: "numeric",
      maxLength: 7,
      multiline: false,
      onBlur: () => input.blur("expiry"),
      onChangeText: (text) => input.setText("expiry", text),
      onFocus: () => input.focus("expiry"),
      onSelectionChange: (event) => input.onSelectionChange("expiry", event),
      selection:
        input.state.selectionSyncField === "expiry"
          ? input.state.expirySelection
          : undefined,
      spellCheck: false,
      value: input.state.expiryText,
    }),
    React.createElement(TextInput, {
      ...securityCodeInputProps,
      ref: securityCodeRef,
      accessibilityLabel:
        securityCodeInputProps?.accessibilityLabel ?? "Security code",
      autoCapitalize: "none",
      autoComplete: "cc-csc",
      autoCorrect: false,
      contextMenuHidden: !allowClipboardActions,
      disableFullscreenUI: true,
      ...sensitiveKeyboardShortcutProps,
      importantForAutofill: "yes",
      inputMode: "numeric",
      maxLength: 4,
      multiline: false,
      onBlur: () => input.blur("securityCode"),
      onChangeText: (text) => input.setText("securityCode", text),
      onFocus: () => input.focus("securityCode"),
      onSelectionChange: (event) =>
        input.onSelectionChange("securityCode", event),
      secureTextEntry: true,
      selection:
        input.state.selectionSyncField === "securityCode"
          ? input.state.securityCodeSelection
          : undefined,
      spellCheck: false,
      value: input.state.securityCodeDigits,
    }),
  );
});

function getNativeComponents(): {
  readonly TextInput: TextInputComponent;
  readonly View: ViewComponent;
  readonly reactNativeVersion?: {
    readonly major?: unknown;
    readonly minor?: unknown;
  };
} {
  if (cachedNativeComponents === null) {
    const reactNative = require("react-native") as {
      readonly TextInput: TextInputComponent;
      readonly View: ViewComponent;
      readonly Platform?: {
        readonly constants?: {
          readonly reactNativeVersion?: {
            readonly major?: unknown;
            readonly minor?: unknown;
          };
        };
      };
    };

    cachedNativeComponents = {
      TextInput: reactNative.TextInput,
      View: reactNative.View,
      reactNativeVersion: reactNative.Platform?.constants?.reactNativeVersion,
    };
  }

  return cachedNativeComponents;
}
