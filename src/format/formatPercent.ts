import { multiplyDecimalByPowerOfTen } from "./decimalMath";
import { formatDecimalString, getSignPrefix } from "./formatDecimalString";
import type { PercentFormatOptions } from "./formatOptions";
import { normalizeDecimal } from "../core/decimal/normalizeDecimal";
import type { PercentValue } from "../core/value/types";
import { getLocaleSymbols, resolveLocale } from "../locale/resolveLocale";
import { roundDecimal } from "../rounding/roundDecimal";

export function formatPercent(
  value: PercentValue,
  options: PercentFormatOptions = {},
): string {
  const locale = resolveLocale({ locale: options.locale });
  const symbols = getLocaleSymbols(locale);
  const scaled = multiplyDecimalByPowerOfTen(value.value, 2);
  const formatted = formatDecimalString(scaled, {
    ...options,
    locale,
    signDisplay: "never",
  });
  // CLDR negative patterns put the sign outside the percent affix:
  // tr-TR "-%25,6", not "%-25,6".
  const sign =
    options.maximumFractionDigits === undefined
      ? normalizeDecimal(scaled).sign
      : roundDecimal(scaled, {
          roundingMode: options.roundingMode,
          scale: options.maximumFractionDigits,
        }).sign;

  return `${getSignPrefix(sign, options.signDisplay, symbols)}${symbols.percentPattern.prefix}${formatted}${symbols.percentPattern.suffix}`;
}
