import { NumeratorError } from "../core/errors/NumeratorError";

export type RoundingMode =
  | "ceil"
  | "floor"
  | "expand"
  | "trunc"
  | "halfCeil"
  | "halfFloor"
  | "halfExpand"
  | "halfTrunc"
  | "halfEven";

export const DEFAULT_ROUNDING_MODE: RoundingMode = "halfExpand";

const ROUNDING_MODES: ReadonlySet<string> = new Set<RoundingMode>([
  "ceil",
  "floor",
  "expand",
  "trunc",
  "halfCeil",
  "halfFloor",
  "halfExpand",
  "halfTrunc",
  "halfEven",
]);

/**
 * Validates a rounding mode up front. Checking only when a tie is reached let
 * misspelled modes ("HALF_EVEN") round silently for every non-tie value.
 */
export function resolveRoundingMode(
  roundingMode: RoundingMode | undefined,
): RoundingMode {
  if (roundingMode === undefined) {
    return DEFAULT_ROUNDING_MODE;
  }

  if (typeof roundingMode !== "string" || !ROUNDING_MODES.has(roundingMode)) {
    throw new NumeratorError("ROUNDING_FAILED", {
      roundingMode,
      reason: `Unknown rounding mode. Use one of: ${[...ROUNDING_MODES].join(", ")}.`,
    });
  }

  return roundingMode;
}
