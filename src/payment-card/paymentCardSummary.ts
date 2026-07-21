import {
  formatPaymentCardExpiry,
  validatePaymentCardExpiry,
} from "./paymentCardExpiry";
import type {
  PaymentCardAccessibilityLabelOptions,
  PaymentCardSummary,
  PaymentCardSummaryFormatOptions,
  PaymentCardSummaryInput,
} from "./paymentCardTypes";
import { NumeratorError } from "../core/errors/NumeratorError";
import type { NumeratorResult } from "../core/value/safeConstructors";

const VALID_FUNDING = new Set(["credit", "debit", "prepaid", "unknown"]);
const VALID_WALLETS = new Set(["apple-pay", "google-pay", "other"]);

export function paymentCardSummary(
  input: PaymentCardSummaryInput,
): PaymentCardSummary {
  if (typeof input !== "object" || input === null) {
    throw invalidSummary("type");
  }

  if (!/^\d{4}$/.test(input.last4)) {
    throw invalidSummary("last4");
  }

  const brand = normalizeOptionalLabel(input.brand, "brand");
  const hasMonth = input.expiryMonth !== undefined;
  const hasYear = input.expiryYear !== undefined;

  if (hasMonth !== hasYear) {
    throw invalidSummary("expiryPair");
  }

  const expiry =
    hasMonth && hasYear
      ? validatePaymentCardExpiry({
          expiryMonth: input.expiryMonth!,
          expiryYear: input.expiryYear!,
        })
      : null;

  if (input.funding !== undefined && !VALID_FUNDING.has(input.funding)) {
    throw invalidSummary("funding");
  }

  if (input.wallet !== undefined && !VALID_WALLETS.has(input.wallet)) {
    throw invalidSummary("wallet");
  }

  return Object.freeze({
    kind: "payment-card-summary" as const,
    ...(brand === undefined ? {} : { brand }),
    last4: input.last4,
    ...(expiry === null
      ? {}
      : {
          expiryMonth: expiry.expiryMonth,
          expiryYear: expiry.expiryYear,
        }),
    ...(input.funding === undefined ? {} : { funding: input.funding }),
    ...(input.wallet === undefined ? {} : { wallet: input.wallet }),
  });
}

export function safePaymentCardSummary(
  input: PaymentCardSummaryInput,
): NumeratorResult<PaymentCardSummary> {
  try {
    return Object.freeze({
      ok: true as const,
      value: paymentCardSummary(input),
    });
  } catch (error) {
    return Object.freeze({
      ok: false as const,
      error:
        error instanceof NumeratorError ? error : invalidSummary("unexpected"),
    });
  }
}

export function formatPaymentCardSummary(
  input: PaymentCardSummaryInput | PaymentCardSummary,
  options: PaymentCardSummaryFormatOptions = {},
): string {
  const summary = paymentCardSummary(input);
  const brand = summary.brand ?? options.fallbackBrand ?? "Card";
  const maskCharacter = validateMaskCharacter(options.maskCharacter ?? "•");
  const maskedNumber = `${maskCharacter.repeat(4)} ${summary.last4}`;
  const isolatedNumber =
    options.bidiIsolation === false
      ? maskedNumber
      : `\u2066${maskedNumber}\u2069`;

  return `${brand} ${isolatedNumber}`;
}

export function formatPaymentCardSummaryExpiry(
  input: PaymentCardSummaryInput | PaymentCardSummary,
): string {
  const summary = paymentCardSummary(input);

  if (summary.expiryMonth === undefined || summary.expiryYear === undefined) {
    throw invalidSummary("expiryMissing");
  }

  return formatPaymentCardExpiry({
    expiryMonth: summary.expiryMonth,
    expiryYear: summary.expiryYear,
  });
}

export function formatPaymentCardAccessibilityLabel(
  input: PaymentCardSummaryInput | PaymentCardSummary,
  options: PaymentCardAccessibilityLabelOptions = {},
): string {
  const summary = paymentCardSummary(input);
  const brand = summary.brand ?? options.fallbackBrand ?? "Card";
  const endingIn = options.endingInLabel ?? "ending in";
  const digits =
    options.separateDigits === false
      ? summary.last4
      : Array.from(summary.last4).join(" ");

  return `${brand}, ${endingIn} ${digits}`;
}

function normalizeOptionalLabel(
  value: string | undefined,
  reason: string,
): string | undefined {
  if (value === undefined) {
    return undefined;
  }

  if (typeof value !== "string" || value.trim().length === 0) {
    throw invalidSummary(reason);
  }

  return value.trim();
}

function validateMaskCharacter(character: string): string {
  if (
    typeof character !== "string" ||
    Array.from(character).length !== 1 ||
    /[\d\s]/.test(character)
  ) {
    throw invalidSummary("maskCharacter");
  }

  return character;
}

function invalidSummary(reason: string): NumeratorError {
  return new NumeratorError("INVALID_PAYMENT_CARD_SUMMARY", { reason });
}
