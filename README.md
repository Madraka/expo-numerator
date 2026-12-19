# expo-numerator

[![CI](https://github.com/Madraka/expo-numerator/actions/workflows/ci.yml/badge.svg)](https://github.com/Madraka/expo-numerator/actions/workflows/ci.yml)
[![Publish](https://github.com/Madraka/expo-numerator/actions/workflows/publish.yml/badge.svg)](https://github.com/Madraka/expo-numerator/actions/workflows/publish.yml)
[![npm version](https://img.shields.io/npm/v/expo-numerator.svg)](https://www.npmjs.com/package/expo-numerator)
[![npm downloads](https://img.shields.io/npm/dm/expo-numerator.svg)](https://www.npmjs.com/package/expo-numerator)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-ready-3178c6.svg)](docs/API.md)
[![Expo SDK 58](https://img.shields.io/badge/Expo%20SDK-58-000020.svg)](docs/INTEGRATION.md)

Production-grade numeric infrastructure for Expo and React Native.

`expo-numerator` provides string-first decimal, money, percent, unit, phone,
IBAN, payment-card display/entry, formatting, parsing, and React Native input APIs
without silent floating-point precision loss.

## Install

For Expo apps, use Expo CLI:

```sh
npx expo install expo-numerator
```

For non-Expo npm workflows:

```sh
npm install expo-numerator
```

Requirements: React Native 0.79+ (Metro resolves the package `exports` used by
the domain subpaths) and, when Expo is used, Expo SDK 53+. Expo itself is an
optional peer: without it the package uses its JavaScript locale and separator
paths. CI tests the current Expo SDK (58).

## Quick Start

Use `createNumerator` when an app wants one locale-bound facade:

```ts
import { createNumerator } from "expo-numerator";

const n = createNumerator({ locale: "tr-TR" });

n.money.format("1234.56", "TRY"); // "₺1.234,56"
n.money.safeParse("₺1.234,56", "TRY").ok; // true
n.decimal.add("999.99", "0.01").value; // "1000.00"
n.unit.formatBestFit("1500", "meter", { scale: 1 }); // "1,5 km"
n.phone.parse("0501 234 56 78").e164; // "+905012345678"
```

Use domain subpaths when a bundle only needs one surface:

```ts
import { formatMoney } from "expo-numerator/format";
import { money, toMinorUnits } from "expo-numerator/money";
import { MoneyInput } from "expo-numerator/input";
import { formatPaymentCardSummary } from "expo-numerator/payment-card";
import { parseIban } from "expo-numerator/iban";
import { parsePhone } from "expo-numerator/phone";

formatMoney(money("1234.56", "TRY"), { locale: "tr-TR" });
toMinorUnits("12.34", "USD"); // 1234n
parsePhone("+905012345678").region; // "TR"
formatPaymentCardSummary({ brand: "Visa", last4: "4242" });
parseIban("TR33 0006 1005 1978 6457 8413 26").countryCode; // "TR"
```

For React Native money input, start with the ready-made component:

```tsx
import { MoneyInput } from "expo-numerator";

<MoneyInput
  locale="tr-TR"
  currency="TRY"
  entryMode="liveGroupedEndLocked"
  onValueChange={(value) => {
    value?.kind === "money" ? value.amount : null;
  }}
/>;
```

For card-on-file display and native entry, use the provider-neutral payment
card subpath. Prefer provider-owned native fields for production collection;
the custom input does not tokenize, charge, store card data, or make an app PCI
compliant.

```tsx
import {
  PaymentCardInput,
  formatPaymentCardSummary,
} from "expo-numerator/payment-card";

formatPaymentCardSummary({ brand: "Visa", last4: "4242" });
<PaymentCardInput />;
```

For international bank-account entry and safe display, use the registry-backed
IBAN domain. Checksum success validates syntax only; it does not prove account
existence or ownership.

```tsx
import { IbanInput, maskIban } from "expo-numerator/iban";

maskIban("TR330006100519786457841326");
<IbanInput maskOnBlur />;
```

## Documentation

The official consumer documentation lives in `docs/`:

- [Documentation Index](docs/README.md)
- [API Reference](docs/API.md)
- [Usage Guide](docs/USAGE.md)
- [Expo and React Native Integration](docs/INTEGRATION.md)
- [Error Contract](docs/ERROR_CONTRACT.md)
- [Currency Registry](docs/CURRENCY_REGISTRY.md)
- [Input Acceptance Matrix](docs/INPUT_ACCEPTANCE.md)
- [Payment Card Security](docs/PAYMENT_CARD_SECURITY.md)
- [IBAN](docs/IBAN.md)

Maintainer and release documentation:

- [Roadmap](docs/ROADMAP.md)
- [Release Checklist](docs/RELEASE_CHECKLIST.md)
- [Agent Skills](skills/README.md)

## Core Rules

- Pass decimal values as strings for exact precision.
- JavaScript numbers are accepted only for safe integer convenience.
- Use throwing constructors when the call site owns validation.
- Use `safe*` APIs for forms, paste handling, API boundaries, and user input.
- Import only from `expo-numerator` or public domain subpaths.

## Public Subpaths

```ts
import { decimal } from "expo-numerator/core";
import { money } from "expo-numerator/money";
import { roundDecimal } from "expo-numerator/rounding";
import { resolveLocale } from "expo-numerator/locale";
import { formatNumber } from "expo-numerator/format";
import { safeParseNumber } from "expo-numerator/parse";
import { convertUnit } from "expo-numerator/unit";
import { parsePhone } from "expo-numerator/phone";
import { NumberInput } from "expo-numerator/input";
import { PaymentCardInput } from "expo-numerator/payment-card";
import { IbanInput } from "expo-numerator/iban";
import { createExpoNumerator } from "expo-numerator/expo";
```

## Status

`0.2.0` completes the correctness-hardening milestone on top of the Expo SDK
58 baseline from `0.1.7`. Phone parsing and formatting now match libphonenumber
exactly across all example numbers (including dialing prefixes, trunk prefixes
and extensions); format, parse and unit output follows `Intl.NumberFormat`
(native digits for ar-EG/fa-IR, compact rollover, money `signDisplay`, minimum
grouping digits); decimal and money contracts reject silent coercion; and the
peer floors are React Native 0.79+ and Expo SDK 53+. Behavior changes are listed
in the [changelog](CHANGELOG.md).

## Development

```sh
npm run typecheck
npm test -- --runInBand
npm run docs:check
npm run hardening
```

Repo-local agent guidance lives in [AGENTS.md](./AGENTS.md), [CLAUDE.md](./CLAUDE.md),
`.agent/`, and [skills/README.md](./skills/README.md). The skills tree is split
into `skills/common`, `skills/consumer`, and `skills/maintainer`.

See [CONTRIBUTING.md](CONTRIBUTING.md) for setup, gates and pull request
conventions, [SECURITY.md](SECURITY.md) for private vulnerability reports, and
[docs/RELEASE_CHECKLIST.md](docs/RELEASE_CHECKLIST.md) for the full
release-candidate gate.
