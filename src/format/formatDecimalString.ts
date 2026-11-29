import { applyGrouping } from "./applyGrouping";
import type { BaseFormatOptions } from "./formatOptions";
import { normalizeDecimal } from "../core/decimal/normalizeDecimal";
import { NumeratorError } from "../core/errors/NumeratorError";
import type { DecimalInput } from "../core/value/types";
import { toNumberingSystemDigits } from "../locale/digitMaps";
import { getLocaleSymbols } from "../locale/resolveLocale";
import { roundDecimal } from "../rounding/roundDecimal";

export function formatDecimalString(
  value: DecimalInput,
  options: BaseFormatOptions = {},
): string {
  const targetScale = getTargetScale(value, options);
  const rounded =
    targetScale === null
      ? normalizeDecimal(value)
      : roundDecimal(value, {
          scale: targetScale,
          roundingMode: options.roundingMode,
        });

  const symbols = getLocaleSymbols({ locale: options.locale });
  const magnitude =
    rounded.sign === -1 ? rounded.value.slice(1) : rounded.value;
  const [rawInteger = "0", rawFraction = ""] = magnitude.split(".");
  const minimumFractionDigits = options.minimumFractionDigits ?? 0;
  const fraction = rawFraction.padEnd(minimumFractionDigits, "0");
  const visibleFraction = shouldStripFraction(fraction, options)
    ? ""
    : fraction;
  const integer = shouldUseGrouping(
    rawInteger,
    options.useGrouping,
    symbols.grouping.primary + (symbols.minimumGroupingDigits ?? 1),
  )
    ? applyGrouping(rawInteger, symbols.grouping)
    : rawInteger;
  const formattedMagnitude =
    visibleFraction.length > 0
      ? `${integer}${symbols.decimal}${visibleFraction}`
      : integer;

  return `${getSignPrefix(rounded.sign, options.signDisplay, symbols)}${toNumberingSystemDigits(
    formattedMagnitude,
    options.numberingSystem ?? symbols.numberingSystem ?? "latn",
  )}`;
}

function getTargetScale(
  value: DecimalInput,
  options: BaseFormatOptions,
): number | null {
  if (options.maximumFractionDigits !== undefined) {
    assertFractionDigits(options.maximumFractionDigits);

    if (options.minimumFractionDigits !== undefined) {
      assertFractionDigits(options.minimumFractionDigits);

      // Like Intl.NumberFormat: padding past the rounding scale would show
      // digits that were never computed ("1.25" -> "1.300").
      if (options.minimumFractionDigits > options.maximumFractionDigits) {
        throw new NumeratorError("VALUE_OUT_OF_RANGE", {
          maximumFractionDigits: options.maximumFractionDigits,
          minimumFractionDigits: options.minimumFractionDigits,
          reason:
            "minimumFractionDigits must not exceed maximumFractionDigits.",
        });
      }
    }

    return options.maximumFractionDigits;
  }

  if (options.minimumFractionDigits !== undefined) {
    assertFractionDigits(options.minimumFractionDigits);
  }

  return null;
}

function assertFractionDigits(value: number): void {
  if (!Number.isInteger(value) || value < 0 || value > 100) {
    throw new NumeratorError("VALUE_OUT_OF_RANGE", {
      value,
      reason: "Fraction digits must be an integer between 0 and 100.",
    });
  }
}

function shouldUseGrouping(
  integer: string,
  useGrouping: BaseFormatOptions["useGrouping"],
  autoMinimumLength: number,
): boolean {
  if (useGrouping === false) {
    return false;
  }

  if (useGrouping === "min2") {
    return integer.length > 4;
  }

  // "auto" (the default) follows the locale's minimum grouping digits;
  // true and "always" always group.
  if (useGrouping === undefined || useGrouping === "auto") {
    return integer.length >= autoMinimumLength;
  }

  return true;
}

function shouldStripFraction(
  fraction: string,
  options: BaseFormatOptions,
): boolean {
  return (
    options.trailingZeroDisplay === "stripIfInteger" &&
    fraction.length > 0 &&
    /^0+$/.test(fraction)
  );
}

export function getSignPrefix(
  sign: -1 | 0 | 1,
  signDisplay: BaseFormatOptions["signDisplay"],
  symbols: ReturnType<typeof getLocaleSymbols>,
): string {
  if (signDisplay === "never") {
    return "";
  }

  if (sign === -1) {
    return signDisplay === "negative" ||
      signDisplay === undefined ||
      signDisplay === "auto"
      ? symbols.minusSign
      : symbols.minusSign;
  }

  if (
    signDisplay === "always" ||
    (signDisplay === "exceptZero" && sign !== 0)
  ) {
    return symbols.plusSign;
  }

  return "";
}
