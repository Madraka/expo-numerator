import React, { forwardRef } from "react";
import type {
  ComponentRef,
  ForwardRefExoticComponent,
  RefAttributes,
} from "react";
import type { TextInput } from "react-native";

import { NumberInput, type NumberInputProps } from "./NumberInput";
import { createPercentInputOptions } from "./percentInputOptions";

// `ComponentRef<typeof TextInput>` resolves to `TextInputInstance` on React
// Native 0.87+ (Strict TypeScript API) and to the class instance on older
// versions, so the forwarded ref type stays portable across peer versions.
type TextInputInstance = ComponentRef<typeof TextInput>;

export type PercentInputProps = Omit<NumberInputProps, "mode">;

export const PercentInput: ForwardRefExoticComponent<
  PercentInputProps & RefAttributes<TextInputInstance>
> = forwardRef<TextInputInstance, PercentInputProps>(
  function PercentInput(props, ref) {
    return React.createElement(NumberInput, {
      ...props,
      ...createPercentInputOptions(props),
      ref,
    });
  },
);
