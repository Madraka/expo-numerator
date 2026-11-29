import { DEFAULT_MAX_DECIMAL_INPUT_LENGTH } from "./decimalConstants";
import { NumeratorError } from "../errors/NumeratorError";
import type { DecimalInput, DecimalValue } from "../value/types";

export type DecimalNormalizationOptions = {
  maxInputLength?: number;
};

/**
 * Upper bound for values the library computes itself (sums, products,
 * rounded or converted results). The 128-character `maxInputLength` guards
 * untrusted input text; exact arithmetic on valid values may legitimately
 * produce longer results, so only this much larger cap applies to them.
 */
export const MAX_COMPUTED_DECIMAL_LENGTH = 10_000;

export function normalizeDecimal(
  input: DecimalInput,
  options: DecimalNormalizationOptions = {},
): DecimalValue {
  if (isDecimalValue(input)) {
    return input;
  }

  const raw = coerceDecimalInput(input);
  const maxInputLength = getMaxInputLength(options.maxInputLength);

  if (raw.length > maxInputLength) {
    throw new NumeratorError("VALUE_OUT_OF_RANGE", {
      maxInputLength,
      length: raw.length,
    });
  }

  const match = /^([+-])?(\d+)(?:\.(\d+))?$/.exec(raw);

  if (!match) {
    throw new NumeratorError("INVALID_DECIMAL", { value: raw });
  }

  const [, signToken, integerToken = "0", fractionToken] = match;
  const integer = integerToken.replace(/^0+(?=\d)/, "");
  const fraction = fractionToken ?? "";
  const isZero =
    /^0+$/.test(integer) && (fraction.length === 0 || /^0+$/.test(fraction));

  if (isZero) {
    // Zero keeps its scale ("0.00" at scale 2) so fixed-scale output has the
    // same width for zero as for every other value.
    return Object.freeze({
      kind: "decimal",
      value: fraction.length > 0 ? `0.${"0".repeat(fraction.length)}` : "0",
      scale: fraction.length > 0 ? fraction.length : undefined,
      sign: 0,
    });
  }

  const magnitude = fraction.length > 0 ? `${integer}.${fraction}` : integer;
  const value = signToken === "-" ? `-${magnitude}` : magnitude;

  return Object.freeze({
    kind: "decimal",
    value,
    scale: fraction.length > 0 ? fraction.length : undefined,
    sign: signToken === "-" ? -1 : 1,
  });
}

/**
 * Normalizes decimal text produced by the library's own exact arithmetic.
 * Applies {@link MAX_COMPUTED_DECIMAL_LENGTH} instead of the input limit.
 */
export function normalizeComputedDecimal(text: string): DecimalValue {
  return normalizeDecimal(text, {
    maxInputLength: MAX_COMPUTED_DECIMAL_LENGTH,
  });
}

function getMaxInputLength(value: number | undefined): number {
  if (value === undefined) {
    return DEFAULT_MAX_DECIMAL_INPUT_LENGTH;
  }

  if (!Number.isInteger(value) || value <= 0) {
    throw new NumeratorError("VALUE_OUT_OF_RANGE", {
      maxInputLength: value,
      reason: "maxInputLength must be a positive integer.",
    });
  }

  return value;
}

function coerceDecimalInput(input: string | number): string {
  if (typeof input === "number") {
    if (!Number.isSafeInteger(input)) {
      throw new NumeratorError("INVALID_DECIMAL", {
        value: input,
        reason:
          "Only safe integers are accepted as numbers. Pass decimal values as strings.",
      });
    }

    return String(input);
  }

  const trimmed = input.trim();

  if (trimmed.length === 0) {
    throw new NumeratorError("INVALID_DECIMAL", { value: input });
  }

  return trimmed;
}

function isDecimalValue(value: DecimalInput): value is DecimalValue {
  return (
    typeof value === "object" && value !== null && value.kind === "decimal"
  );
}
