import { convertUnit, type UnitConversionOptions } from "./convertUnit";
import type { UnitDimension } from "./unitMeta";
import {
  getPreferredUnitForValue,
  getUnitSystemForLocale,
  type UnitPreferenceOptions,
} from "./unitPreferences";
import { getUnitMeta } from "./unitRegistry";
import { getUnitValueMeta } from "./unitValueIntegrity";
import { compareDecimal } from "../core/decimal/compareDecimal";
import { NumeratorError } from "../core/errors/NumeratorError";
import type { UnitValue } from "../core/value/types";
import { unit } from "../core/value/unit";
import { roundDecimal } from "../rounding/roundDecimal";

export type UnitBestFitOptions = UnitPreferenceOptions &
  UnitConversionOptions & {
    candidates?: readonly string[];
    minimumMagnitude?: string;
    selectionScale?: number;
  };

const metricCandidatesByDimension: Readonly<
  Partial<Record<UnitDimension, readonly string[]>>
> = Object.freeze({
  acceleration: ["meter-per-second-squared", "g-force"],
  angle: ["radian", "degree", "turn"],
  area: [
    "square-millimeter",
    "square-centimeter",
    "square-meter",
    "hectare",
    "square-kilometer",
  ],
  data: ["byte", "kilobyte", "megabyte", "gigabyte", "terabyte"],
  density: ["kilogram-per-cubic-meter", "gram-per-cubic-centimeter"],
  "electric-current": ["milliampere", "ampere"],
  "electric-potential": ["millivolt", "volt", "kilovolt"],
  energy: ["joule", "kilojoule", "kilowatt-hour"],
  force: ["newton", "kilonewton"],
  frequency: ["hertz", "kilohertz", "megahertz", "gigahertz"],
  length: [
    "nanometer",
    "micrometer",
    "millimeter",
    "centimeter",
    "meter",
    "kilometer",
  ],
  mass: ["milligram", "gram", "kilogram", "tonne"],
  power: ["watt", "kilowatt", "megawatt"],
  pressure: ["pascal", "kilopascal", "bar"],
  speed: ["meter-per-second", "kilometer-per-hour"],
  time: ["second", "minute", "hour", "day", "week"],
  torque: ["newton-meter"],
  volume: ["milliliter", "liter", "cubic-meter"],
});

const usCandidatesByDimension: Readonly<
  Partial<Record<UnitDimension, readonly string[]>>
> = Object.freeze({
  acceleration: ["foot-per-second-squared", "g-force"],
  angle: ["radian", "degree", "turn"],
  area: ["square-inch", "square-foot", "square-yard", "acre", "square-mile"],
  data: metricCandidatesByDimension.data,
  density: ["pound-per-cubic-foot"],
  "electric-current": metricCandidatesByDimension["electric-current"],
  "electric-potential": metricCandidatesByDimension["electric-potential"],
  energy: ["british-thermal-unit", "kilowatt-hour"],
  force: ["pound-force"],
  frequency: metricCandidatesByDimension.frequency,
  length: ["inch", "foot", "yard", "mile"],
  mass: ["ounce", "pound", "stone"],
  power: ["watt", "kilowatt", "horsepower"],
  pressure: ["torr", "psi", "atmosphere"],
  speed: ["mile-per-hour"],
  time: metricCandidatesByDimension.time,
  torque: ["pound-foot"],
  volume: [
    "teaspoon",
    "tablespoon",
    "fluid-ounce",
    "cup",
    "pint",
    "quart",
    "gallon",
  ],
});

const ukCandidatesByDimension: Readonly<
  Partial<Record<UnitDimension, readonly string[]>>
> = Object.freeze({
  ...metricCandidatesByDimension,
  length: ["inch", "foot", "yard", "mile"],
  speed: ["meter-per-second", "mile-per-hour"],
});

