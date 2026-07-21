# expo-numerator-iban

## Audience

Maintainers changing IBAN normalization, registry structures, checksum
validation, masking, native input, tests, docs, or the `/iban` showcase.

## When To Use

Use this skill for `expo-numerator/iban`, the pinned SWIFT registry snapshot,
IBAN errors and public types, caret-aware IBAN entry, registry/replay gates, or
IBAN package and example-app changes.

## Architecture Rules

- Keep IBAN separate from payment-card and numeric-value domains. It is an
  alphanumeric identifier with country-specific structure, not a decimal.
- Treat the SWIFT ISO 13616 IBAN Registry as the structural source of truth.
  Pin release metadata and update country lengths, BBAN patterns, tests, docs,
  and registry checks together.
- Normalize supported Unicode decimal digits, ASCII letters, whitespace, and
  print separators without routing the identifier through JavaScript `number`.
- Validate the country code, exact country length, BBAN structure, and MOD
  97-10 checksum. Never claim that syntax proves account existence, ownership,
  reachability, balance, or transfer eligibility.
- Keep failures typed as `INVALID_IBAN` or `INVALID_IBAN_COUNTRY`. Error
  messages and details must not echo the full submitted identifier.
- Keep editable formatting in four-character groups and preserve the logical
  caret across inserted separators. Native selection stays uncontrolled except
  during the short formatter-acknowledgement window.
- Keep incomplete drafts tolerant while editing and make incomplete
  country-specific length terminal on blur or commit.
- Make masking opt-in for native entry. Restore canonical editable text on
  focus and provide separate masked/accessibility helpers for display.
- Treat masking as presentation, not encryption. Do not add persistence,
  analytics, logging, navigation state, bank lookup, or ownership checks to the
  package.
- Keep root and `expo-numerator/iban` exports, declarations, docs, example
  selectors, replay reports, bundle budgets, tarball contents, and skills
  aligned.

## Verification

```sh
npm run typecheck
npm test -- --runInBand src/__tests__/iban
npm run iban:registry
npm run input:replay
npm run api:surface
npm run showcase:contract
npm run package:smoke
```
