import { formatDecimalString, getSignPrefix } from "./formatDecimalString";
import type { MoneyFormatOptions } from "./formatOptions";
import type { MoneyValue } from "../core/value/types";
import { getLocaleSymbols } from "../locale/resolveLocale";
import { getCurrencyMeta } from "../money/currencyRegistry";
import { roundDecimal } from "../rounding/roundDecimal";

export function formatMoney(
  value: MoneyValue,
  options: MoneyFormatOptions = {},
): string {
  const meta = getCurrencyMeta(value.currency);
  const display = options.currencyDisplay ?? "symbol";
  // Currency digits are defaults: an explicit minimum widens the maximum and
  // an explicit maximum narrows the minimum (Intl currency semantics).
  const maximumFractionDigits =
    options.maximumFractionDigits ??
    Math.max(meta.minorUnit, options.minimumFractionDigits ?? 0);
  const minimumFractionDigits =
    options.minimumFractionDigits ??
    Math.min(meta.minorUnit, maximumFractionDigits);
  const formatted = formatDecimalString(value.amount, {
    ...options,
    minimumFractionDigits,
    maximumFractionDigits,
    signDisplay: "never",
  });
  // The sign comes from the rounded amount: -0.004 USD displays as $0.00.
  const sign = roundDecimal(value.amount, {
    roundingMode: options.roundingMode,
    scale: maximumFractionDigits,
  }).sign;
  const symbols = getLocaleSymbols({ locale: options.locale });
  const currency = getCurrencyDisplay(meta, display);

  if (
    sign === -1 &&
    options.currencySign === "accounting" &&
    options.signDisplay !== "never" &&
    symbols.accountingParentheses !== false
  ) {
    return `(${applyCurrencyPattern(formatted, currency, symbols.currencyPattern)})`;
  }

  const signPrefix = getSignPrefix(sign, options.signDisplay, symbols);

  // nl-NL: "€ -7,00". The sign sits between a prefix currency and the digits.
  if (
    symbols.currencySignPosition === "afterCurrency" &&
    symbols.currencyPattern.prefix.includes("{currency}")
  ) {
    return applyCurrencyPattern(
      `${signPrefix}${formatted}`,
      currency,
      symbols.currencyPattern,
    );
  }

  return `${signPrefix}${applyCurrencyPattern(formatted, currency, symbols.currencyPattern)}`;
}

function getCurrencyDisplay(
  meta: ReturnType<typeof getCurrencyMeta>,
  display: NonNullable<MoneyFormatOptions["currencyDisplay"]>,
): string {
  if (display === "code") {
    return meta.code;
  }

  if (display === "name") {
    return meta.name ?? meta.code;
  }

  return meta.symbol ?? meta.code;
}

function applyCurrencyPattern(
  formatted: string,
  currency: string,
  pattern: { readonly prefix: string; readonly suffix: string },
): string {
  let prefix = pattern.prefix.replace(/\{currency\}/g, currency);
  let suffix = pattern.suffix.replace(/\{currency\}/g, currency);

  // CLDR currency spacing: a currency that touches the digits gets a no-break
  // space unless its touching character is a symbol ("$5.00", "US$5.00",
  // but "USD\u00a05.00", "AED\u00a05.00" and "5,00\u00a0EUR").
  if (
    pattern.prefix.endsWith("{currency}") &&
    !isSymbolOrSpace(currency.slice(-1))
  ) {
    prefix = `${prefix}\u00a0`;
  }

  if (
    pattern.suffix.startsWith("{currency}") &&
    !isSymbolOrSpace(currency.slice(0, 1))
  ) {
    suffix = `\u00a0${suffix}`;
  }

  return `${prefix}${formatted}${suffix}`;
}

let symbolOrSpacePattern: RegExp | undefined;

function createSymbolOrSpacePattern(): RegExp {
  try {
    return new RegExp("^[\\p{S}\\p{Z}\\s]$", "u");
  } catch {
    // Engines without Unicode property escapes: currency signs and common
    // ASCII/Latin-1 symbols.
    return /^[\s$+<=>^`|~\u00a2-\u00a9\u00ac\u00ae-\u00b1\u00b4\u00d7\u00f7\u20a0-\u20cf]$/;
  }
}

function isSymbolOrSpace(character: string): boolean {
  symbolOrSpacePattern ??= createSymbolOrSpacePattern();
  return character.length === 0 || symbolOrSpacePattern.test(character);
}
