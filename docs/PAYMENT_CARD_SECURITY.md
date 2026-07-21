# Payment Card Security

`expo-numerator/payment-card` provides native React Native entry behavior and
redacted card-display helpers. It is not a gateway, tokenizer, vault, payment
processor, 3DS implementation, or PCI certification product. Using a custom
card form does not make an application PCI compliant.

Prefer a provider-owned native field or Drop-in component for production
collection when your payment service provider offers one. Those components can
send card data directly to the provider instead of routing it through ordinary
application form state.

## Data Boundary

Safe application and UI state may contain:

- Provider-reported or consumer-supplied brand label.
- Last four digits.
- Expiry month and year.
- Funding or wallet label.
- Field status, digit count, and Luhn checksum result.

Full PAN and CVC are sensitive entry data. They must not be stored in
AsyncStorage, SecureStore, SQLite, persisted form/global state, query caches,
URL or navigation parameters, logs, analytics, session replay, crash reports,
or error breadcrumbs. CVC must never be retained after authorization, even in
encrypted storage.

Display masking and storage truncation are different controls. A masked screen
does not prove that the underlying PAN was removed. Store only the
provider-issued token plus safe metadata such as brand and last four.

## Component Contract

`PaymentCardInput` is uncontrolled and blank by design. It does not accept raw
card `value`, `defaultValue`, or raw text-change callbacks. Its ordinary
`onInputStateChange` callback is redacted and never contains full PAN or CVC.
Last four and checksum are withheld while a generic PAN is still being edited,
so callback history cannot become a rolling-window reconstruction channel.
Semantically unchanged public state is not re-emitted.

The component enforces these defaults:

- Native `TextInput` fields with `cc-number`, `cc-exp`, and `cc-csc` autofill
  hints.
- Single-line numeric input with autocorrect and spellcheck disabled.
- Native length limits and transient caret synchronization only while a
  formatter inserts a grouping or expiry separator.
- Common expiry autofill forms including `MM/YYYY` and `YYYY-MM`, normalized to
  the canonical `MM/YY` display.
- Android extracted full-screen editing disabled so sensitive entry stays on
  the protected application route.
- Last-four PAN masking on blur.
- Mandatory secure text entry for CVC.
- PAN and CVC clipboard menus and iOS keyboard shortcuts disabled unless
  explicitly opted in with `allowClipboardActions`; the keyboard-shortcut prop
  is applied only on React Native versions that support it.
- No persistence, networking, analytics, or provider SDK dependency.

Luhn is reported only as a checksum result. It does not prove that a card
exists, belongs to the user, has funds, or will be accepted.

## Stable Field Layout

The component is styles-free. In a row container with `flexWrap`, give the card
number field a stable width or flex basis. React Native otherwise calculates an
`auto` width from the changing text content, which can move sibling fields to a
different row while digits are entered.

```tsx
<PaymentCardInput
  containerStyle={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}
  numberInputProps={{
    style: {
      flexBasis: "100%",
      flexGrow: 0,
      flexShrink: 0,
      maxWidth: "100%",
      minWidth: "100%",
      width: "100%",
    },
  }}
  expiryInputProps={{
    style: { flexBasis: 120, flexGrow: 1, flexShrink: 1, minWidth: 0 },
  }}
  securityCodeInputProps={{
    style: { flexBasis: 120, flexGrow: 1, flexShrink: 1, minWidth: 0 },
  }}
/>
```

The Expo Payment Card Lab uses this explicit two-row contract: card number on
the first row, expiry and CVC on the second. `multiline={false}` keeps text
single-line, while the stable field dimensions prevent the fields themselves
from reflowing.

## Explicit Provider Handoff

Full details are available only through the deliberately named imperative
handle and only after all fields are structurally complete:

```tsx
import { useRef } from "react";
import {
  PaymentCardInput,
  type PaymentCardInputHandle,
} from "expo-numerator/payment-card";

function CardForm() {
  const cardRef = useRef<PaymentCardInputHandle>(null);

  async function submitToProvider() {
    const validation = cardRef.current?.validate();

    if (!validation?.isStructurallyValid) return;

    const details = cardRef.current?.readSensitiveDetails();

    if (!details) return;

    try {
      await tokenizeWithYourPsp(details);
    } finally {
      cardRef.current?.clear();
    }
  }

  return <PaymentCardInput ref={cardRef} />;
}
```

`validate()` commits generic 12-to-19-digit input to a terminal result and
touches all fields; intermediate Luhn matches remain `potentiallyValid` while
editing. `tokenizeWithYourPsp` is application/provider code and is
intentionally not part of this package. Do not log `details`, copy them into
general form state, or retry by persisting them. Clear immediately after
provider success or failure. Clearing and unmounting release references on a
best-effort basis;
JavaScript strings cannot be cryptographically zeroized.

## Screen and App-Switcher Protection

Screen capture policy affects a route or application, so it belongs to the
consumer. Install the Expo SDK-compatible module in the app:

```sh
npx expo install expo-screen-capture
```

Use a stable key with `preventScreenCaptureAsync` and
`allowScreenCaptureAsync`. On iOS, also use app-switcher protection while the
sensitive route is active. Android recent-app protection is supplied by the
screen-capture prevention API. Always clean up when leaving the route.

This is defense in depth. It does not replace a provider-owned field, PCI
review, secure transport, logging controls, or device security policy.

## Brand and BIN Policy

The package does not bundle an issuer/BIN database and does not infer a bank.
IIN ranges, co-badged behavior, and network rules change. An optional
`brandResolver` can supply presentation grouping and length metadata, but the
payment provider remains authoritative after tokenization. The resolver
receives at most the first eight normalized digits, never the complete PAN;
treat even that prefix as sensitive and never log or persist it.

## Responsibility Matrix

The package enforces redacted callbacks/errors, last-four display, secure CVC
entry, mask-on-blur, bounded input lengths, explicit sensitive access, and
clear/reset behavior.

The application owns PCI assessment, provider integration, TLS and backend
security, 3DS/SCA, screen policy, logs/analytics/crash-reporting configuration,
device compromise policy, and immediate clearing after handoff.

## Primary References

- [PCI SSC: mobile payment software and PCI scope](https://www.pcisecuritystandards.org/faqs/1283/)
- [PCI SSC: CVC retention prohibition](https://www.pcisecuritystandards.org/faqs/1533/)
- [PCI SSC: masking versus truncation](https://www.pcisecuritystandards.org/faqs/1146/)
- [PCI SSC: PAN display boundary](https://www.pcisecuritystandards.org/faqs/1492/)
- [React Native TextInput](https://reactnative.dev/docs/textinput)
- [Expo screen capture](https://docs.expo.dev/versions/v57.0.0/sdk/screen-capture/)
- [OWASP mobile sensitive-input guidance](https://mas.owasp.org/MASTG/best-practices/MASTG-BEST-0069/)
