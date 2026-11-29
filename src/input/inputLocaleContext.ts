import { createContext } from "react";

/**
 * Locale inherited by the input components when they receive no `locale` prop.
 * `NumeratorProvider` sets it to the provider numerator's resolved locale.
 */
export const InputLocaleContext = createContext<string | undefined>(undefined);
