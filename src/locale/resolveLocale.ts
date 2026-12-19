import {
  getRegisteredLocaleCodes,
  getRegisteredLocaleSymbols,
  type LocaleSymbols,
} from "./localeRegistry";
import { NumeratorError } from "../core/errors/NumeratorError";

export const DEFAULT_LOCALE = "en-US";

export type ResolveLocaleOptions = {
  locale?: string | null;
  fallbackLocale?: string;
};

/**
 * Symbols derived at runtime from `Intl.NumberFormat` for locales that are not
 * registered and whose separators differ from every registered locale of the
 * same language (for example pl-PL, es-MX, de-CH).
 */
const derivedLocaleSymbols = new Map<string, LocaleSymbols>();

export function resolveLocale(options: ResolveLocaleOptions = {}): string {
  const requested = options.locale ?? options.fallbackLocale ?? DEFAULT_LOCALE;
  const canonical = canonicalizeLocale(requested);

  if (
    getRegisteredLocaleSymbols(canonical) ||
    derivedLocaleSymbols.has(canonical)
  ) {
    return canonical;
  }

  const language = canonical.split("-")[0];
  const languageMatches = getRegisteredLocaleCodes().filter(
    (code) => code.split("-")[0] === language,
  );
  const intlSeparators = getIntlSeparators(canonical);

  if (intlSeparators === null) {
    // Without platform Intl data for the locale, keep the documented
    // language-then-fallback resolution.
    if (languageMatches[0] !== undefined) {
      return languageMatches[0];
    }
  } else {
    // Never resolve to a locale whose separators differ: "1,500" in pl-PL is
    // 1.5, so silently using en-US rules would parse it as 1500.
    const compatibleMatch = languageMatches.find((code) =>
      separatorsMatch(getRegisteredLocaleSymbols(code)!, intlSeparators),
    );

    if (compatibleMatch !== undefined) {
      return compatibleMatch;
    }

    const base =
      getRegisteredLocaleSymbols(languageMatches[0] ?? "") ??
      getRegisteredLocaleSymbols(DEFAULT_LOCALE)!;

    derivedLocaleSymbols.set(
      canonical,
      deriveLocaleSymbols(canonical, intlSeparators, base, language),
    );

    return canonical;
  }

  const fallback = canonicalizeLocale(options.fallbackLocale ?? DEFAULT_LOCALE);

  if (getRegisteredLocaleSymbols(fallback)) {
    return fallback;
  }

  throw new NumeratorError("INVALID_LOCALE", {
    locale: requested,
    fallbackLocale: options.fallbackLocale,
  });
}

export function getLocaleSymbols(
  options: string | ResolveLocaleOptions = {},
): LocaleSymbols {
  const locale =
    typeof options === "string"
      ? resolveLocale({ locale: options })
      : resolveLocale(options);
  const symbols =
    getRegisteredLocaleSymbols(locale) ?? derivedLocaleSymbols.get(locale);

  if (!symbols) {
    throw new NumeratorError("INVALID_LOCALE", { locale });
  }

  return symbols;
}

type AffixPattern = { readonly prefix: string; readonly suffix: string };

type IntlSeparators = {
  readonly decimal: string;
  readonly group: string;
  readonly minusSign: string;
  readonly plusSign: string;
  readonly primary: number;
  readonly secondary?: number;
  readonly currencyPattern?: AffixPattern;
  readonly percentPattern?: AffixPattern;
  readonly minimumGroupingDigits: number;
  readonly signBidiMark?: string;
  readonly accountingParentheses: boolean;
  readonly currencySignPosition: "beforeCurrency" | "afterCurrency";
};

const SPACE_LIKE = /[\s\u00a0\u202f]/g;

function getIntlSeparators(locale: string): IntlSeparators | null {
  try {
    if (
      typeof Intl === "undefined" ||
      typeof Intl.NumberFormat !== "function" ||
      Intl.NumberFormat.supportedLocalesOf([locale]).length === 0
    ) {
      return null;
    }

    const formatter = new Intl.NumberFormat(locale, {
      maximumFractionDigits: 1,
      minimumFractionDigits: 1,
      useGrouping: true,
    });

    if (typeof formatter.formatToParts !== "function") {
      return null;
    }

    const parts = formatter.formatToParts(-12345678.5);
    const integers = parts
      .filter((part) => part.type === "integer")
      .map((part) => part.value.length);
    const decimal = parts.find((part) => part.type === "decimal")?.value;
    const group = parts.find((part) => part.type === "group")?.value;
    const minusIndex = parts.findIndex((part) => part.type === "minusSign");
    const minusSign = parts[minusIndex]?.value ?? "-";
    const beforeMinus = minusIndex > 0 ? parts[minusIndex - 1] : undefined;
    const signBidiMark =
      beforeMinus?.type === "literal" &&
      /^[\u061c\u200e\u200f]+$/.test(beforeMinus.value)
        ? beforeMinus.value
        : undefined;
    const plusSign =
      new Intl.NumberFormat(locale, {
        signDisplay: "always",
      } as Intl.NumberFormatOptions)
        .formatToParts(1)
        .find((part) => part.type === "plusSign")?.value ?? "+";

    if (decimal === undefined || group === undefined || integers.length < 2) {
      return null;
    }

    const primary = integers[integers.length - 1]!;
    const secondary =
      integers.length > 2 && integers[integers.length - 2] !== primary
        ? integers[integers.length - 2]
        : undefined;

    return {
      decimal,
      group,
      minusSign,
      plusSign,
      primary,
      secondary,
      signBidiMark,
      accountingParentheses: usesAccountingParentheses(locale),
      currencySignPosition: getCurrencySignPosition(locale),
      currencyPattern: getIntlAffixPattern(
        new Intl.NumberFormat(locale, { currency: "EUR", style: "currency" }),
        "currency",
        "{currency}",
      ),
      percentPattern: getIntlAffixPattern(
        new Intl.NumberFormat(locale, { style: "percent" }),
        "percentSign",
        null,
      ),
      minimumGroupingDigits: new Intl.NumberFormat(locale)
        .formatToParts(Number(`1${"0".repeat(primary)}`))
        .some((part) => part.type === "group")
        ? 1
        : 2,
    };
  } catch {
    return null;
  }
}