export function getUnitBestFitCandidates(
  dimension: UnitDimension | string,
  options: UnitPreferenceOptions = {},
): readonly string[] {
  const unitSystem =
    options.unitSystem ?? getUnitSystemForLocale(options.locale);
  const candidatesByDimension =
    unitSystem === "us"
      ? usCandidatesByDimension
      : unitSystem === "uk"
        ? ukCandidatesByDimension
        : metricCandidatesByDimension;

  return candidatesByDimension[dimension as UnitDimension] ?? [];
}

export function convertUnitToBestFit(
  value: UnitValue,
  options: UnitBestFitOptions = {},
): UnitValue {
  return convertUnitToBestFitForDisplay(value, options);
}

/**
 * Internal best-fit conversion that can also account for a later display
 * rounding step (for example `maximumFractionDigits` in `formatUnitBestFit`).
 * The candidate is first chosen from the unrounded magnitude, then rolled up to
 * the next larger candidate while the rounded/displayed value reaches that
 * candidate's `minimumMagnitude` (e.g. `999.996 m` at scale 2 -> `1.00 km`).
 */
export function convertUnitToBestFitForDisplay(
  value: UnitValue,
  options: UnitBestFitOptions = {},
  displayScale?: number,
): UnitValue {
  const sourceMeta = getUnitValueMeta(value);
  const candidates =
    options.candidates ??
    getUnitBestFitCandidates(sourceMeta.dimension, options);

  if (candidates.length === 0) {
    return convertUnit(
      value,
      getPreferredUnitForValue(value, options),
      options,
    );
  }

  assertCandidateDimensions(sourceMeta.dimension, candidates);

  if (isZero(value.value)) {
    return value;
  }

  const minimumMagnitude = options.minimumMagnitude ?? "1";
  const selectionScale = options.selectionScale ?? 12;
  const reachesMinimum = (decimal: string): boolean =>
    compareDecimal(absDecimalText(decimal), minimumMagnitude) >= 0;
  const toDisplayed = (converted: UnitValue): UnitValue =>
    displayScale === undefined
      ? converted
      : unit(
          roundDecimal(converted.value, {
            roundingMode: options.roundingMode,
            scale: displayScale,
          }).value,
          converted.unit,
        );

  let selectedIndex = 0;

  for (let index = candidates.length - 1; index >= 0; index -= 1) {
    const convertedForSelection = convertUnit(value, candidates[index]!, {
      ...options,
      scale: selectionScale,
    });

    if (reachesMinimum(convertedForSelection.value)) {
      selectedIndex = index;
      break;
    }
  }

  let selected = convertUnit(value, candidates[selectedIndex]!, options);

  // Rounding can push the selected value over the next candidate's threshold
  // (999.996 m -> 1000.00 m). Roll up so the result reads 1.00 km instead.
  while (selectedIndex + 1 < candidates.length) {
    const nextCandidate = candidates[selectedIndex + 1]!;
    const roundedInNextCandidate = convertUnit(
      toDisplayed(selected),
      nextCandidate,
      { ...options, scale: selectionScale },
    );

    if (!reachesMinimum(roundedInNextCandidate.value)) {
      break;
    }

    const rolledUp = convertUnit(value, nextCandidate, options);

    if (!reachesMinimum(toDisplayed(rolledUp).value)) {
      break;
    }

    selected = rolledUp;
    selectedIndex += 1;
  }

  return selected;
}

function assertCandidateDimensions(
  dimension: UnitDimension | string,
  candidates: readonly string[],
): void {
  for (const candidate of candidates) {
    const candidateMeta = getUnitMeta(candidate);

    if (candidateMeta.dimension !== dimension) {
      throw new NumeratorError("INVALID_UNIT", {
        candidate,
        dimension,
        reason: "Best-fit candidates must share the source dimension.",
      });
    }
  }
}

function absDecimalText(value: string): string {
  return value.startsWith("-") ? value.slice(1) : value;
}

function isZero(value: string): boolean {
  return compareDecimal(absDecimalText(value), "0") === 0;
}
