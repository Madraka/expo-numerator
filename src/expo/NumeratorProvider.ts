import React, { createContext, useContext, useMemo } from "react";
import type { PropsWithChildren } from "react";

import {
  createExpoNumerator,
  type CreateExpoNumeratorOptions,
  type ExpoNumerator,
} from "./createExpoNumerator";
import { InputLocaleContext } from "../input/inputLocaleContext";

export type NumeratorProviderProps = PropsWithChildren<{
  value?: ExpoNumerator;
  options?: CreateExpoNumeratorOptions;
}>;

const defaultNumerator = createExpoNumerator({ useDeviceLocale: false });
const NumeratorContext = createContext<ExpoNumerator>(defaultNumerator);

export function NumeratorProvider(
  props: NumeratorProviderProps,
): React.ReactElement {
  const locale = props.options?.locale;
  const fallbackLocale = props.options?.fallbackLocale;
  const useDeviceLocale = props.options?.useDeviceLocale;
  // Memoize on the option values, not the options object: the documented
  // `options={{ locale: "tr-TR" }}` creates a new object on every render.
  const numerator = useMemo(
    () =>
      props.value ??
      createExpoNumerator({ fallbackLocale, locale, useDeviceLocale }),
    [fallbackLocale, locale, props.value, useDeviceLocale],
  );

  return React.createElement(
    NumeratorContext.Provider,
    { value: numerator },
    React.createElement(
      InputLocaleContext.Provider,
      { value: numerator.locale },
      props.children,
    ),
  );
}

export function useNumerator(): ExpoNumerator {
  return useContext(NumeratorContext);
}
