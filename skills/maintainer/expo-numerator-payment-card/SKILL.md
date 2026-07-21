# expo-numerator-payment-card

## Audience

Maintainers changing payment-card summaries, number/expiry/CVC entry, redaction,
the `PaymentCardInput` component, payment-card replay/security gates, or the
`/payment-card` Expo showcase.

## When To Use

Use this skill for `src/payment-card`, payment-card tests and scripts,
`docs/PAYMENT_CARD_SECURITY.md`, the public `expo-numerator/payment-card`
subpath, and example-app card-entry or screen-protection work.

## Architecture Rules

- Keep this domain provider-neutral. It must not tokenize, charge, vault,
  authorize, implement 3DS, or claim PCI compliance.
- Prefer PSP-owned native fields or Drop-in components for production payment
  collection when the selected provider offers them.
- Standard callbacks and errors may expose only redacted metadata: field
  status, digit counts, committed last four/checksum, expiry metadata, and a
  consumer-supplied brand label. Never publish rolling last-four windows, and
  deduplicate semantically unchanged public state.
- Full PAN and CVC are available only through `validate()` followed by the
  explicit `readSensitiveDetails()` handle after structural completion. Do not add raw
  controlled values, default values, raw text callbacks, persistence, logging,
  analytics, or navigation-state integration.
- Keep CVC `secureTextEntry` mandatory. Keep PAN/CVC clipboard menus disabled
  by default and PAN mask-on-blur enabled by default.
- Keep entry fields single-line and Android extracted full-screen editing
  disabled. PAN/CVC iOS keyboard shortcuts must follow the same explicit
  `allowClipboardActions` opt-in as the context menu.
- Let native inputs own ordinary selection. Control selection only while an
  inserted grouping/expiry separator is waiting for native acknowledgement;
  ignore stale selection events during that short synchronization window.
- Never place full PAN or CVC in `NumeratorError.message`, `.details`, rendered
  example output, reports, logs, snapshots, or analytics payloads.
- Treat Luhn as a checksum only. It does not prove card existence, ownership,
  authorization, available funds, or provider acceptance.
- Keep generic accepted lengths potentially valid while editing and commit the
  terminal result on number blur or explicit validation. Accept common
  full-year native expiry autofill forms but retain `MM/YY` canonical display.
- Preserve the React Native `>=0.72` peer contract: only pass newer sensitive
  `TextInput` props behind a runtime version guard.
- Do not add a bundled BIN/IIN issuer database. Brand resolvers are optional,
  consumer-owned presentation adapters receiving at most eight prefix digits;
  the PSP remains authoritative.
- Screen capture and app-switcher protection belong to the consuming screen or
  app. Keep `expo-screen-capture` in the example app, not the root package.
- Keep the styles-free input layout consumer-owned. Any row/wrapped showcase
  must give the number field a stable full-row basis and the compact fields
  explicit shrink/min-width behavior so text growth cannot reflow fields.
- Clear sensitive state immediately after provider success or failure and on
  unmount. JavaScript strings cannot be cryptographically zeroized.
- Use only published PSP test cards in tests and examples.

## Verification

```sh
npm run typecheck
npm test -- --runInBand src/__tests__/payment-card
npm run payment-card:replay
npm run payment-card:security
npm run payment-card:native-e2e
npm run api:surface
npm run showcase:contract
npm run package:smoke
```
