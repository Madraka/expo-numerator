# Expo and React Native Integration

This guide covers app integration patterns for Expo and React Native.

## Install in an Expo App

```sh
npx expo install expo-numerator
```

Expo CLI uses the package manager for the project and validates compatible
dependency versions for Expo/React Native projects.

Peer requirements are React Native 0.79+ and, when Expo is present, Expo SDK
53+: subpath imports such as `expo-numerator/phone` rely on Metro's package
`exports` support (on by default since React Native 0.79), and the Android
module uses the Expo Modules Gradle plugin. `expo` and `expo-localization` stay
optional; without them the native locale/separator lookups fall back to
JavaScript. TypeScript projects on `moduleResolution: "node10"` resolve the
subpath types through `typesVersions`.

## Expo Provider

```tsx
import { Text } from "react-native";
import { MoneyInput, NumeratorProvider, useNumerator } from "expo-numerator";

export function App() {
  return (
    <NumeratorProvider options={{ locale: "tr-TR" }}>
      <AmountScreen />
    </NumeratorProvider>
  );
}

function AmountScreen() {
  const numerator = useNumerator();

  return (
    <>
      <Text>{numerator.formatNumber("1234.56")}</Text>
      {/* No locale prop: the input follows the provider (tr-TR). */}
      <MoneyInput currency="TRY" />
    </>
  );
}
```

Use the provider when a tree should share one locale and one Expo integration
surface. Number, money, percent, integer and unit inputs without a `locale`
prop use the provider's resolved locale; an explicit `locale` prop still wins.
The provider memoizes on the option values, so inline `options` objects do not
rebuild the numerator on every render.

## Device Locale

```ts
import { createExpoNumerator } from "expo-numerator/expo";

const numerator = createExpoNumerator({ useDeviceLocale: true });

numerator.locale;
numerator.localization.locale;
numerator.getNumberSeparators();
```

`expo-localization` is an optional peer. Install the SDK-compatible version when
the app should use it:

```sh
npx expo install expo-localization
```

If native localization is unavailable, the package falls back without crashing
the JS core.

## React Native Input

Ready-made fields are available for common forms:

```tsx
import {
  IntegerInput,
  MoneyInput,
  PercentInput,
  UnitInput,
} from "expo-numerator";

<MoneyInput locale="tr-TR" currency="TRY" entryMode="minorUnits" />;
<PercentInput locale="tr-TR" />;
<IntegerInput locale="tr-TR" allowNegative={false} />;
<UnitInput locale="tr-TR" unit="square-meter" />;
```

Use `NumberInput` or `useNumberInput` when an app needs custom adapters,
labels, validation UI, or design-system ownership.

```tsx
import { NumberInput } from "expo-numerator/input";

<NumberInput
  locale="tr-TR"
  mode="money"
  currency="TRY"
  maximumFractionDigits={2}
/>;
```

## Headless Input State

```ts
import {
  applyNumberInputNativeTextChange,
  createNumberInputState,
} from "expo-numerator/input";

const state = createNumberInputState({ locale: "tr-TR", mode: "decimal" });
const next = applyNumberInputNativeTextChange(state, "1.234,56");
```

Use the pure state helpers for deterministic form engines, tests, or custom
platform adapters.

## Payment Card Input

Use `PaymentCardInput` when a product explicitly needs application-owned native
entry. Prefer a PSP-owned field or Drop-in component when available; the
package does not tokenize, charge, vault, implement 3DS, or make an application
PCI compliant.

```tsx
import {
  PaymentCardInput,
  type PaymentCardInputHandle,
} from "expo-numerator/payment-card";
import { useRef } from "react";

function CardEntry() {
  const ref = useRef<PaymentCardInputHandle>(null);

  return (
    <PaymentCardInput
      ref={ref}
      containerStyle={styles.cardFields}
      numberInputProps={{ style: [styles.input, styles.cardNumber] }}
      expiryInputProps={{ style: [styles.input, styles.splitField] }}
      securityCodeInputProps={{ style: [styles.input, styles.splitField] }}
      onInputStateChange={(state) => {
        // last4 is released only after number blur or validate().
        state.number.last4;
        state.isComplete;
      }}
    />
  );
}
```

The input uses native React Native `TextInput` fields and needs no additional
native configuration. Its standard callback is temporally redacted and
deduplicated. Full-year expiry autofill is normalized to `MM/YY`; generic
number lengths remain `potentiallyValid` until blur or `ref.current.validate()`.
Read
[Payment Card Security](PAYMENT_CARD_SECURITY.md) before using the explicit
sensitive handoff handle. If `cardFields` uses a wrapping row, keep
`cardNumber.flexBasis` at `"100%"` and give both split fields a stable basis,
grow, shrink, and `minWidth: 0`; this prevents content-sized native fields from
changing rows during entry.

## IBAN Input

IBAN entry is JS-only and requires no native configuration:

```tsx
import { IbanInput } from "expo-numerator/iban";

<IbanInput
  maskOnBlur
  style={styles.input}
  onInputStateChange={(state) => {
    state.status;
    state.countryCode;
    state.expectedLength;
  }}
  onValueChange={(value) => {
    value?.iban;
  }}
/>;
```

`IbanInput` uses a single-line React Native `TextInput`, disables Android
extracted full-screen editing, formats in four-character groups, and keeps
selection native-owned except during formatter synchronization. It validates
against the pinned SWIFT registry and MOD 97-10; bank-account existence and
ownership remain application/backend concerns. See [IBAN](IBAN.md).

## Payment Screen Protection

Screenshot and app-switcher policy belongs to the consuming screen. Install the
SDK-compatible Expo module in the app, not as a package dependency:

```sh
npx expo install expo-screen-capture
```

```tsx
import {
  allowScreenCaptureAsync,
  disableAppSwitcherProtectionAsync,
  enableAppSwitcherProtectionAsync,
  preventScreenCaptureAsync,
} from "expo-screen-capture";
import { useEffect } from "react";
import { Platform } from "react-native";

const key = "payment-card-route";

function PaymentRoute() {
  useEffect(() => {
    void preventScreenCaptureAsync(key);

    if (Platform.OS === "ios") {
      void enableAppSwitcherProtectionAsync(0.75);
    }

    return () => {
      void allowScreenCaptureAsync(key);

      if (Platform.OS === "ios") {
        void disableAppSwitcherProtectionAsync();
      }
    };
  }, []);

  return <CardEntry />;
}
```

This is defense in depth. Configure logging, crash reporting, analytics,
session replay, form persistence, backend transport, and PCI assessment at the
application boundary as well.

## Example App

The bundled example app is an Expo Router showcase and manual test center. It
contains pages for values, currency, units, locale symbols, rounding, format,
parse, typed errors, input, payment-card security, IBAN, Expo integration,
package metadata, and hardening.

Run the example checks from the package root:

```sh
npm run example:install
npm run example:typecheck
npm run example:doctor
npm run example:expo-check
```

## Config Plugin

The package exposes a valid Expo config plugin entry. It is intentionally a
no-op today because the native module does not require permissions, plist
values, manifest entries, or Gradle settings.

```json
{
  "expo": {
    "plugins": ["expo-numerator"]
  }
}
```

Adding the plugin is safe for development builds and future native options.
Native module availability still comes from Expo autolinking during prebuild or
development-build compilation. Expo Go and unsupported runtimes keep using the
crash-safe JavaScript fallback path.
