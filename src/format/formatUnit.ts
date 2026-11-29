import { formatNumber } from "./formatNumber";
import type { NumberFormatOptions } from "./formatOptions";
import { compareDecimal } from "../core/decimal/compareDecimal";
import type { UnitValue } from "../core/value/types";
import { roundDecimal } from "../rounding/roundDecimal";
import {
  convertUnitToBestFitForDisplay,
  type UnitBestFitOptions,
} from "../unit/unitMagnitude";
import type { UnitDisplay } from "../unit/unitMeta";
import {
  convertUnitForLocale,
  type UnitLocaleConversionOptions,
} from "../unit/unitPreferences";
import { getUnitLabels } from "../unit/unitRegistry";
import { getUnitValueMeta } from "../unit/unitValueIntegrity";

export type UnitFormatOptions = NumberFormatOptions & {
  unitDisplay?: UnitDisplay;
};

export type UnitLocaleFormatOptions = UnitFormatOptions &
  UnitLocaleConversionOptions;

export type UnitBestFitFormatOptions = UnitFormatOptions & UnitBestFitOptions;

export function formatUnit(
  value: UnitValue,
  options: UnitFormatOptions = {},
): string {
  const display = options.unitDisplay ?? "short";
  const formattedValue = formatNumber(value.value, options);
  const label = getUnitDisplayLabel(value, display, options);

  return `${formattedValue} ${label}`;
}

export function formatUnitForLocale(
  value: UnitValue,
  options: UnitLocaleFormatOptions = {},
): string {
  return formatUnit(convertUnitForLocale(value, options), options);
}

export function formatUnitBestFit(
  value: UnitValue,
  options: UnitBestFitFormatOptions = {},
): string {
  // Only standard notation rounds to maximumFractionDigits; compact and
  // scientific notation apply their own rounding and rollover rules.
  const displayScale =
    options.notation === undefined || options.notation === "standard"
      ? options.maximumFractionDigits
      : undefined;

  return formatUnit(
    convertUnitToBestFitForDisplay(value, options, displayScale),
    options,
  );
}

function getUnitDisplayLabel(
  value: UnitValue,
  display: UnitDisplay,
  options: UnitFormatOptions,
): string {
  const meta = getUnitValueMeta(value);

  if (display === "code") {
    return meta.code;
  }

  const labels = getUnitLabels(meta.code, options.locale);

  if (display === "long") {
    return isPluralOne(value.value, options)
      ? labels.long.one
      : labels.long.other;
  }

  return labels[display];
}

/**
 * Chooses the plural form from the *displayed* number, like Intl: 0.999
 * shown as "1" is singular, while 1 shown as "1.00" is plural in English.
 */
function isPluralOne(value: string, options: UnitFormatOptions): boolean {
  if (options.notation !== undefined && options.notation !== "standard") {
    return compareDecimal(value.replace(/^-/, ""), "1") === 0;
  }

  const rounded =
    options.maximumFractionDigits === undefined
      ? value
      : roundDecimal(value, {
          roundingMode: options.roundingMode,
          scale: options.maximumFractionDigits,
        }).value;
  const magnitude = rounded.replace(/^-/, "");
  const [, rawFraction = ""] = magnitude.split(".");
  const isInteger = /^0*$/.test(rawFraction);
  const fractionDigits =
    options.trailingZeroDisplay === "stripIfInteger" && isInteger
      ? 0
      : Math.max(rawFraction.length, options.minimumFractionDigits ?? 0);

  try {
    return (
      new Intl.PluralRules(options.locale, {
        maximumFractionDigits: fractionDigits,
        minimumFractionDigits: fractionDigits,
      }).select(Number(magnitude)) === "one"
    );
  } catch {
    return compareDecimal(magnitude, "1") === 0 && fractionDigits === 0;
  }
}
