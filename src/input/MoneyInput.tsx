import React, { forwardRef } from "react";
import type {
  ComponentRef,
  ForwardRefExoticComponent,
  RefAttributes,
} from "react";
import type { TextInput } from "react-native";

import { NumberInput, type NumberInputProps } from "./NumberInput";
import {
  createMoneyInputOptions,
  type MoneyInputEntryMode,
} from "./moneyInputOptions";

// `ComponentRef<typeof TextInput>` resolves to `TextInputInstance` on React
// Native 0.87+ (Strict TypeScript API) and to the class instance on older
// versions, so the forwarded ref type stays portable across peer versions.
type TextInputInstance = ComponentRef<typeof TextInput>;

export type MoneyInputProps = Omit<
  NumberInputProps,
  "currency" | "entryStrategy" | "mode"
> & {
  currency: string;
  entryMode?: MoneyInputEntryMode;
};

export const MoneyInput: ForwardRefExoticComponent<
  MoneyInputProps & RefAttributes<TextInputInstance>
> = forwardRef<TextInputInstance, MoneyInputProps>(
  function MoneyInput(props, ref) {
    const { currency, entryMode, ...inputProps } = props;

    return React.createElement(NumberInput, {
      ...inputProps,
      ...createMoneyInputOptions(currency, { ...inputProps, entryMode }),
      ref,
    });
  },
);
