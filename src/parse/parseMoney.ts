import { parseLocalizedDecimal } from "./parseLocalizedDecimal";
import type { MoneyParseOptions } from "./parseOptions";
import { NumeratorError } from "../core/errors/NumeratorError";
import type { MoneyValue } from "../core/value/types";
import { normalizeDigits } from "../locale/normalizeDigits";
import { getLocaleSymbols } from "../locale/resolveLocale";
import {
  getCurrencyMeta,
  getRegisteredCurrencies,
} from "../money/currencyRegistry";
import { money } from "../money/money";

const SURROUNDING_ACCOUNTING_PATTERN = /^\((.*)\)$/;
// Bidi controls emitted by Intl / CLDR currency patterns for RTL locales.
const BIDI_MARK_PATTERN = /[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
const EDGE_SPACE_PATTERN = /^[\s\u00a0\u202f]+|[\s\u00a0\u202f]+$/g;
const MINUS_SIGNS = ["-", "\u2212", "\u2010"];

export function parseMoney(
  text: string,
  options: MoneyParseOptions,
): MoneyValue {
  if (!options || options.currency === undefined || options.currency === null) {
    throw new NumeratorError("INVALID_CURRENCY", { currency: undefined });
  }

  const meta = getCurrencyMeta(options.currency);
  const normalized = trimEdges(
    normalizeDigits(text).replace(BIDI_MARK_PATTERN, ""),
  );
  const { negative: accountingNegative, inner } = unwrapAccounting(normalized);
  const minusSigns = getMinusSigns(options.locale);
  const { negative, numericText } = stripCurrencyAffix(
    trimEdges(inner),
    meta,
    minusSigns,
  );

  assertNoOtherCurrency(numericText, meta.code);

  const parsed = parseLocalizedDecimal(numericText, options);
  // The sign was already consumed around the currency marker; apply it to the
  // unsigned amount instead of re-encoding it in a locale-specific minus form.
  const isNegative = accountingNegative !== negative;
  const amount =
    isNegative && parsed.sign !== 0
      ? parsed.value.startsWith("-")
        ? parsed.value.slice(1)
        : `-${parsed.value}`
      : parsed.value;

  return money(amount, meta.code);
}

function trimEdges(text: string): string {
  return text.replace(EDGE_SPACE_PATTERN, "");
}

function getMinusSigns(locale: string | undefined): string[] {
  try {
    const localeMinus = getLocaleSymbols({ locale }).minusSign.replace(
      BIDI_MARK_PATTERN,
      "",
    );
    return [...new Set([localeMinus, ...MINUS_SIGNS])].filter(Boolean);
  } catch {
    return MINUS_SIGNS;
  }
}

function unwrapAccounting(text: string): { negative: boolean; inner: string } {
  const match = SURROUNDING_ACCOUNTING_PATTERN.exec(text);

  if (!match) {
    return { negative: false, inner: text };
  }

  return { negative: true, inner: match[1]! };
}

/**
 * Accepts at most one marker of the target currency (symbol, code or name),
 * and only as a prefix or suffix of the amount, with the sign before or after
 * it: "-$5", "$-5", "-USD 1,234.50", "1.234,50 €". Markers elsewhere ("$1$2",
 * "1USD000") are left in place so the decimal parser rejects the text.
 */
function stripCurrencyAffix(
  text: string,
  meta: ReturnType<typeof getCurrencyMeta>,
  minusSigns: readonly string[],
): { negative: boolean; numericText: string } {
  let rest = text;
  let negative = false;

  const takeSign = () => {
    const sign = minusSigns.find((candidate) => rest.startsWith(candidate));

    if (sign !== undefined && !negative) {
      negative = true;
      rest = trimEdges(rest.slice(sign.length));
      return;
    }

    if (rest.startsWith("+")) {
      rest = trimEdges(rest.slice(1));
    }
  };

  takeSign();

  const markers = getCurrencyMarkers(meta);
  const prefix = markers.find((marker) => startsWithMarker(rest, marker));

  if (prefix !== undefined) {
    rest = trimEdges(rest.slice(prefix.length));
    takeSign();
  } else {
    const suffix = markers.find((marker) => endsWithMarker(rest, marker));

    if (suffix !== undefined) {
      rest = trimEdges(rest.slice(0, rest.length - suffix.length));
    }
  }

  return { negative, numericText: rest };
}

function startsWithMarker(text: string, marker: string): boolean {
  if (!text.toUpperCase().startsWith(marker.toUpperCase())) {
    return false;
  }

  // Alphabetic markers need a boundary: "USD5" is fine, "USDX5" is not.
  return !/[a-z]$/i.test(marker) || !/^[a-z]/i.test(text.slice(marker.length));
}

function endsWithMarker(text: string, marker: string): boolean {
  if (!text.toUpperCase().endsWith(marker.toUpperCase())) {
    return false;
  }

  return (
    !/^[a-z]/i.test(marker) ||
    !/[a-z]$/i.test(text.slice(0, text.length - marker.length))
  );
}

/**
 * After the target currency's own marker is removed, any remaining currency
 * code or unique symbol means the text names a different currency. Checking
 * only the remainder avoids matching ZAR's "R" inside "EUR" or "Rupee".
 */
function assertNoOtherCurrency(text: string, targetCode: string): void {
  const upper = text.toUpperCase();

  for (const currency of getRegisteredCurrencies()) {
    if (
      currency.code !== targetCode &&
      containsCurrencyCode(upper, currency.code)
    ) {
      throw new NumeratorError("INVALID_CURRENCY", {
        currency: targetCode,
        detectedCurrency: currency.code,
      });
    }
  }

  for (const detectedCurrency of getDetectedCurrencySymbolCodes(text)) {
    if (detectedCurrency !== targetCode) {
      throw new NumeratorError("INVALID_CURRENCY", {
        currency: targetCode,
        detectedCurrency,
      });
    }
  }
}

function getCurrencyMarkers(
  meta: ReturnType<typeof getCurrencyMeta>,
): string[] {
  return [meta.symbol, meta.code, meta.name]
    .filter((marker): marker is string => Boolean(marker))
    .sort((a, b) => b.length - a.length);
}

function getUniqueCurrencySymbols(): Set<string> {
  const counts = new Map<string, number>();

  for (const currency of getRegisteredCurrencies()) {
    if (currency.symbol) {
      counts.set(currency.symbol, (counts.get(currency.symbol) ?? 0) + 1);
    }
  }

  return new Set(
    [...counts.entries()]
      .filter(([, count]) => count === 1)
      .map(([symbol]) => symbol),
  );
}

function getDetectedCurrencySymbolCodes(text: string): string[] {
  const uniqueSymbols = getUniqueCurrencySymbols();
  const symbols = getRegisteredCurrencies()
    .flatMap((currency) =>
      currency.symbol && uniqueSymbols.has(currency.symbol)
        ? [{ code: currency.code, symbol: currency.symbol }]
        : [],
    )
    .sort((a, b) => b.symbol.length - a.symbol.length);
  const occupiedRanges: { start: number; end: number }[] = [];
  const detectedCodes = new Set<string>();

  for (const currency of symbols) {
    let start = text.indexOf(currency.symbol);

    while (start !== -1) {
      const end = start + currency.symbol.length;

      if (!isOverlappingRange(start, end, occupiedRanges)) {
        occupiedRanges.push({ start, end });
        detectedCodes.add(currency.code);
      }

      start = text.indexOf(currency.symbol, end);
    }
  }

  return [...detectedCodes];
}

function isOverlappingRange(
  start: number,
  end: number,
  ranges: { start: number; end: number }[],
): boolean {
  return ranges.some((range) => start < range.end && end > range.start);
}

function containsCurrencyCode(text: string, code: string): boolean {
  const pattern = new RegExp(`(^|[^A-Z])${escapeRegExp(code)}([^A-Z]|$)`);
  return pattern.test(text);
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
