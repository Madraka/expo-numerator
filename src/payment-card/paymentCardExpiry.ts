import type {
  PaymentCardExpiry,
  PaymentCardExpiryCheckOptions,
  PaymentCardExpiryFormatOptions,
} from "./paymentCardTypes";
import { NumeratorError } from "../core/errors/NumeratorError";

export function formatPaymentCardExpiry(
  expiry: PaymentCardExpiry,
  options: PaymentCardExpiryFormatOptions = {},
): string {
  const value = validatePaymentCardExpiry(expiry);
  const year =
    (options.yearFormat ?? "2-digit") === "4-digit"
      ? String(value.expiryYear)
      : String(value.expiryYear).slice(-2);

  return `${String(value.expiryMonth).padStart(2, "0")}/${year}`;
}

export function isPaymentCardExpired(
  expiry: PaymentCardExpiry,
  options: PaymentCardExpiryCheckOptions,
): boolean {
  const value = validatePaymentCardExpiry(expiry);
  const asOf = options.asOf;

  if (!(asOf instanceof Date) || Number.isNaN(asOf.getTime())) {
    throw invalidExpiry("asOf");
  }

  const currentYear = asOf.getFullYear();
  const currentMonth = asOf.getMonth() + 1;

  return (
    value.expiryYear < currentYear ||
    (value.expiryYear === currentYear && value.expiryMonth < currentMonth)
  );
}

export function validatePaymentCardExpiry(
  expiry: PaymentCardExpiry,
): PaymentCardExpiry {
  if (
    !Number.isInteger(expiry.expiryMonth) ||
    expiry.expiryMonth < 1 ||
    expiry.expiryMonth > 12
  ) {
    throw invalidExpiry("month");
  }

  if (
    !Number.isInteger(expiry.expiryYear) ||
    expiry.expiryYear < 2000 ||
    expiry.expiryYear > 9999
  ) {
    throw invalidExpiry("year");
  }

  return Object.freeze({
    expiryMonth: expiry.expiryMonth,
    expiryYear: expiry.expiryYear,
  });
}

export function parsePaymentCardExpiryDigits(
  digits: string,
): PaymentCardExpiry | null {
  if (!/^\d{4}$/.test(digits)) {
    return null;
  }

  const expiryMonth = Number(digits.slice(0, 2));
  const expiryYear = 2000 + Number(digits.slice(2));

  if (expiryMonth < 1 || expiryMonth > 12) {
    return null;
  }

  return Object.freeze({ expiryMonth, expiryYear });
}

function invalidExpiry(reason: string): NumeratorError {
  return new NumeratorError("INVALID_PAYMENT_CARD_EXPIRY", { reason });
}
