# IBAN

The IBAN domain provides canonical normalization, country-specific structure
validation, ISO 7064 MOD 97-10 checksum validation, masking, accessible display,
and a styles-free React Native input. It does not verify that an account exists,
is reachable, belongs to a person, or can receive a transfer.

## Registry Source

Country lengths and BBAN structures are pinned to the
[SWIFT ISO 13616 IBAN Registry](https://www.swift.com/standards/data-standards/iban-international-bank-account-number),
Release 102 published in June 2026. `getIbanRegistryInfo()` exposes the pinned
release, publication month, country count, and source URL at runtime.

The registry snapshot covers 89 country and territory codes. IBAN text is
limited to the ISO maximum of 34 alphanumeric characters, while each supported
country is validated against its own exact length and BBAN structure.

## Parse and Display

```ts
import {
  formatIban,
  formatIbanAccessibilityLabel,
  maskIban,
  parseIban,
  safeParseIban,
} from "expo-numerator/iban";

const value = parseIban("TR33 0006 1005 1978 6457 8413 26");

value.iban; // "TR330006100519786457841326"
formatIban(value); // "TR33 0006 1005 1978 6457 8413 26"
maskIban(value); // "TR33 •••• •••• •••• •••• ••13 26"
formatIbanAccessibilityLabel(value); // "IBAN, TR, ending in 1 3 2 6"
safeParseIban("TR34...").ok; // false
```

Masking is a presentation tool, not encryption. Avoid placing full IBAN values
in logs, analytics, crash reports, navigation parameters, or screen recordings.
Persist and transmit the canonical value only when the application workflow
requires it and protect it according to the application's data policy.

## Native Input

```tsx
import { IbanInput } from "expo-numerator/iban";

<IbanInput
  maskOnBlur
  onValueChange={(value, state) => {
    value?.iban;
    state.status;
  }}
/>;
```

The input uppercases letters, normalizes supported Unicode decimal digits,
groups by four characters, preserves the logical caret through separators, and
keeps incomplete drafts tolerant until blur. Set `formatWhileEditing={false}`
for ungrouped entry. `maskOnBlur` is opt-in and restores the editable value on
focus.

`value` enables controlled synchronization; `defaultValue` seeds uncontrolled
state. Headless consumers can use `createIbanInputState`,
`applyIbanInputNativeTextChange`, lifecycle helpers, and `useIbanInput`.

## Validation Boundary

`validateIban()` reports distinct empty, incomplete, character, country,
length, BBAN structure, checksum, and valid states. A valid result means only
that the text conforms to the pinned registry and passes MOD 97-10. Account
existence and ownership require a bank, payment provider, or backend workflow.

## Registry Maintenance

Before changing the pinned registry:

1. Compare the new SWIFT release with the pinned release and record structural
   country additions or changes.
2. Update registry metadata and country patterns together.
3. Add valid and invalid fixtures for every changed structure.
4. Run `npm run iban:registry`, the focused IBAN tests, and the full release
   gates.

The registry checker locks release metadata, ordering, uniqueness, country
length bounds, representative international examples, and checksum failures.
