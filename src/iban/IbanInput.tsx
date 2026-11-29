import React, { forwardRef, useEffect, useMemo, useRef } from "react";
import type {
  ComponentRef,
  ComponentType,
  ForwardRefExoticComponent,
  Ref,
  RefAttributes,
} from "react";
import type { TextInput, TextInputProps } from "react-native";

import type { IbanInputOptions, IbanInputState } from "./ibanTypes";
import { useIbanInput } from "./useIbanInput";

// `ComponentRef<typeof TextInput>` resolves to `TextInputInstance` on React
// Native 0.87+ (Strict TypeScript API) and to the class instance on older
// versions, so the forwarded ref type stays portable across peer versions.
type TextInputInstance = ComponentRef<typeof TextInput>;

declare const require: (moduleName: string) => unknown;

type TextInputComponent = ComponentType<
  TextInputProps & { readonly ref?: Ref<TextInputInstance> }
>;

type ProtectedIbanInputProp =
  | "autoCapitalize"
  | "autoComplete"
  | "autoCorrect"
  | "defaultValue"
  | "disableFullscreenUI"
  | "maxLength"
  | "multiline"
  | "onBlur"
  | "onChangeText"
  | "onFocus"
  | "onSelectionChange"
  | "selection"
  | "spellCheck"
  | "value";

export type IbanInputProps = Omit<TextInputProps, ProtectedIbanInputProp> &
  IbanInputOptions & {
    readonly onBlur?: TextInputProps["onBlur"];
    readonly onChangeText?: (text: string) => void;
    readonly onFocus?: TextInputProps["onFocus"];
    readonly onInputStateChange?: (state: IbanInputState) => void;
    readonly onSelectionChange?: TextInputProps["onSelectionChange"];
    readonly onValueChange?: (
      value: IbanInputState["value"],
      state: IbanInputState,
    ) => void;
    readonly textInputComponent?: TextInputComponent;
  };

let cachedTextInput: TextInputComponent | null = null;

export const IbanInput: ForwardRefExoticComponent<
  IbanInputProps & RefAttributes<TextInputInstance>
> = forwardRef<TextInputInstance, IbanInputProps>(
  function IbanInput(props, ref) {
    const {
      defaultValue,
      formatWhileEditing,
      initialValue,
      maskCharacter,
      maskOnBlur,
      onBlur,
      onChangeText,
      onFocus,
      onInputStateChange,
      onSelectionChange,
      onValueChange,
      textInputComponent,
      value,
      accessibilityLabel = "IBAN",
      accessibilityHint = "Enter an international bank account number",
      keyboardType = "default",
      textContentType = "none",
      ...textInputProps
    } = props;
    const options = useMemo(
      () => ({
        ...(defaultValue === undefined ? {} : { defaultValue }),
        formatWhileEditing,
        ...(initialValue === undefined ? {} : { initialValue }),
        maskCharacter,
        maskOnBlur,
        ...(value === undefined ? {} : { value }),
      }),
      [
        defaultValue,
        formatWhileEditing,
        initialValue,
        maskCharacter,
        maskOnBlur,
        value,
      ],
    );
    const input = useIbanInput(options);
    const callbackRef = useRef({ onInputStateChange, onValueChange });
    const publicState = useMemo<IbanInputState>(
      () => ({
        text: input.text,
        normalized: input.normalized,
        value: input.value,
        committedValue: input.committedValue,
        status: input.status,
        countryCode: input.countryCode,
        expectedLength: input.expectedLength,
        passesChecksum: input.passesChecksum,
        selection: input.selection,
        selectionSync: input.selectionSync,
        isComplete: input.isComplete,
        isPotentiallyValid: input.isPotentiallyValid,
        isDirty: input.isDirty,
        isFocused: input.isFocused,
        isTouched: input.isTouched,
        error: input.error,
      }),
      [
        input.committedValue,
        input.countryCode,
        input.error,
        input.expectedLength,
        input.isComplete,
        input.isDirty,
        input.isFocused,
        input.isPotentiallyValid,
        input.isTouched,
        input.normalized,
        input.passesChecksum,
        input.selection,
        input.selectionSync,
        input.status,
        input.text,
        input.value,
      ],
    );

    useEffect(() => {
      callbackRef.current = { onInputStateChange, onValueChange };
    }, [onInputStateChange, onValueChange]);

    useEffect(() => {
      callbackRef.current.onInputStateChange?.(publicState);
      callbackRef.current.onValueChange?.(publicState.value, publicState);
    }, [publicState]);

    const TextInput = textInputComponent ?? getTextInputComponent();

    return React.createElement(TextInput, {
      ...textInputProps,
      ...input.inputProps,
      ref,
      accessibilityHint,
      accessibilityLabel,
      autoCapitalize: "characters",
      autoComplete: "off",
      autoCorrect: false,
      disableFullscreenUI: true,
      keyboardType,
      maxLength: 42,
      multiline: false,
      spellCheck: false,
      textContentType,
      onBlur: (event) => {
        input.inputProps.onBlur();
        onBlur?.(event);
      },
      onChangeText: (text) => {
        input.inputProps.onChangeText(text);
        onChangeText?.(text);
      },
      onFocus: (event) => {
        input.inputProps.onFocus();
        onFocus?.(event);
      },
      onSelectionChange: (event) => {
        input.inputProps.onSelectionChange(event);
        onSelectionChange?.(event);
      },
    });
  },
);

function getTextInputComponent(): TextInputComponent {
  if (cachedTextInput === null) {
    const reactNative = require("react-native") as {
      readonly TextInput: TextInputComponent;
    };
    cachedTextInput = reactNative.TextInput;
  }

  return cachedTextInput;
}
