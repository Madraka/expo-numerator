import React, { forwardRef } from "react";
import type {
  ComponentRef,
  ForwardRefExoticComponent,
  RefAttributes,
} from "react";
import type { TextInput } from "react-native";

import { NumberInput, type NumberInputProps } from "./NumberInput";
import { createUnitInputOptions } from "./unitInputOptions";

// `ComponentRef<typeof TextInput>` resolves to `TextInputInstance` on React
// Native 0.87+ (Strict TypeScript API) and to the class instance on older
// versions, so the forwarded ref type stays portable across peer versions.
type TextInputInstance = ComponentRef<typeof TextInput>;

export type UnitInputProps = Omit<NumberInputProps, "mode" | "unit"> & {
  unit: string;
};

export const UnitInput: ForwardRefExoticComponent<
  UnitInputProps & RefAttributes<TextInputInstance>
> = forwardRef<TextInputInstance, UnitInputProps>(
  function UnitInput(props, ref) {
    const { unit, ...inputProps } = props;

    return React.createElement(NumberInput, {
      ...inputProps,
      ...createUnitInputOptions(unit, inputProps),
      ref,
    });
  },
);
