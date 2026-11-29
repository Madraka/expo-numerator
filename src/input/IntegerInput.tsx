import React, { forwardRef } from "react";
import type {
  ComponentRef,
  ForwardRefExoticComponent,
  RefAttributes,
} from "react";
import type { TextInput } from "react-native";

import { NumberInput, type NumberInputProps } from "./NumberInput";
import { createIntegerInputOptions } from "./integerInputOptions";

// `ComponentRef<typeof TextInput>` resolves to `TextInputInstance` on React
// Native 0.87+ (Strict TypeScript API) and to the class instance on older
// versions, so the forwarded ref type stays portable across peer versions.
type TextInputInstance = ComponentRef<typeof TextInput>;

export type IntegerInputProps = Omit<
  NumberInputProps,
  "allowDecimal" | "maximumFractionDigits" | "minimumFractionDigits" | "mode"
>;

export const IntegerInput: ForwardRefExoticComponent<
  IntegerInputProps & RefAttributes<TextInputInstance>
> = forwardRef<TextInputInstance, IntegerInputProps>(
  function IntegerInput(props, ref) {
    return React.createElement(NumberInput, {
      ...props,
      ...createIntegerInputOptions(props),
      ref,
    });
  },
);
