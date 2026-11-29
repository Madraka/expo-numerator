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
  const unsigned = applyCurrencyPattern(
    formatted,
    getCurrencyDisplay(meta, display),
    symbols.currencyPattern,
    display === "code" || display === "name",
  );

  if (
    sign === -1 &&
    options.currencySign === "accounting" &&
    options.signDisplay !== "never"
  ) {
    return `(${unsigned})`;
  }

  return `${getSignPrefix(sign, options.signDisplay, symbols)}${unsigned}`;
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
  isWord: boolean,
): string {
  let prefix = pattern.prefix.replace(/\{currency\}/g, currency);
  let suffix = pattern.suffix.replace(/\{currency\}/g, currency);

  // Codes and names need a space where a symbol would touch the digits:
  // "USD 5.00" and "5,00 EUR", never "USD5.00".
  if (isWord && prefix.length > 0 && !/\s$/.test(prefix)) {
    prefix = `${prefix} `;
  }

  if (isWord && suffix.length > 0 && !/^\s/.test(suffix)) {
    suffix = ` ${suffix}`;
  }

  return `${prefix}${formatted}${suffix}`;
}
