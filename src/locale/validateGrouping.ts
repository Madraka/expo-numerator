import type { GroupingStrategy, LocaleSymbols } from "./localeRegistry";
import { getLocaleSymbols } from "./resolveLocale";

export type ValidateGroupingOptions = {
  locale?: string;
  symbols?: LocaleSymbols;
};

export function validateGrouping(
  text: string,
  options: ValidateGroupingOptions = {},
): boolean {
  const symbols = options.symbols ?? getLocaleSymbols(options.locale);
  const unsigned = stripSign(text, symbols);
  const integerPart = unsigned.split(symbols.decimal)[0] ?? "";

  if (integerPart.length === 0) {
    return false;
  }

  if (!integerPart.includes(symbols.group)) {
    return true;
  }

  return validateGroupedInteger(integerPart, symbols.grouping);
}

// ASCII and Unicode minus/plus variants are accepted alongside the locale's
// own signs, matching what the parsers accept.
const SIGN_TOKENS = ["-", "\u2212", "\u2010", "+"];

function stripSign(text: string, symbols: LocaleSymbols): string {
  const sign = [symbols.minusSign, symbols.plusSign, ...SIGN_TOKENS].find(
    (candidate) => candidate.length > 0 && text.startsWith(candidate),
  );

  return sign === undefined ? text : text.slice(sign.length);
}

function validateGroupedInteger(
  integerPart: string,
  grouping: GroupingStrategy,
): boolean {
  const groups = integerPart.split(grouping.separator);

  if (groups.length < 2 || groups.some((group) => group.length === 0)) {
    return false;
  }

  const lastGroup = groups[groups.length - 1]!;

  if (lastGroup.length !== grouping.primary) {
    return false;
  }

  const secondarySize = grouping.secondary ?? grouping.primary;
  const middleGroups = groups.slice(1, -1);

  if (middleGroups.some((group) => group.length !== secondarySize)) {
    return false;
  }

  const firstGroup = groups[0]!;
  return firstGroup.length >= 1 && firstGroup.length <= secondarySize;
}
