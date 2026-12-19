import {
  formatMoney,
  formatNumber,
  formatPercent,
  getCurrencyMeta,
  getRegisteredLocaleCodes,
  money,
  percent,
  roundDecimal,
} from "../../index";

/**
 * `Intl.NumberFormat` parity for the options whose semantics are meant to
 * match. Samples stay well inside the float-safe range so Intl sees the same
 * value the string engine does.
 */

const SAMPLES = [
  "0",
  "7",
  "-7",
  "0.5",
  "-0.125",
  "12.345",
  "999.995",
  "1234.5",
  "-98765.4321",
  "1000000",
  "123456789.25",
] as const;

// Without maximumFractionDigits the string engine keeps the input scale
// instead of Intl's default of 3 (0 for percent), so every non-compact case
// states it explicitly.
const NUMBER_OPTIONS: readonly Intl.NumberFormatOptions[] = [
  { maximumFractionDigits: 3 },
  { maximumFractionDigits: 0 },
  { minimumFractionDigits: 2, maximumFractionDigits: 2 },
  { maximumFractionDigits: 4, useGrouping: false },
  { maximumFractionDigits: 2, signDisplay: "always" },
  { maximumFractionDigits: 1, signDisplay: "exceptZero" },
  { maximumFractionDigits: 3, signDisplay: "never" },
  { minimumFractionDigits: 1, maximumFractionDigits: 3, useGrouping: "min2" },
  { notation: "compact" },
  { notation: "compact", compactDisplay: "long" },
];

const MONEY_CURRENCIES = [
  "USD",
  "EUR",
  "TRY",
  "JPY",
  "GBP",
  "INR",
  "KWD",
  "CHF",
];

const MONEY_OPTIONS: readonly Intl.NumberFormatOptions[] = [
  {},
  { signDisplay: "always" },
  { signDisplay: "exceptZero" },
  { currencySign: "accounting" },
  { minimumFractionDigits: 0, maximumFractionDigits: 0 },
];

/**
 * Known differences, listed exactly so a fix has to remove its entry:
 * - CLDR-lite compact long patterns miss the fr/it thousands forms and the
 *   ru "few" plural (#58, #52).
 */
const KNOWN_GAPS = new Set([
  'fr-FR {"notation":"compact","compactDisplay":"long"} 999.995',
  'fr-FR {"notation":"compact","compactDisplay":"long"} 1234.5',
  'it-IT {"notation":"compact","compactDisplay":"long"} 999.995',
  'it-IT {"notation":"compact","compactDisplay":"long"} 1234.5',
  'ru-RU {"notation":"compact","compactDisplay":"long"} 123456789.25',
]);

/**
 * Accounting patterns that are not a parenthesized standard pattern:
 * - ICU's en-IN accounting pattern drops Indian grouping (the library keeps
 *   "10,00,000");
 * - fa-IR accounting adds a space after the symbol and moves the LRM outside
 *   the parentheses (#58).
 */
function isKnownAccountingGap(
  locale: string,
  options: Intl.NumberFormatOptions,
  sample: string,
): boolean {
  if (options.currencySign !== "accounting") {
    return false;
  }

  return (
    locale === "fa-IR" ||
    (locale === "en-IN" && Math.abs(Number(sample)) >= 1_000_000)
  );
}

/**
 * The string engine collapses negative zero ("-0.001" at 0 digits is "0");
 * Intl keeps "-0". Intl gets a plain zero when the rounded value is zero.
 */
function toIntlNumber(
  sample: string,
  fractionDigits: number | undefined,
): number {
  const value = Number(sample);

  if (fractionDigits === undefined) {
    return value;
  }

  return Number(roundDecimal(sample, { scale: fractionDigits }).value) === 0
    ? 0
    : value;
}

type Mismatch = {
  readonly input: string;
  readonly actual: string;
  readonly intl: string;
};

describe("Intl.NumberFormat parity", () => {
  const locales = getRegisteredLocaleCodes();

  it("formats numbers like Intl for every registered locale", () => {
    const mismatches: Mismatch[] = [];

    for (const locale of locales) {
      for (const options of NUMBER_OPTIONS) {
        const intl = new Intl.NumberFormat(locale, options);

        for (const sample of SAMPLES) {
          const actual = formatNumber(sample, { ...options, locale } as never);
          const expected = intl.format(
            options.notation === "compact"
              ? Number(sample)
              : toIntlNumber(sample, options.maximumFractionDigits),
          );

          const input = `${locale} ${JSON.stringify(options)} ${sample}`;

          if (actual !== expected && !KNOWN_GAPS.has(input)) {
            mismatches.push({ actual, input, intl: expected });
          }
        }
      }
    }

    expect(mismatches.slice(0, 400)).toEqual([]);
  });

  it("formats percents like Intl for every registered locale", () => {
    const mismatches: Mismatch[] = [];

    for (const locale of locales) {
      for (const options of NUMBER_OPTIONS.filter(
        (entry) => entry.notation === undefined,
      )) {
        const intl = new Intl.NumberFormat(locale, {
          ...options,
          style: "percent",
        });

        for (const sample of SAMPLES) {
          const actual = formatPercent(percent(sample), {
            ...options,
            locale,
          } as never);
          const digits = options.maximumFractionDigits!;
          const expected = intl.format(
            Number(roundDecimal(sample, { scale: digits + 2 }).value) === 0
              ? 0
              : Number(sample),
          );

          if (actual !== expected) {
            mismatches.push({
              actual,
              input: `${locale} ${JSON.stringify(options)} ${sample}`,
              intl: expected,
            });
          }
        }
      }
    }

    expect(mismatches.slice(0, 400)).toEqual([]);
  });

  it("formats money like Intl for every registered locale", () => {
    const mismatches: Mismatch[] = [];
    let symbolCases = 0;

    for (const locale of locales) {
      for (const currency of MONEY_CURRENCIES) {
        // Currency symbols are one registry value per currency, while CLDR
        // symbols vary by locale ("$US" in fr-FR, #58). Symbol output is
        // compared only where both agree; code output is compared everywhere.
        const intlSymbol = new Intl.NumberFormat(locale, {
          currency,
          style: "currency",
        })
          .formatToParts(1)
          .find((part) => part.type === "currency")?.value;
        const meta = getCurrencyMeta(currency);
        const displays: ("code" | "symbol")[] =
          intlSymbol === (meta.symbol ?? meta.code)
            ? ["code", "symbol"]
            : ["code"];

        for (const currencyDisplay of displays) {
          symbolCases += currencyDisplay === "symbol" ? 1 : 0;

          for (const options of MONEY_OPTIONS) {
            const intl = new Intl.NumberFormat(locale, {
              ...options,
              currency,
              currencyDisplay,
              style: "currency",
            });

            for (const sample of SAMPLES) {
              const input = `${locale} ${currency} ${currencyDisplay} ${JSON.stringify(options)} ${sample}`;
              const actual = formatMoney(money(sample, currency), {
                ...options,
                currencyDisplay,
                locale,
              } as never);
              const expected = intl.format(
                toIntlNumber(
                  sample,
                  intl.resolvedOptions().maximumFractionDigits,
                ),
              );

              if (
                actual !== expected &&
                !isKnownAccountingGap(locale, options, sample)
              ) {
                mismatches.push({ actual, input, intl: expected });
              }
            }
          }
        }
      }
    }

    expect(symbolCases).toBeGreaterThan(40);
    expect(mismatches.slice(0, 400)).toEqual([]);
  });
});
