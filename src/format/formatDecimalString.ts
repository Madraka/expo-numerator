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
  // Like Intl.NumberFormat, maximumFractionDigits only caps the fraction:
  // zeros past minimumFractionDigits are dropped ("7" at max 4 is "7", not
  // "7.0000"). Without a maximum the input scale is kept as written.
  const keptFraction =
    targetScale === null
      ? rawFraction
      : stripTrailingZeros(rawFraction, minimumFractionDigits);
  const fraction = keptFraction.padEnd(minimumFractionDigits, "0");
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

function stripTrailingZeros(fraction: string, minimumLength: number): string {
  let end = fraction.length;

  while (end > minimumLength && fraction[end - 1] === "0") {
    end -= 1;
  }

  return fraction.slice(0, end);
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
  const mark = symbols.signBidiMark ?? "";

  if (signDisplay === "never") {
    return "";
  }

  if (sign === -1) {
    return `${mark}${symbols.minusSign}`;
  }

  if (
    signDisplay === "always" ||
    (signDisplay === "exceptZero" && sign !== 0)
  ) {
    return `${mark}${symbols.plusSign}`;
  }

  return "";
}