function getCurrencySignPosition(
  locale: string,
): "beforeCurrency" | "afterCurrency" {
  const types = new Intl.NumberFormat(locale, {
    currency: "EUR",
    style: "currency",
  })
    .formatToParts(-1)
    .map((part) => part.type);
  const currency = types.indexOf("currency");
  const minus = types.indexOf("minusSign");

  return currency >= 0 &&
    minus > currency &&
    currency < types.indexOf("integer")
    ? "afterCurrency"
    : "beforeCurrency";
}

function usesAccountingParentheses(locale: string): boolean {
  try {
    return new Intl.NumberFormat(locale, {
      currency: "USD",
      currencySign: "accounting",
      style: "currency",
    } as Intl.NumberFormatOptions)
      .formatToParts(-1)
      .every((part) => part.type !== "minusSign");
  } catch {
    return true;
  }
}

/**
 * Reads where the currency or percent sign sits around a positive number,
 * including the literal spacing, e.g. pl-PL currency `{ prefix: "", suffix:
 * " {currency}" }`.
 */
function getIntlAffixPattern(
  formatter: Intl.NumberFormat,
  markerType: "currency" | "percentSign",
  placeholder: string | null,
): AffixPattern | undefined {
  const parts = formatter.formatToParts(1);
  const numberIndex = parts.findIndex((part) => part.type === "integer");
  const markerIndex = parts.findIndex((part) => part.type === markerType);

  if (numberIndex < 0 || markerIndex < 0) {
    return undefined;
  }

  const marker = placeholder ?? parts[markerIndex]!.value;
  const affix = (from: number, to: number) =>
    parts
      .slice(from, to)
      .map((part) =>
        part.type === markerType
          ? marker
          : part.type === "literal"
            ? part.value
            : "",
      )
      .join("");

  return markerIndex < numberIndex
    ? { prefix: affix(0, numberIndex), suffix: "" }
    : {
        prefix: "",
        suffix: affix(
          parts.findIndex(
            (part, index) =>
              index > numberIndex &&
              (part.type === "literal" || part.type === markerType),
          ),
          parts.length,
        ),
      };
}

function separatorsMatch(
  symbols: LocaleSymbols,
  separators: IntlSeparators,
): boolean {
  return (
    symbols.decimal === separators.decimal &&
    symbols.group.replace(SPACE_LIKE, " ") ===
      separators.group.replace(SPACE_LIKE, " ") &&
    symbols.grouping.primary === separators.primary &&
    (symbols.grouping.secondary ?? symbols.grouping.primary) ===
      (separators.secondary ?? separators.primary)
  );
}

function deriveLocaleSymbols(
  locale: string,
  separators: IntlSeparators,
  base: LocaleSymbols,
  language: string | undefined,
): LocaleSymbols {
  const sameLanguage = base.locale.split("-")[0] === language;

  return Object.freeze({
    ...base,
    locale,
    decimal: separators.decimal,
    group: separators.group,
    minusSign: separators.minusSign,
    plusSign: separators.plusSign,
    grouping: Object.freeze({
      primary: separators.primary,
      ...(separators.secondary === undefined
        ? {}
        : { secondary: separators.secondary }),
      separator: separators.group,
    }),
    currencyPattern: Object.freeze(
      separators.currencyPattern ?? base.currencyPattern,
    ),
    percentPattern: Object.freeze(
      separators.percentPattern ?? base.percentPattern,
    ),
    // Compact words are language-specific; do not borrow another language's.
    compactPatterns: sameLanguage ? base.compactPatterns : undefined,
    minimumGroupingDigits: separators.minimumGroupingDigits,
    signBidiMark: separators.signBidiMark,
    accountingParentheses: separators.accountingParentheses,
    currencySignPosition: separators.currencySignPosition,
  });
}

function canonicalizeLocale(locale: string): string {
  const trimmed = locale.trim();

  if (trimmed.length === 0) {
    throw new NumeratorError("INVALID_LOCALE", { locale });
  }

  try {
    const canonical = Intl.getCanonicalLocales(trimmed)[0];

    if (canonical === undefined) {
      throw new NumeratorError("INVALID_LOCALE", { locale });
    }

    return canonical;
  } catch {
    throw new NumeratorError("INVALID_LOCALE", { locale });
  }
}
