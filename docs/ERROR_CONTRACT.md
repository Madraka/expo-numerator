# Error Contract

`expo-numerator` exposes paired throwing and safe APIs for public value creation
and parsing.

## Throwing APIs

These APIs return a value on success and throw `NumeratorError` on validation or
parse failure:

- `decimal`, `money`, `percent`, `unit`, `phone`
- `addDecimal`, `subtractDecimal`, `multiplyDecimal`, `divideDecimal`
- `toMinorUnits`, `fromMinorUnits`
- `allocateMinorUnits`, `allocateMoney`
- `parseNumber`, `parseMoney`, `parsePercent`, `parseUnit`, `parsePhone`,
  `parse`
- `paymentCardSummary`, card-number/expiry format and validation helpers
- `parseIban`, IBAN normalization, formatting, masking, and checksum helpers

Use them when invalid input is exceptional or when a caller already has a
try/catch boundary.

## Safe APIs

These APIs never throw for expected validation or parse failures. They return a
frozen `NumeratorResult<T>`:

- `safeDecimal`, `safeMoney`, `safePercent`, `safeUnit`, `safePhone`
- `safePaymentCardSummary`
- `safeParseIban`
- `safeParseNumber`, `safeParseMoney`, `safeParsePercent`, `safeParseUnit`,
  `safeParsePhone`, `safeParse`

```ts
const result = safeParseNumber('12,34,567.89', { locale: 'en-US' });

if (result.ok) {
  result.value.value;
} else {
  result.error.code; // "INVALID_GROUPING"
}
```

## Error Codes

Every expected failure is represented by `NumeratorError` with a stable `code`.
The current public code set covers decimal validation, locale, currency and
unit and phone validation, grouping validation, percent misuse, parse failure,
unsupported notation or numbering systems, phone metadata gaps, missing Intl
features, rounding failure, arithmetic failure, range failure, and
native-module unavailability. Payment-card failures use
`INVALID_PAYMENT_CARD_NUMBER`, `INVALID_PAYMENT_CARD_EXPIRY`,
`INVALID_PAYMENT_CARD_SECURITY_CODE`, and
`INVALID_PAYMENT_CARD_SUMMARY`. IBAN failures use `INVALID_IBAN` and
`INVALID_IBAN_COUNTRY`.

Payment-card errors never echo full PAN, formatted PAN, CVC, or submitted text
in `message` or `details`. They contain only safe diagnostics such as reason or
digit count. Applications must apply the same rule to provider errors, logs,
analytics, crash reports, and error breadcrumbs.

IBAN errors do not echo the submitted account identifier. Their details are
limited to safe diagnostics such as reason, country code, actual length, and
expected length. Applications should keep full IBANs out of logs, analytics,
crash reports, and route parameters.

Safe APIs preserve original `NumeratorError` instances. Unexpected non-error
throws are normalized to `PARSE_FAILED` with diagnostic details, so public
callers still receive a typed result shape.

## Precision Rule

Neither throwing nor safe APIs silently coerce unsafe JavaScript floats.
Decimals should be passed as strings. JavaScript numbers are accepted only when
they are safe integers.
